// Historical UTC offsets. Sources: IANA tzdb 2026f with backzone (europe, backzone files),
// PTB history as summarized in https://de.wikipedia.org/wiki/Sommerzeit_in_Deutschland.

import { describe, expect, it } from 'vitest';
import '../src/time/tzdata-full.ts';
import { zoneForPlace } from '../src/chart.ts';
import { canonicalZone, formatOffset, offsetAtUtc, resolveLocalTime, tzDataVersion, utcToLocal } from '../src/time/tz.ts';

const off = (zone: string, y: number, m: number, d: number, h = 12, mi = 0, lon?: number) => {
  const r = resolveLocalTime(zone, { year: y, month: m, day: d, hour: h, minute: mi }, { lon });
  return formatOffset(r.result.offsetSec);
};
const WEST = zoneForPlace({ tz: 'Europe/Berlin', country: 'DE', admin1: '02' }); // Bayern
const EAST = zoneForPlace({ tz: 'Europe/Berlin', country: 'DE', admin1: '13' }); // Sachsen

describe('tz data', () => {
  it('is the backzone build', () => {
    expect(tzDataVersion()).toMatch(/\+backzone$/);
    expect(canonicalZone('Europe/Oslo')).toBe('Europe/Oslo'); // a real zone again, not a link to Berlin
  });

  it('maps western states to Europe/Berlin~West and the DDR states to Europe/Berlin', () => {
    expect(WEST).toBe('Europe/Berlin~West');
    expect(EAST).toBe('Europe/Berlin');
    expect(zoneForPlace({ tz: 'Europe/Berlin', country: 'DE', admin1: '16' })).toBe('Europe/Berlin');
    expect(zoneForPlace({ tz: 'Europe/Vienna', country: 'AT', admin1: '09' })).toBe('Europe/Vienna');
  });
});

describe('Germany 1945 to 1980', () => {
  it('1945: double summer time in Berlin and the Soviet zone only', () => {
    expect(off(EAST, 1945, 6, 1)).toBe('+03:00');
    expect(off(WEST, 1945, 6, 1)).toBe('+02:00');
    expect(off(EAST, 1945, 9, 20)).toBe('+03:00');
    expect(off(WEST, 1945, 9, 20)).toBe('+01:00');
    expect(off(EAST, 1945, 10, 15)).toBe('+02:00');
    expect(off(WEST, 1945, 10, 15)).toBe('+01:00');
    expect(off(EAST, 1945, 12, 1)).toBe('+01:00');
  });
  it('1946 to 1949 identical in all zones, 1947 double summer time everywhere', () => {
    for (const z of [EAST, WEST]) {
      expect(off(z, 1946, 7, 1)).toBe('+02:00');
      expect(off(z, 1947, 6, 1)).toBe('+03:00');
      expect(off(z, 1947, 8, 1)).toBe('+02:00');
      expect(off(z, 1948, 7, 1)).toBe('+02:00');
      expect(off(z, 1949, 7, 1)).toBe('+02:00');
    }
  });
  it('no summer time 1950 to 1979 in West Germany or the DDR', () => {
    for (const z of [EAST, WEST]) for (const y of [1950, 1961, 1975, 1979]) expect(off(z, y, 7, 1)).toBe('+01:00');
  });
  it('1980 restart on 06.04.1980 02:00 in both states', () => {
    for (const z of [EAST, WEST]) {
      expect(off(z, 1980, 7, 1)).toBe('+02:00');
      expect(resolveLocalTime(z, { year: 1980, month: 4, day: 6, hour: 2, minute: 30 }).status).toBe('nonexistent');
      expect(off(z, 1980, 10, 1)).toBe('+01:00'); // ended 28.09.1980
    }
  });
});

describe('Switzerland and Austria', () => {
  it('Switzerland: DST 1941 and 1942, none 1943 to 1980, from 1981', () => {
    expect(off('Europe/Zurich', 1941, 6, 1)).toBe('+02:00');
    expect(off('Europe/Zurich', 1942, 6, 1)).toBe('+02:00');
    expect(off('Europe/Zurich', 1944, 7, 1)).toBe('+01:00');
    expect(off('Europe/Zurich', 1980, 7, 1)).toBe('+01:00');
    expect(off('Europe/Berlin', 1980, 7, 1)).toBe('+02:00');
    expect(off('Europe/Zurich', 1981, 8, 8, 8, 40)).toBe('+02:00');
  });
  it('Austria: back to DST in 1980, not in 1979', () => {
    expect(off('Europe/Vienna', 1979, 7, 1)).toBe('+01:00');
    expect(off('Europe/Vienna', 1980, 7, 1)).toBe('+02:00');
  });
});

describe('backzone history that Intl gets wrong', () => {
  it('Oslo summer time 1960, Berlin none', () => {
    expect(off('Europe/Oslo', 1960, 6, 1)).toBe('+02:00');
    expect(off('Europe/Berlin', 1960, 6, 1)).toBe('+01:00');
  });
  it('Amsterdam 1937: mean time, then +01:20 summer time', () => {
    expect(off('Europe/Amsterdam', 1937, 1, 15)).toBe('+00:19:32'); // Amsterdam mean time until 01.07.1937
    expect(off('Europe/Amsterdam', 1937, 7, 15)).toBe('+01:20');
  });
});

describe('wall-time edge cases', () => {
  it('spring-forward gap and fall-back overlap', () => {
    const gap = resolveLocalTime('Europe/Berlin', { year: 2026, month: 3, day: 29, hour: 2, minute: 30 });
    expect(gap.status).toBe('nonexistent');
    expect(gap.candidates.map((c) => formatOffset(c.offsetSec))).toEqual(['+01:00', '+02:00']);
    const amb = resolveLocalTime('Europe/Berlin', { year: 2026, month: 10, day: 25, hour: 2, minute: 30 });
    expect(amb.status).toBe('ambiguous');
    expect(amb.candidates.map((c) => formatOffset(c.offsetSec))).toEqual(['+02:00', '+01:00']);
    const later = resolveLocalTime('Europe/Berlin', { year: 2026, month: 10, day: 25, hour: 2, minute: 30 }, { prefer: 'later' });
    expect(formatOffset(later.result.offsetSec)).toBe('+01:00');
  });
  it('local mean time of the birthplace before 1893', () => {
    expect(off('Europe/Berlin', 1879, 3, 14, 11, 30, 10.0)).toBe('+00:40');
    expect(off('Europe/Berlin', 1879, 3, 14, 11, 30)).toBe('+00:53:28'); // Berlin LMT without a place longitude
  });
  it('recurring rules after the compiled range (2038+)', () => {
    expect(off('Europe/Berlin', 2045, 7, 1)).toBe('+02:00');
    expect(off('Europe/Berlin', 2045, 12, 1)).toBe('+01:00');
    expect(off('America/New_York', 2050, 7, 1)).toBe('-04:00');
    expect(off('Australia/Sydney', 2050, 1, 1)).toBe('+11:00');
  });
  it('utcToLocal round trip', () => {
    const r = resolveLocalTime('Europe/Vienna', { year: 1990, month: 7, day: 14, hour: 23, minute: 15 });
    const l = utcToLocal('Europe/Vienna', r.result.utcMs);
    expect([l.year, l.month, l.day, l.hour, l.minute]).toEqual([1990, 7, 14, 23, 15]);
  });
});

describe('agreement with Intl where backzone does not apply', () => {
  // Intl (ICU) lacks backzone, so compare only 1970 onward, and only Europe, where tzdb
  // releases between the ICU copy and 2026f did not change rules.
  it('Europe/* offsets 1970 to 2025 match Intl', () => {
    const fmt = new Map<string, Intl.DateTimeFormat>();
    const intlOff = (zone: string, ms: number) => {
      let f = fmt.get(zone);
      if (!f) fmt.set(zone, (f = new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'longOffset' })));
      const s = f.formatToParts(new Date(ms)).find((p) => p.type === 'timeZoneName')!.value;
      const m = s.match(/GMT([+-])(\d+):(\d+)/);
      return m ? (m[1] === '-' ? -1 : 1) * (+m[2]! * 3600 + +m[3]! * 60) : 0;
    };
    const zones = ['Europe/Berlin', 'Europe/Vienna', 'Europe/Zurich', 'Europe/London', 'Europe/Paris', 'Europe/Rome', 'Europe/Istanbul', 'Europe/Warsaw', 'Europe/Moscow', 'Europe/Kyiv', 'Europe/Lisbon', 'Europe/Athens'];
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (const z of zones) {
      for (let k = 0; k < 500; k++) {
        const ms = Date.UTC(1970, 0, 1) + rnd() * (Date.UTC(2026, 0, 1) - Date.UTC(1970, 0, 1));
        expect(offsetAtUtc(z, Math.floor(ms / 1000)).offsetSec, `${z} ${new Date(ms).toISOString()}`).toBe(intlOff(z, ms));
      }
    }
  });
});
