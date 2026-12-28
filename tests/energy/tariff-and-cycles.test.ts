import { describe, expect, it } from 'vitest';
import {
  billHistory,
  currentCycle,
  cycleStartOf,
  nextCycleStart,
  previousCycle,
} from '../../src/energy/cycle';
import {
  addDays,
  buildDays,
  dateKey,
  dateStart,
  dayTotal,
  daysBetween,
  offPeakShare,
  totals,
  type Change,
} from '../../src/energy/days';
import { resolveEnergyBase } from '../../src/energy/config';
import { costColor, deltaColor, median } from '../../src/energy/format';
import {
  dailySubscription,
  offPeakShareOfDay,
  offPeakShareOfHour,
  parseRange,
  periodAt,
  resolveTariff,
  type Tariff,
} from '../../src/energy/tariff';

const fail = (message: string): never => {
  throw new Error(message);
};

/** A made-up contract (Acme Energy, peak / off-peak): every value is invented. */
const TARIFF: Tariff = resolveTariff(
  {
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
  },
  fail,
);

/** Made-up daily kWh, 18 August to 28 October 2026. */
const SERIES = Array.from({ length: 72 }, (_, index) => 8 + ((index * 7) % 9));
const BLEND = 0.2;

function daily(): { energy: Change[]; cost: Change[] } {
  const energy: Change[] = [];
  const cost: Change[] = [];
  SERIES.forEach((kwh, index) => {
    const start = dateStart(addDays('2026-08-18', index));
    energy.push({ start, change: kwh });
    cost.push({ start, change: kwh * BLEND });
  });
  return { energy, cost };
}

describe('tariff', () => {
  it('parses off-peak hours', () => {
    expect(parseRange('01:20-06:20')).toEqual({ from: 80, to: 380 });
    expect(parseRange('22:00 – 06:00')).toEqual({ from: 1320, to: 360 });
    expect(parseRange('25:00-06:00')).toBeUndefined();
    expect(parseRange('nope')).toBeUndefined();
  });

  it('splits hours and days', () => {
    const ranges = TARIFF.offPeakRanges;
    expect(offPeakShareOfHour(ranges, 60)).toBeCloseTo(40 / 60);
    expect(offPeakShareOfHour(ranges, 2 * 60)).toBe(1);
    expect(offPeakShareOfHour(ranges, 6 * 60)).toBeCloseTo(20 / 60);
    expect(offPeakShareOfHour(ranges, 18 * 60)).toBe(0);
    expect(offPeakShareOfDay(ranges)).toBeCloseTo(1 / 3);
    const night = [parseRange('22:00-06:00')!];
    expect(offPeakShareOfHour(night, 23 * 60)).toBe(1);
    expect(offPeakShareOfDay(night)).toBeCloseTo(1 / 3);
  });

  it('finds the current period', () => {
    const now = new Date(2026, 9, 29, 16, 35).getTime();
    const period = periodAt(TARIFF.offPeakRanges, now)!;
    expect(period.offPeak).toBe(true);
    expect(new Date(period.start).getHours()).toBe(13);
    expect(new Date(period.start).getMinutes()).toBe(40);
    expect(new Date(period.end).getHours()).toBe(16);
    expect(new Date(period.end).getMinutes()).toBe(40);
    const evening = periodAt(TARIFF.offPeakRanges, new Date(2026, 9, 29, 18, 0).getTime())!;
    expect(evening.offPeak).toBe(false);
    const end = new Date(evening.end);
    expect([end.getDate(), end.getHours(), end.getMinutes()]).toEqual([30, 1, 20]);
    expect(periodAt([], now)).toBeUndefined();
  });

  it('validates the options', () => {
    expect(() => resolveTariff(undefined, fail)).toThrow(/peak/);
    expect(() => resolveTariff({ peak: 0.2, off_peak_hours: ['22:00-06:00'] }, fail)).toThrow(
      /off_peak/,
    );
    expect(() => resolveTariff({ peak: 0.2, billing_day: 31 }, fail)).toThrow(/billing_day/);
    expect(() =>
      resolveTariff(
        { peak: 0.2, invoices: [{ from: '2026-10-04', to: '2026-09-05', total: 3 }] },
        fail,
      ),
    ).toThrow(/invoices/);
    expect(dailySubscription(TARIFF)).toBeCloseTo((15 * 12) / 365, 3);
  });

  it('reads the shared options', () => {
    const base = resolveEnergyBase('vivid-bill-card', {
      type: 'custom:vivid-bill-card',
      energy: 'linky:123',
      tariff: { peak: 0.2 },
    });
    expect(base.energy).toBe('linky:123');
    expect(() =>
      resolveEnergyBase('vivid-bill-card', { energy: 'not an id', tariff: { peak: 0.2 } }),
    ).toThrow(/statistic/);
  });
});

describe('days', () => {
  it('handles dates', () => {
    expect(addDays('2026-10-31', 1)).toBe('2026-11-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(daysBetween('2026-10-12', '2026-11-12')).toBe(31);
    expect(dateKey(dateStart('2026-10-25'))).toBe('2026-10-25');
  });

  it('keeps daily data unsplit and splits hourly data', () => {
    const start = dateStart('2026-10-28');
    const hourly: Change[] = [{ start, change: 20 }];
    const days = buildDays([{ start, change: 20 }], undefined, hourly, TARIFF);
    expect(days[0]?.peakKwh).toBeUndefined();
    const hours: Change[] = Array.from({ length: 24 }, (_, hour) => ({
      start: start + hour * 3_600_000,
      change: 1,
    }));
    const split = buildDays([{ start, change: 24 }], undefined, hours, TARIFF)[0]!;
    expect(split.offPeakKwh).toBeCloseTo(8);
    expect(split.peakKwh).toBeCloseTo(16);
    const sums = totals([split], TARIFF);
    expect(offPeakShare(sums)).toBeCloseTo(1 / 3);
    expect(dayTotal(split, TARIFF)).toBeCloseTo(16 * 0.25 + 8 * 0.15 + dailySubscription(TARIFF));
  });

  it('prefers the cost statistic', () => {
    const { energy, cost } = daily();
    const days = buildDays(energy, cost, undefined, TARIFF);
    expect(days).toHaveLength(SERIES.length);
    expect(days.at(-1)?.statCost).toBeCloseTo(SERIES.at(-1)! * BLEND);
  });
});

describe('billing cycles', () => {
  it('finds cycle bounds', () => {
    expect(cycleStartOf('2026-10-29', 12)).toBe('2026-10-12');
    expect(cycleStartOf('2026-10-05', 12)).toBe('2026-09-12');
    expect(cycleStartOf('2026-01-03', 12)).toBe('2025-12-12');
    expect(nextCycleStart('2026-10-12')).toBe('2026-11-12');
    expect(nextCycleStart('2026-12-12')).toBe('2027-01-12');
  });

  it('projects the current cycle like the invoice', () => {
    const { energy, cost } = daily();
    const days = buildDays(energy, cost, undefined, TARIFF);
    const cycle = currentCycle(days, TARIFF, '2026-10-29');
    expect(cycle.start).toBe('2026-10-05');
    expect(cycle.end).toBe('2026-11-05');
    expect(cycle.length).toBe(31);
    expect(cycle.dataDays).toBe(24);
    expect(cycle.dayIndex).toBe(25);
    expect(cycle.toDate).toBeCloseTo(288 * BLEND + 24 * dailySubscription(TARIFF), 2);
    expect(cycle.projected).toBeCloseTo(89.9, 0);
    expect(cycle.low).toBeCloseTo(89.7, 0);
    expect(cycle.low).toBeLessThan(cycle.projected);
    expect(cycle.high).toBeCloseTo(cycle.projected, 6);
    const previous = previousCycle(days, TARIFF, '2026-10-29')!;
    expect(previous.invoice?.total).toBe(100);
    expect(previous.projected).toBe(100);
  });

  it('builds the bill history', () => {
    const { energy, cost } = daily();
    const days = buildDays(energy, cost, undefined, TARIFF);
    const bars = billHistory(days, TARIFF, '2026-10-29');
    expect(bars.map((bar) => bar.kind)).toEqual(['invoice', 'invoice', 'current', 'next']);
    const invoice = bars[1]!;
    expect(invoice.subscription).toBe(15);
    expect((invoice.peak ?? 0) + (invoice.offPeak ?? 0) + invoice.subscription).toBeCloseTo(100);
    expect(invoice.peak).toBeCloseTo(70, 1);
    expect(invoice.offPeak).toBeCloseTo(15, 1);
    const current = bars[2]!;
    expect(current.spent).toBeCloseTo(288 * BLEND + 24 * dailySubscription(TARIFF), 2);
    expect(current.energy).toBeDefined();
    expect(bars[3]!.total).toBeGreaterThan(80);
  });

  it('computes cycles without invoices', () => {
    const { energy, cost } = daily();
    const days = buildDays(energy, cost, undefined, TARIFF);
    const bars = billHistory(days, { ...TARIFF, invoices: [] }, '2026-10-29');
    expect(bars.map((bar) => bar.kind)).toEqual(['computed', 'computed', 'current', 'next']);
    expect(bars[1]!.start).toBe('2026-09-05');
  });
});

describe('energy colors', () => {
  it('colors days and deltas', () => {
    // An orange that grows more intense with the cost; amber and indigo stay for the tariff.
    expect(costColor(0.4)).toEqual([104, 72, 58]);
    expect(costColor(1)).toEqual([214, 116, 56]);
    expect(costColor(3)).toEqual([255, 70, 46]);
    expect(deltaColor(-0.1)).toEqual([102, 187, 106]);
    expect(deltaColor(0.25)).toEqual([255, 112, 67]);
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });
});
