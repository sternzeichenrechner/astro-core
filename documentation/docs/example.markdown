# A worked example

Ulm, 14 March 1879, half past eleven in the morning.

    import '@sternzeichenrechner/astro-core/tzdata';
    import { computeChart, formatPositionDe } from '@sternzeichenrechner/astro-core';

    const chart = computeChart({
      year: 1879, month: 3, day: 14,
      time: { hour: 11, minute: 30 },
      place: { lat: 48.383, lon: 10, tz: 'Europe/Berlin', country: 'DE', admin1: '01' },
    });

**Step 1, the instant.** `chart.utcOffset` says `+00:40` with source `lmt`, local mean time. World time is therefore 10:50, see `chart.utcIso`.

**Step 2, the angles.** `chart.angles.asc` is the longitude of the Ascendant in degrees. `formatPositionDe` writes it as `11°37' Krebs`, 11 degrees 37 minutes of Cancer.

**Step 3, the bodies.**

| Body | Position | House |
|---|---|---|
| Sun | 23°30' Pisces | 10 |
| Moon | 14°31' Sagittarius | 6 |
| Mercury | 3°08' Aries | 10 |
| Venus | 16°59' Aries | 10 |
| Mars | 26°54' Capricorn | 7 |

**Step 4, the notes.** `chart.notes` contains `local-mean-time`. Notes are short codes your interface can translate into a sentence.

## Unknown birth time

Set `time: null`. The positions are then taken at local noon, and each body has a `dayRange` with the signs it passes that day and the moment of the change. `ascendantDistribution` helps when somebody remembers "between six and nine": it returns the share of each rising sign in that window. How the free calculator asks for this in German: [Aszendent ohne Geburtszeit](https://sternzeichenrechner.de/ratgeber/aszendent-ohne-geburtszeit).
