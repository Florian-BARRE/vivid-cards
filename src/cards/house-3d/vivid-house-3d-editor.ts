/* ====== Code Summary ======
 * Visual editor of the 3D house card: a flat `ha-form` with the address of
 * the house package, the name, the height of the view and its ambience.
 * The config edits are pure functions in `editor-model.ts`.
 */

import { LitElement, css, html, nothing } from 'lit';
import { fireEvent } from '../../core/actions';
import { ensureHaForm } from '../../core/ha-elements';
import type { HomeAssistant } from '../../core/hass-types';
import { defineElement } from '../../core/register';
import { houseText } from '../../i18n/house';
import { tokens } from '../../components/shared-styles';
import { resolveHouse3dCard } from './config';
import { EDITOR_FIELDS, applyForm, formData, type EditorField } from './editor-model';

export const HOUSE_3D_EDITOR = 'vivid-house-3d-editor';

export class VividHouse3dEditor extends LitElement {
  static override properties = {
    hass: { attribute: false },
    _config: { state: true },
    _invalid: { state: true },
  };

  declare hass?: HomeAssistant;
  declare _config?: Record<string, unknown>;
  /** The message of `resolveConfig` when the options are not valid yet. */
  declare _invalid?: string;

  static override styles = [
    tokens,
    css`
      :host {
        display: block;
      }
      .version {
        margin-top: 12px;
        color: var(--secondary-text-color);
        font-size: 11px;
        text-align: right;
      }
      .error {
        margin-top: 8px;
        color: var(--error-color, #db4437);
        font-size: 13px;
      }
    `,
  ];

  setConfig(config: Record<string, unknown>): void {
    this._config = config;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    void ensureHaForm().then(() => this.requestUpdate());
  }

  private changed(value: Record<string, unknown>): void {
    const config = applyForm(this._config ?? {}, value);
    try {
      resolveHouse3dCard(config);
      this._invalid = undefined;
    } catch (error) {
      // Written by `resolveConfig` for the user: an option message, not a failure.
      this._invalid = (error as Error).message;
    }
    this._config = config;
    fireEvent(this, 'config-changed', { config });
  }

  private schema(field: EditorField): Record<string, unknown> {
    const selector = field.options
      ? {
          select: {
            mode: 'dropdown',
            options: field.options.map((option) => ({
              value: option.value,
              label: houseText(this.hass, option.label),
            })),
          },
        }
      : field.selector;
    return { name: field.name, selector, required: field.required === true };
  }

  protected override render() {
    if (!this.hass || !this._config) return nothing;
    const byName = new Map(EDITOR_FIELDS.map((field) => [field.name, field]));
    return html`<ha-form
        .hass=${this.hass}
        .data=${formData(this._config)}
        .schema=${EDITOR_FIELDS.map((field) => this.schema(field))}
        .computeLabel=${(field: { name: string }) => {
          const label = byName.get(field.name)?.label;
          return label ? houseText(this.hass, label) : field.name;
        }}
        .computeHelper=${(field: { name: string }) => {
          const helper = byName.get(field.name)?.helper;
          return helper ? houseText(this.hass, helper) : undefined;
        }}
        @value-changed=${(event: CustomEvent<{ value: Record<string, unknown> }>) => {
          event.stopPropagation();
          this.changed(event.detail.value);
        }}
      ></ha-form>
      ${this._invalid ? html`<div class="error">${this._invalid}</div>` : nothing}
      <div class="version">Vivid Cards ${__VIVID_VERSION__}</div>`;
  }
}

defineElement(HOUSE_3D_EDITOR, VividHouse3dEditor);

declare global {
  interface HTMLElementTagNameMap {
    'vivid-house-3d-editor': VividHouse3dEditor;
  }
}
