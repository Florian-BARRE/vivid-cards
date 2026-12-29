/**
 * 3D house preview: the card with the made-up demonstration package
 * (`dev/assets/demo-house.zip`, written by `npm run demo:house`) and
 * simulated states, then its editor. The buttons stand in for the door and
 * window sensors. Query parameters: `package` (address of another package
 * on this server; `/api/vivid_pilot/house/demo-house.zip` reads the same one
 * as a signed-in user, any other name there is not found), `lang` (en, fr), `theme` (dark, light), `width` (px).
 */
import { defineHaStubs } from './ha-stubs';
import { createHouseMock } from './house-3d-mock';
import type { HomeAssistant } from '../src/core/hass-types';

defineHaStubs();
await import('../src/vivid-cards');

const params = new URLSearchParams(location.search);
const language = params.get('lang') ?? 'en';
const dark = (params.get('theme') ?? 'dark') === 'dark';
document.documentElement.dataset.theme = dark ? 'dark' : 'light';
const width = params.get('width');
if (width) document.documentElement.style.setProperty('--stage-width', `${width}px`);

const mock = createHouseMock(language, dark);
const config = {
  type: 'custom:vivid-house-3d-card',
  package: params.get('package') ?? '/dev/assets/demo-house.zip',
};

type Card = HTMLElement & { hass?: HomeAssistant; setConfig(config: unknown): void };
const stage = document.getElementById('stage')!;

function section(title: string, element: HTMLElement): void {
  const heading = document.createElement('h2');
  heading.textContent = title;
  stage.append(heading, element);
}

const card = document.createElement('vivid-house-3d-card') as Card;
card.setConfig(config);
section('vivid-house-3d-card', card);

const editor = document.createElement('vivid-house-3d-editor') as Card;
editor.setConfig(config);
editor.addEventListener('config-changed', (event) => {
  const next = (event as CustomEvent<{ config: Record<string, unknown> }>).detail.config;
  editor.setConfig(next);
  try {
    card.setConfig(next);
  } catch {
    // An address being typed is not valid yet: the editor shows why.
  }
});
const panel = document.createElement('div');
panel.className = 'editor';
panel.append(editor);
section('Editor', panel);

// What a hold opens in Home Assistant: here, a line in the console.
window.addEventListener('hass-more-info', (event) => {
  console.info('more-info', (event as CustomEvent).detail);
});

mock.subscribe((hass) => {
  card.hass = hass;
  editor.hass = hass;
});

document
  .getElementById('door')
  ?.addEventListener('click', () => mock.flip('binary_sensor.demo_door'));
document
  .getElementById('window')
  ?.addEventListener('click', () => mock.flip('binary_sensor.demo_window'));
let offline = false;
document.getElementById('offline')?.addEventListener('click', () => {
  offline = !offline;
  mock.setState('light.demo_desk_lamp', offline ? 'unavailable' : 'off');
});
document.getElementById('theme')?.addEventListener('click', () => {
  const next = new URLSearchParams(location.search);
  next.set('theme', dark ? 'light' : 'dark');
  location.search = next.toString();
});
document.getElementById('language')?.addEventListener('click', () => {
  const next = new URLSearchParams(location.search);
  next.set('lang', language === 'fr' ? 'en' : 'fr');
  location.search = next.toString();
});
