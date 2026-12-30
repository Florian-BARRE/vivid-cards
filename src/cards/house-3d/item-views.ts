/* ====== Code Summary ======
 * What the 3D house card draws for each item beside the 3D picture itself:
 * its marker over the view (a small ring where the item takes a tap, in the
 * colour of a light that is on) and its buttons in the list under the view
 * (the tap, and "details" for an item a tap switches). The markers are moved
 * straight in the page after each picture drawn, without a render of the card.
 */

import { html, nothing, type TemplateResult } from 'lit';
import { classMap } from 'lit/directives/class-map.js';
import type { HomeAssistant } from '../../core/hass-types';
import { localize } from '../../i18n';
import { houseText } from '../../i18n/house';
import type { HoldPress } from './hold-press';
import { itemAction, itemHoldAction, type ItemState } from './model';
import type { Marker } from './scene/house-viewer';

/** What the buttons of an item call. */
export interface ItemHandlers {
  tap(id: string): void;
  details(id: string): void;
  /** The item the pointer or the keyboard is on, or none. */
  point(id: string | undefined): void;
  hold: HoldPress;
}

export function stateText(hass: HomeAssistant | undefined, item: ItemState): string {
  if (!item.available) return localize(hass, 'unavailable');
  if (item.family === 'light') return localize(hass, item.on ? 'on' : 'off');
  return houseText(hass, item.on ? 'open' : 'closed');
}

function icon(item: ItemState): string {
  if (item.family === 'light') return item.on ? 'mdi:lightbulb-on' : 'mdi:lightbulb-outline';
  return item.on ? 'mdi:door-open' : 'mdi:door-closed';
}

function colourOf(item: ItemState): string {
  return item.family === 'light' && item.on ? `--item-colour: ${item.colour}` : '';
}

/** The buttons of an item in the list: its tap, and its details when a tap switches it. */
export function itemChip(
  hass: HomeAssistant | undefined,
  item: ItemState,
  pointed: boolean,
  handlers: ItemHandlers,
): TemplateResult {
  const { hold } = handlers;
  const holds = !!itemHoldAction(item);
  return html`<span
    class=${classMap({ chip: true, on: item.on, hover: pointed, split: holds })}
    style=${colourOf(item)}
  >
    <button
      class="reset item"
      type="button"
      ?disabled=${!item.available}
      aria-pressed=${item.family === 'light' ? String(item.on) : nothing}
      @click=${() => !hold.skipsClick() && handlers.tap(item.id)}
      @pointerdown=${(event: PointerEvent) => holds && hold.down(event, item.id)}
      @pointermove=${(event: PointerEvent) => hold.move(event)}
      @pointerup=${() => hold.cancel()}
      @pointerleave=${() => hold.cancel()}
      @pointercancel=${() => hold.cancel()}
      @contextmenu=${(event: Event) => holds && event.preventDefault()}
      @focus=${() => handlers.point(item.id)}
      @blur=${() => handlers.point(undefined)}
    >
      <ha-icon .icon=${icon(item)}></ha-icon>
      <span class="name">${item.name}</span>
      <span class="state">${stateText(hass, item)}</span>
    </button>
    ${
      holds
        ? html`<button
            class="reset details"
            type="button"
            title=${houseText(hass, 'details')}
            aria-label=${`${houseText(hass, 'details')} · ${item.name}`}
            @click=${() => handlers.details(item.id)}
            @focus=${() => handlers.point(item.id)}
            @blur=${() => handlers.point(undefined)}
          >
            <ha-icon icon="mdi:tune-variant"></ha-icon>
          </button>`
        : nothing
    }
  </span>`;
}

/**
 * The markers over the view, one per item, hidden until the viewer places
 * them. They are only a picture: the view under them takes the press, and
 * the list gives every item to a keyboard and a screen reader.
 */
export function markerLayer(items: readonly ItemState[], pointed: string | undefined) {
  return html`<div class="markers" aria-hidden="true">
    ${items.map(
      (item) =>
        html`<span
          class=${classMap({
            marker: true,
            on: item.on,
            hover: item.id === pointed,
            rest: !itemAction(item),
          })}
          data-item=${item.id}
          style=${colourOf(item)}
          hidden
        ></span>`,
    )}
  </div>`;
}

/** Moves the markers of `root` where the viewer says; one it does not show is hidden. */
export function placeMarkers(root: ParentNode, markers: readonly Marker[]): void {
  const places = new Map(markers.map((marker) => [marker.id, marker]));
  for (const element of root.querySelectorAll<HTMLElement>('.marker')) {
    const place = places.get(element.dataset.item ?? '');
    element.hidden = !place?.shown;
    if (place?.shown) {
      element.style.transform = `translate(${place.x.toFixed(1)}px, ${place.y.toFixed(1)}px)`;
    }
  }
}
