/**
 * Energy data for the preview page: a Linky meter (daily kWh and cost, hourly
 * kWh when asked), the devices of the Energy dashboard, and a made-up contract.
 * Answers `energy/get_prefs` and `recorder/statistics_during_period` like Home
 * Assistant.
 */
import type { HomeAssistant } from '../src/core/hass-types';

export const ENERGY_STAT = 'linky:12345678901234';
export const COST_STAT = 'linky:12345678901234_cost';

/** A made-up tariff block (Acme Energy, peak / off-peak): every value is invented. */
export const EXAMPLE_TARIFF = {
  peak: 0.25,
  off_peak: 0.15,
  off_peak_hours: ['01:20-06:20', '13:40-16:40'],
  subscription: 15,
  billing_day: 5,
  invoices: [
    { from: '2026-08-20', to: '2026-09-04', total: 40, kwh: 150 },
    {
      from: '2026-09-05',
      to: '2026-10-04',
      total: 100,
      peak_kwh: 280,
      off_peak_kwh: 100,
      subscription: 15,
    },
  ],
};

/** Daily kWh, the last one being yesterday. */
const SERIES = Array.from({ length: 72 }, (_, index) => 8 + ((index * 7) % 9));
const BLEND = 0.2;

/** Devices of the Energy dashboard: name, kWh per day. */
const DEVICES = [
  { stat: 'sensor.prise_ambilight_energy', name: 'Prise ambilight', kwh: 0.28 },
  {
    stat: 'sensor.salon_ambilight_wled_energie',
    name: 'LEDs ambilight',
    kwh: 0.09,
    included: 'sensor.prise_ambilight_energy',
  },
  { stat: 'sensor.lampe_plafond_energy', name: 'Lampe plafond', kwh: 0.08 },
  { stat: 'sensor.suspension_buffet_energy', name: 'Suspension buffet', kwh: 0.05 },
  { stat: 'sensor.lampe_pied_buffet_energy', name: 'Lampe à pied buffet', kwh: 0.03 },
  { stat: 'sensor.lampe_bonhomme_energy', name: 'Lampe bonhomme', kwh: 0.02 },
  { stat: 'sensor.leds_canape_energie', name: 'LEDs canapé', kwh: 0.04 },
  { stat: 'sensor.miroir_chambre_energie', name: 'Miroir chambre', kwh: 0.01 },
];

/** Share of a day's energy in each hour: a standby, a water heater in off-peak hours and two evening peaks. */
const PROFILE = (() => {
  const shape = Array.from({ length: 24 }, (_, hour) => {
    let kw = 0.32;
    if (hour >= 1 && hour < 5) kw = 0.9;
    if (hour >= 7 && hour < 9) kw = 0.8;
    if (hour >= 12 && hour < 14) kw = 1.1;
    if (hour >= 14 && hour < 17) kw = 0.7;
    if (hour >= 18 && hour < 22) kw = 1.5;
    return kw;
  });
  const sum = shape.reduce((total, kw) => total + kw, 0);
  return shape.map((kw) => kw / sum);
})();

function midnight(daysAgo: number): number {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo).getTime();
}

export interface EnergyMockOptions {
  /** Hourly data for the last days (the Enedis hourly collection). */
  hourlyDays?: number;
  /** No device in the Energy dashboard. */
  noDevices?: boolean;
  /** No grid source. */
  noSource?: boolean;
}

/** Wraps a `callWS` so it answers the energy messages. */
export function withEnergy(
  fallback: HomeAssistant['callWS'],
  options: EnergyMockOptions = {},
): NonNullable<HomeAssistant['callWS']> {
  const days = SERIES.map((kwh, index) => ({ start: midnight(SERIES.length - index), kwh }));
  return async <T>(message: Record<string, unknown>): Promise<T> => {
    if (message.type === 'energy/get_prefs') {
      return {
        energy_sources: options.noSource
          ? []
          : [
              {
                type: 'grid',
                flow_from: [{ stat_energy_from: ENERGY_STAT, stat_cost: COST_STAT }],
              },
            ],
        device_consumption: options.noDevices
          ? []
          : DEVICES.map((device) => ({
              stat_consumption: device.stat,
              name: device.name,
              included_in_stat: device.included,
            })),
      } as T;
    }
    if (message.type === 'recorder/statistics_during_period') {
      const start = Date.parse(String(message.start_time));
      const end = Date.parse(String(message.end_time));
      const ids = message.statistic_ids as string[];
      const period = message.period as string;
      const result: Record<string, { start: number; end: number; change: number }[]> = {};
      const hourlyFrom = midnight(options.hourlyDays ?? 0);
      for (const id of ids) {
        const rows: { start: number; end: number; change: number }[] = [];
        for (const day of days) {
          if (day.start < start || day.start >= end) continue;
          const hourly = day.start >= hourlyFrom && (options.hourlyDays ?? 0) > 0;
          if (id === ENERGY_STAT || id === COST_STAT) {
            const cost = id === COST_STAT;
            if (period === 'hour') {
              if (hourly) {
                PROFILE.forEach((share, hour) => {
                  const kwh = day.kwh * share;
                  rows.push({
                    start: day.start + hour * 3_600_000,
                    end: day.start + (hour + 1) * 3_600_000,
                    change: cost ? kwh * BLEND : kwh,
                  });
                });
              } else {
                // Daily data comes as one row at midnight.
                rows.push({
                  start: day.start,
                  end: day.start + 3_600_000,
                  change: cost ? day.kwh * BLEND : day.kwh,
                });
              }
            } else {
              rows.push({
                start: day.start,
                end: day.start + 86_400_000,
                change: cost ? day.kwh * BLEND : day.kwh,
              });
            }
            continue;
          }
          const device = DEVICES.find((item) => item.stat === id);
          if (!device) continue;
          // Devices measured for the last 40 days only, with a little variety.
          if (day.start < midnight(40)) continue;
          const wobble = 0.7 + ((day.start / 86_400_000) % 7) / 10;
          rows.push({ start: day.start, end: day.start + 86_400_000, change: device.kwh * wobble });
        }
        if (rows.length) result[id] = rows;
      }
      return result as T;
    }
    if (!fallback) throw new Error(`unsupported: ${String(message.type)}`);
    return fallback<T>(message);
  };
}
