/* ====== Code Summary ======
 * VividHouse3dCard: a 3D view of a home, read from a "house package" (a zip
 * with a 3D model and a manifest) that Home Assistant serves from its own
 * `/local/` folder or behind its sign-in. Lights glow in the colour of their
 * entity and switch on a tap, a hold opens their details, doors and windows
 * swing with their sensors, and a marker shows where each item is. The card holds no home of its own: everything shown
 * comes from the package the user points it at.
 *
 * The 3D part (three.js) is loaded on demand, from a file of its own, the
 * first time a card is on screen; this file only holds the light shell: the
 * loading and the messages; the markers and the list of items are drawn by
 * `item-views.ts`.
 */

import { LitElement, html, nothing, type PropertyValues } from 'lit';
import { classMap } from 'lit/directives/class-map.js';
import { haptic, openMoreInfo, toggleEntity } from '../../core/actions';
import { HOLD_MS } from '../../core/gestures';
import type { HomeAssistant, LovelaceGridOptions } from '../../core/hass-types';
import { logFailure } from '../../core/log';
import { REPOSITORY_URL, defineElement, registerCard } from '../../core/register';
import {
  LocalFileError,
  fetchLocalFile,
  fetchSignedInFile,
  type LocalFileFailure,
} from '../../core/request';
import { watchedChanged } from '../../core/watched';
import { houseText, type HouseStringKey } from '../../i18n/house';
import {
  DEFAULT_HEIGHT,
  MAX_PACKAGE_BYTES,
  PACKAGE_TIMEOUT_MS,
  resolveHouse3dCard,
  type ResolvedHouse3dCard,
} from './config';
import { HoldPress } from './hold-press';
import { ItemDetails } from './item-details';
import { itemChip, markerLayer, placeMarkers, stateText, type ItemHandlers } from './item-views';
import { houseModel, itemAction, itemDetailsCard, itemHoldAction, type HouseModel } from './model';
import type { HouseManifest } from './package/house-manifest';
import type { HouseViewer, ViewerFailureCategory } from './scene/house-viewer';
import { house3dStyles } from './styles';
import { HOUSE_3D_EDITOR } from './vivid-house-3d-editor';

export const HOUSE_3D_CARD = 'vivid-house-3d-card';

/** The fixed, translated message of each failure; the raw error goes to the console. */
const FILE_MESSAGES: Record<LocalFileFailure, HouseStringKey> = {
  'not-found': 'error_not_found',
  refused: 'error_refused',
  'too-large': 'error_too_large',
  failed: 'error_fetch',
};
const VIEWER_MESSAGES: Record<ViewerFailureCategory, HouseStringKey> = {
  'not-a-zip': 'error_not_a_zip',
  'too-large': 'error_too_large',
  'missing-file': 'error_missing_file',
  'invalid-manifest': 'error_invalid_manifest',
  'unsupported-version': 'error_unsupported_version',
  'invalid-model': 'error_invalid_model',
  'no-webgl': 'error_no_webgl',
};

export class VividHouse3dCard extends LitElement {
  static override properties = {
    hass: { attribute: false },
    _config: { state: true },
    _manifest: { state: true },
    _failure: { state: true },
    _hover: { state: true },
  };

  declare hass?: HomeAssistant;
  declare _config?: ResolvedHouse3dCard;
  /** Set once the package is shown. */
  declare _manifest?: HouseManifest;
  /** The message of what failed, instead of the view. */
  declare _failure?: HouseStringKey;
  /** Id of the item under the pointer. */
  declare _hover?: string;

  private viewer?: HouseViewer;
  /** Counts the loads: a load that is no longer the latest gives up. */
  private loadCount = 0;
  /** A package behind the sign-in waits for `hass`, which sends the request. */
  private waitingForHass = false;
  private watched: string[] = [];
  /** What the viewer last drew, so a render that changes nothing 3D draws nothing. */
  private drawn = '';
  private readonly itemDetails = new ItemDetails(this, () =>
    this.renderRoot.querySelector<HTMLElement>('.shelf'),
  );
  private readonly items: ItemHandlers = {
    tap: (id) => this.tap(id),
    details: (id) => this.details(id),
    point: (id) => (this._hover = id),
    hold: new HoldPress((id) => this.details(id)),
  };

  static override styles = house3dStyles;

  static getConfigElement(): HTMLElement {
    return document.createElement(HOUSE_3D_EDITOR);
  }

  static getStubConfig(): Record<string, unknown> {
    return { package: '/api/vivid_pilot/house/my-home.zip' };
  }

  setConfig(raw: unknown): void {
    const previous = this._config?.package;
    this._config = resolveHouse3dCard(raw);
    if (this.isConnected && previous !== this._config.package) void this.load();
  }

  getCardSize(): number {
    return Math.ceil((this._config?.height ?? DEFAULT_HEIGHT) / 50) + 2;
  }

  getGridOptions(): LovelaceGridOptions {
    return { columns: 12, rows: 'auto', min_columns: 6 };
  }

  override connectedCallback(): void {
    super.connectedCallback();
    if (this._config) void this.load();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    // A browser only gives a few WebGL contexts: free this one with the card.
    this.loadCount += 1;
    this.closeViewer();
    this.itemDetails.clear();
  }

  private closeViewer(): void {
    this.viewer?.dispose();
    this.viewer = undefined;
    this.drawn = '';
    this._manifest = undefined;
    this._hover = undefined;
    this.watched = [];
  }

  /** Reads the package, loads the 3D part and shows the house. */
  private async load(): Promise<void> {
    const config = this._config;
    if (!config) return;
    const load = ++this.loadCount;
    const stale = (): boolean => load !== this.loadCount;
    this.closeViewer();
    this._failure = undefined;
    const hass = this.hass;
    this.waitingForHass = config.signedIn && !hass;
    if (this.waitingForHass) return;
    try {
      // 1. The package, from Home Assistant's own site, within a size and a time;
      //    as the signed-in user when it is behind the sign-in.
      const bounds = { maxBytes: MAX_PACKAGE_BYTES, timeoutMs: PACKAGE_TIMEOUT_MS };
      const bytes =
        config.signedIn && hass
          ? await fetchSignedInFile(hass, config.package, bounds)
          : await fetchLocalFile(config.package, bounds);
      // 2. The 3D part: a file of its own, loaded by the first card on screen.
      const { HouseViewer } = await import('./scene/house-viewer');
      await this.updateComplete;
      const stage = this.renderRoot.querySelector<HTMLElement>('.canvas');
      if (stale() || !stage) return;
      // 3. The house.
      const result = await HouseViewer.open(stage, bytes, {
        onPick: (id) => this.tap(id),
        onHover: (id) => (this._hover = id ?? undefined),
        onHold: (id) => this.details(id),
        holdMs: HOLD_MS,
        onMarkers: (markers) => placeMarkers(this.renderRoot, markers),
        onContextLost: () => this.contextLost(),
      });
      if (stale()) {
        if (result.ok) result.viewer.dispose();
        return;
      }
      if (!result.ok) {
        logFailure(
          `house package "${config.package}" not shown (${result.category})`,
          result.cause,
        );
        this._failure = VIEWER_MESSAGES[result.category];
        // Without the view, the items stay usable from the list.
        this._manifest = result.manifest;
        return;
      }
      this.viewer = result.viewer;
      this._manifest = result.manifest;
    } catch (error) {
      if (stale()) return;
      if (error instanceof LocalFileError) {
        this._failure =
          config.signedIn && error.reason === 'not-found'
            ? 'error_pilot_not_found'
            : FILE_MESSAGES[error.reason];
        return;
      }
      logFailure('the 3D viewer could not be loaded', error);
      this._failure = 'error_viewer';
    }
  }

  /** The browser took the 3D view back: a fixed message, the list stays usable. */
  private contextLost(): void {
    const manifest = this._manifest;
    logFailure('the 3D view was lost', new Error('WebGL context lost'));
    this.closeViewer();
    this._manifest = manifest;
    this._failure = 'error_context_lost';
  }

  private model(): HouseModel | undefined {
    return this.hass && this._manifest ? houseModel(this.hass, this._manifest) : undefined;
  }

  private tap(id: string): void {
    const hass = this.hass;
    const item = this.model()?.items.find((candidate) => candidate.id === id);
    const action = item && itemAction(item);
    if (!hass || !action) return;
    if (action.kind === 'more-info') return openMoreInfo(this, action.entity);
    toggleEntity(hass, action.entity).catch((error: unknown) =>
      logFailure(`toggle of "${action.entity}" failed`, error),
    );
  }

  /** A hold on an item a tap switches: the details of its entity, with every setting. */
  private details(id: string): void {
    const item = this.model()?.items.find((candidate) => candidate.id === id);
    const action = item && itemHoldAction(item);
    if (!action || !this.hass) return;
    haptic(this, 'heavy');
    void this.itemDetails.open(this.hass, action.entity, itemDetailsCard(this.hass, item));
  }

  protected override shouldUpdate(changed: PropertyValues<this>): boolean {
    // Before any filter: an open details window reads entities this card does not watch.
    if (changed.has('hass')) this.itemDetails.setHass(this.hass);
    if (!this._config) return false;
    if (this.waitingForHass && this.hass) void this.load();
    // Without `hass` yet, the stage is still drawn: the view loads into it.
    if (!this.hass) return true;
    if (changed.size === 1 && changed.has('hass')) {
      const previous = changed.get('hass') as HomeAssistant | undefined;
      return (
        watchedChanged(previous, this.hass, this.watched) ||
        previous?.themes?.darkMode !== this.hass.themes?.darkMode
      );
    }
    return true;
  }

  protected override updated(): void {
    const model = this.model();
    this.watched = model?.watched ?? [];
    if (!this.viewer || !this._config || !model) return;
    const setting = this._config.ambience;
    const ambience =
      setting === 'auto' ? (this.hass?.themes?.darkMode === false ? 'day' : 'evening') : setting;
    this.viewer.setMarkers(this._config.markers, this.outlineColours(ambience === 'day'));
    this.viewer.setPointed(this._hover);
    const drawn = JSON.stringify([ambience, model.items]);
    if (drawn === this.drawn) return;
    this.drawn = drawn;
    this.viewer.setAmbience(ambience);
    this.viewer.apply(model.items);
  }

  /**
   * The colours of the 3D outlines: the theme's marker colour when it sets
   * one, else dark by `day` and white in the evening; the focus colour.
   */
  private outlineColours(day: boolean): { every: string; pointed: string } {
    const style = getComputedStyle(this);
    const read = (name: string, fallback: string) =>
      style.getPropertyValue(name).trim() || fallback;
    return {
      every: read('--vivid-card-marker-color', day ? '#37474f' : '#ffffff'),
      pointed: read('--primary-color', '#03a9f4'),
    };
  }

  protected override render() {
    const config = this._config;
    const hass = this.hass;
    if (!config) return nothing;
    const model = this.model();
    const hovered = model?.items.find((item) => item.id === this._hover);
    const message = this._failure
      ? houseText(hass, this._failure)
      : this._manifest
        ? undefined
        : houseText(hass, 'loading');
    return html`<ha-card>
      <div class="head">
        <span class="title">${config.name ?? this._manifest?.name ?? ''}</span>
        ${
          this.viewer
            ? html`<button
                class="reset view"
                type="button"
                title=${houseText(hass, 'reset_view')}
                aria-label=${houseText(hass, 'reset_view')}
                @click=${() => this.viewer?.resetView()}
              >
                <ha-icon icon="mdi:camera-retake-outline"></ha-icon>
              </button>`
            : nothing
        }
      </div>
      <div class="stage" style="height: ${config.height}px">
        <div
          class=${classMap({ canvas: true, pointing: !!hovered })}
          role="img"
          aria-label=${houseText(hass, 'view_label')}
        ></div>
        ${this.viewer && model && config.markers ? markerLayer(model.items, this._hover) : nothing}
        ${
          message
            ? html`<div class="message" role=${this._failure ? 'alert' : 'status'}>${message}</div>`
            : nothing
        }
        ${
          hovered
            ? html`<div class="tip" aria-hidden="true">
                ${hovered.name} · ${stateText(hass, hovered)}
              </div>`
            : nothing
        }
      </div>
      ${
        model && model.items.length > 0
          ? html`<div class="items">
              ${model.items.map((item) => itemChip(hass, item, item.id === this._hover, this.items))}
            </div>`
          : nothing
      }
      <div class="shelf" hidden></div>
    </ha-card>`;
  }
}

defineElement(HOUSE_3D_CARD, VividHouse3dCard);

registerCard({
  type: HOUSE_3D_CARD,
  name: 'Vivid 3D house',
  description:
    'A 3D view of your home from a house package: tap the lights, watch doors and windows.',
  preview: false,
  documentationURL: `${REPOSITORY_URL}/blob/main/docs/cards/house-3d.md`,
});

declare global {
  interface HTMLElementTagNameMap {
    'vivid-house-3d-card': VividHouse3dCard;
  }
}
