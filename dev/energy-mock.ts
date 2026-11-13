/**
 * Energy data for the preview page: a Linky meter (daily kWh and cost, hourly
 * kWh when asked), the energy sensors Vivid Pilot generates per room and per
 * category, and a made-up contract.
 * Answers `energy/get_prefs` and `recorder/statistics_during_period` like Home
 * Assistant.
 */
import type { HassEntity, HomeAssistant } from '../src/core/hass-types';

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

/** Energy sensors of Vivid Pilot: node, kWh per day. */
const DEVICES = [
  { stat: 'sensor.vivid_pilot_salon_energy', node: 'salon', name: 'Salon Énergie', kwh: 0.45 },
  {
    stat: 'sensor.vivid_pilot_salon_light_energy',
    node: 'salon__light',
    name: 'Salon Énergie lumières',
    kwh: 0.28,
  },
  {
    stat: 'sensor.vivid_pilot_salon_led_energy',
    node: 'salon__led',
    name: 'Salon Énergie LEDs',
    kwh: 0.17,
  },
  {
    stat: 'sensor.vivid_pilot_chambre_energy',
    node: 'chambre',
    name: 'Chambre Énergie',
    kwh: 0.06,
  },
  { stat: 'sensor.vivid_pilot_sdb_energy', node: 'sdb', name: 'Salle de bain Énergie', kwh: 0.09 },
];

/** The rooms of the energy sensors. */
export const ENERGY_AREAS = {
  salon: { area_id: 'salon', name: 'Salon' },
  chambre: { area_id: 'chambre', name: 'Chambre' },
  sdb: { area_id: 'sdb', name: 'Salle de bain' },
};

/** States of Vivid Pilot's energy sensors (none with `noDevices`). */
export function energyStates(options: EnergyMockOptions = {}): Record<string, HassEntity> {
  if (options.noDevices) return {};
  const at = new Date().toISOString();
  return Object.fromEntries(
    DEVICES.map((device) => [
      device.stat,
      {
        entity_id: device.stat,
        state: String(device.kwh * 30),
        attributes: {
          friendly_name: device.name,
          unit_of_measurement: 'kWh',
          device_class: 'energy',
          state_class: 'total_increasing',
          vivid_pilot_node: device.node,
          vivid_pilot_kind: 'energy',
        },
        last_changed: at,
        last_updated: at,
      },
    ]),
  );
}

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
  /** No energy sensor from Vivid Pilot. */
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
