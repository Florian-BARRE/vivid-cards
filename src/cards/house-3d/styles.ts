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
    .canvas {
      position: absolute;
      inset: 0;
    }
    .canvas canvas {
      display: block;
      width: 100%;
      height: 100%;
      outline: none;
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
    .items {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .item {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
      max-width: 100%;
      min-height: var(--vivid-chip-height);
      box-sizing: border-box;
      padding: 4px 14px 4px 10px;
      border-radius: 999px;
      background: var(--vivid-layer-1);
      color: var(--primary-text-color);
      font-size: 13px;
      --mdc-icon-size: 18px;
    }
    .item ha-icon {
      flex: none;
      color: var(--vivid-muted);
    }
    .item.on ha-icon {
      /* The colour of the light, pulled towards the text so a pale one stays readable. */
      color: color-mix(
        in srgb,
        var(--item-colour, var(--primary-color, #03a9f4)) 65%,
        var(--primary-text-color, currentColor)
      );
    }
    .item.hover {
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
      .item {
        transition: background 0.2s ease;
      }
    }
  `,
];
