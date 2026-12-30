/* ====== Code Summary ======
 * Styles of the 3D house card: the title row, the stage that holds the 3D
 * canvas with its message and its tip, and the list of items under it.
 * Colours come from Home Assistant's theme and the shared tokens.
 */

import { css, type CSSResultGroup } from 'lit';
import { buttonReset, tokens } from '../../components/shared-styles';

export const house3dStyles: CSSResultGroup = [
  tokens,
  buttonReset,
  css`
    :host {
      display: block;
    }
    ha-card {
      box-sizing: border-box;
      overflow: hidden;
      padding: 12px;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .head {
      display: flex;
      align-items: center;
      gap: 8px;
      min-height: 32px;
      padding: 0 4px;
    }
    .title {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-size: 16px;
      font-weight: 500;
      color: var(--primary-text-color);
    }
    .view {
      display: grid;
      place-items: center;
      width: 32px;
      height: 32px;
      border-radius: 50%;
      color: var(--vivid-muted);
      --mdc-icon-size: 20px;
    }
    .view:hover {
      background: var(--vivid-layer-1);
      color: var(--primary-text-color);
    }
    .stage {
      position: relative;
      border-radius: var(--vivid-tile-radius);
      overflow: hidden;
      background: var(--vivid-layer-2);
    }
    .stage,
    .canvas {
      /* A press held on the view is ours: no text selected, no loupe, no menu of the phone. */
      -webkit-touch-callout: none;
      -webkit-user-select: none;
      user-select: none;
      -webkit-tap-highlight-color: transparent;
    }
    .canvas {
      position: absolute;
      inset: 0;
    }
    .canvas canvas {
      display: block;
      width: 100%;
      height: 100%;
      outline: none;
      /* A finger on the view turns it: the page neither scrolls nor zooms under it. */
      touch-action: none;
    }
    .canvas.pointing {
      cursor: pointer;
    }
    .message {
      position: absolute;
      inset: 0;
      display: grid;
      place-items: center;
      padding: 24px;
      text-align: center;
      font-size: 14px;
      line-height: 1.4;
      color: var(--secondary-text-color);
      pointer-events: none;
    }
    .tip {
      position: absolute;
      left: 10px;
      bottom: 10px;
      max-width: calc(100% - 20px);
      box-sizing: border-box;
      padding: 4px 10px;
      border-radius: 999px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-size: 12px;
      background: var(--vivid-layer-0);
      color: var(--primary-text-color);
      pointer-events: none;
    }
    .markers {
      position: absolute;
      inset: 0;
      overflow: hidden;
      /* Only a picture: the view under it takes every press. */
      pointer-events: none;
    }
    .marker {
      position: absolute;
      left: -8px;
      top: -8px;
      width: 16px;
      height: 16px;
      box-sizing: border-box;
      border-radius: 50%;
      /* A light ring with a dark edge: readable on a bright wall and on a dark floor. */
      border: 2px solid var(--vivid-card-marker-color, #fff);
      box-shadow:
        0 0 0 1px rgba(0, 0, 0, 0.45),
        inset 0 0 0 1px rgba(0, 0, 0, 0.45);
      background: rgba(0, 0, 0, 0.18);
      opacity: 0.75;
    }
    .marker::after {
      content: '';
      position: absolute;
      inset: 3px;
      border-radius: 50%;
      background: var(--item-colour, transparent);
    }
    .marker.rest {
      opacity: 0.35;
    }
    .marker.hover {
      opacity: 1;
      box-shadow:
        0 0 0 1px rgba(0, 0, 0, 0.45),
        0 0 0 4px var(--vivid-focus),
        inset 0 0 0 1px rgba(0, 0, 0, 0.45);
    }
    .marker[hidden] {
      display: none;
    }
    .items {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .chip {
      display: flex;
      min-width: 0;
      max-width: 100%;
      border-radius: 999px;
      background: var(--vivid-layer-1);
      color: var(--primary-text-color);
      font-size: 13px;
      --mdc-icon-size: 18px;
    }
    .item {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
      min-height: var(--vivid-chip-height);
      box-sizing: border-box;
      padding: 4px 14px 4px 10px;
      border-radius: 999px;
      color: inherit;
      font-size: inherit;
      /* A hold is ours: the phone neither selects the text nor opens its menu. */
      -webkit-touch-callout: none;
      -webkit-user-select: none;
      user-select: none;
    }
    .chip.split .item {
      padding-right: 8px;
      border-radius: 999px 0 0 999px;
    }
    .details {
      flex: none;
      display: grid;
      place-items: center;
      width: var(--vivid-chip-height);
      min-height: var(--vivid-chip-height);
      border-radius: 0 999px 999px 0;
      border-left: 1px solid var(--divider-color, rgba(127, 127, 127, 0.3));
      color: var(--vivid-muted);
    }
    .details:hover {
      color: var(--primary-text-color);
    }
    .item ha-icon {
      flex: none;
      color: var(--vivid-muted);
    }
    .chip.on .item ha-icon {
      /* The colour of the light, pulled towards the text so a pale one stays readable. */
      color: color-mix(
        in srgb,
        var(--item-colour, var(--primary-color, #03a9f4)) 65%,
        var(--primary-text-color, currentColor)
      );
    }
    .chip.hover {
      outline: 2px solid var(--vivid-focus);
      outline-offset: 1px;
    }
    .item:disabled {
      cursor: default;
      opacity: 0.55;
    }
    .item .name {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .item .state {
      flex: none;
      color: var(--vivid-muted);
    }
    @media (prefers-reduced-motion: no-preference) {
      .chip {
        transition: background 0.2s ease;
      }
      .marker {
        transition:
          opacity 0.15s ease,
          box-shadow 0.15s ease;
      }
    }
  `,
];
