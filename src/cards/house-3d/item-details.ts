/* ====== Code Summary ======
 * ItemDetails: what a hold on a light opens. For a light Vivid Pilot sorted
 * as a LED strip or a lamp, the details of the Vivid card made for it (colour,
 * brightness, effects: the same window as on a LED group or a lamp group
 * card); for any other entity, Home Assistant's own details.
 *
 * The other card is not imported (a card never imports another one): its
 * element is made by its name, kept out of sight in the house card, given the
 * light as its only member, and asked to open its details.
 */

import { openMoreInfo } from '../../core/actions';
import type { HomeAssistant } from '../../core/hass-types';
import { logFailure } from '../../core/log';
import type { DetailsCard } from './model';

/** What the house card needs from a card that owns a details window. */
type DetailsElement = HTMLElement & {
  hass?: HomeAssistant;
  setConfig(config: Record<string, unknown>): void;
  /** False when the card had nothing to open. */
  openDetails(): boolean | void;
  updateComplete?: Promise<unknown>;
};

function canOpenDetails(element: HTMLElement): element is DetailsElement {
  const candidate = element as Partial<DetailsElement>;
  return typeof candidate.setConfig === 'function' && typeof candidate.openDetails === 'function';
}

export class ItemDetails {
  /** One hidden card per light already held, by entity. */
  private readonly cards = new Map<string, DetailsElement>();

  /**
   * `host` is the house card (events of the hidden cards go up from it);
   * `shelf` gives the element of the card that keeps them out of sight.
   */
  constructor(
    private readonly host: HTMLElement,
    private readonly shelf: () => HTMLElement | null,
  ) {}

  /** The hidden cards follow the states, so an open window stays live. */
  setHass(hass: HomeAssistant | undefined): void {
    for (const card of this.cards.values()) card.hass = hass;
  }

  /** Opens the details of `entity`: `card` when Vivid Pilot knows the light, else more-info. */
  async open(hass: HomeAssistant, entity: string, card: DetailsCard | undefined): Promise<void> {
    if (card) {
      try {
        const element = this.cardFor(hass, entity, card);
        if (element) {
          await element.updateComplete;
          if (element.openDetails() !== false) return;
          // A card that opened nothing is not kept: the next hold tries again.
          this.forget(entity);
        }
      } catch (error) {
        logFailure(`details of "${entity}" not opened by ${card.tag}`, error);
      }
    }
    openMoreInfo(this.host, entity);
  }

  /** Forgets the hidden cards (the house card leaves the page). */
  clear(): void {
    for (const entity of [...this.cards.keys()]) this.forget(entity);
  }

  private forget(entity: string): void {
    this.cards.get(entity)?.remove();
    this.cards.delete(entity);
  }

  private cardFor(
    hass: HomeAssistant,
    entity: string,
    card: DetailsCard,
  ): DetailsElement | undefined {
    const known = this.cards.get(entity);
    if (known?.isConnected) {
      known.hass = hass;
      return known;
    }
    const shelf = this.shelf();
    if (!shelf || !customElements.get(card.tag)) return undefined;
    const element: HTMLElement = document.createElement(card.tag as string);
    if (!canOpenDetails(element)) return undefined;
    element.setConfig(card.config);
    element.hass = hass;
    shelf.append(element);
    this.cards.set(entity, element);
    return element;
  }
}
