/* ====== Code Summary ======
 * Behaviour tests of the energy data controller: what a card learns when
 * Home Assistant fails to answer. The raw error must never become what the
 * card shows.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReactiveControllerHost } from 'lit';
import type { HomeAssistant } from '../../src/core/hass-types';
import { clearEnergyCache, EnergyController, type EnergyInputs } from '../../src/energy/data';
import { resolveTariff } from '../../src/energy/tariff';

const fail = (message: string): never => {
  throw new Error(message);
};

/** A host that only counts the renders the controller asks for. */
function fakeHost(): { host: ReactiveControllerHost & HTMLElement; renders: () => number } {
  let renders = 0;
  const host = {
    addController: () => undefined,
    removeController: () => undefined,
    requestUpdate: () => {
      renders += 1;
    },
    updateComplete: Promise.resolve(true),
  } as unknown as ReactiveControllerHost & HTMLElement;
  return { host, renders: () => renders };
}

function inputs(callWS: HomeAssistant['callWS']): EnergyInputs {
  return {
    hass: { states: {}, callWS } as unknown as HomeAssistant,
    tariff: resolveTariff({ peak: 0.2 }, fail),
    needs: { days: 2, hourlyDays: 0 },
  };
}

describe('EnergyController', () => {
  afterEach(() => {
    clearEnergyCache();
    vi.restoreAllMocks();
  });

  it('reports a failed request as a category and keeps the raw error for the console', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const raw = new Error('ws://10.0.0.5:8123 refused: token abc123');
    const { host, renders } = fakeHost();
    const controller = new EnergyController(host, () => inputs(() => Promise.reject(raw)));

    await controller.load();

    expect(controller.error).toBe('failed');
    expect(controller.loading).toBe(false);
    expect(renders()).toBe(1);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('energy/get_prefs'), raw);
  });

  it('reports a home without an energy source', async () => {
    const { host } = fakeHost();
    const controller = new EnergyController(host, () =>
      inputs((() => Promise.resolve({})) as HomeAssistant['callWS']),
    );

    await controller.load();

    expect(controller.error).toBe('no_source');
  });
});
