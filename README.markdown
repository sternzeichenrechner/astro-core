# astro-core

Planet positions, Ascendant and houses, Moon phases, eclipses and the UTC offset that was really in force at a place and date. TypeScript, runs in browsers, Workers and Node, one dependency ([astronomy-engine](https://github.com/cosinekitty/astronomy), MIT).

This is the calculation behind the [birth chart calculator of Sternzeichenrechner.de](https://sternzeichenrechner.de/geburtshoroskop-berechnen) (German). A [demo page](https://sternzeichenrechner.github.io/astro-core/) shows it with a form.

The package is not on npm yet. Until then, clone the repository and build it:

```
git clone https://github.com/sternzeichenrechner/astro-core
cd astro-core && npm install && npm run build
```

## Three examples

**1. One clock time, two instants.** In June 1945 clocks in Berlin and the Soviet zone ran three hours ahead of UTC, in the western zones two.

```ts
import '@sternzeichenrechner/astro-core/tzdata';
import { formatOffset, resolveLocalTime, zoneForPlace } from '@sternzeichenrechner/astro-core';

const noon = { year: 1945, month: 6, day: 1, hour: 12, minute: 0 };
const munich = zoneForPlace({ tz: 'Europe/Berlin', country: 'DE', admin1: '02' });
const dresden = zoneForPlace({ tz: 'Europe/Berlin', country: 'DE', admin1: '13' });

formatOffset(resolveLocalTime(munich, noon).result.offsetSec);  // "+02:00"
formatOffset(resolveLocalTime(dresden, noon).result.offsetSec); // "+03:00"
```

`admin1` is the GeoNames code of the German state. Leipzig and Thuringia were under American administration until the beginning of July 1945, for them the result can be an hour off in those first weeks.

**2. A birth chart.** Ulm, 14 March 1879, 11:30. Germany had no standard time yet, so the local mean time of the place applies.

```ts
const chart = computeChart({
  year: 1879, month: 3, day: 14,
  time: { hour: 11, minute: 30 },
  place: { lat: 48.383, lon: 10, tz: 'Europe/Berlin', country: 'DE', admin1: '01' },
});
chart.utcOffset.label;                 // "+00:40"
formatPositionDe(chart.angles!.asc);   // "11°37' Krebs"
```

Without a birth time pass `time: null`. Angles and houses are then `null`, and every body carries the range of signs it passes during that day.

**3. The full Moons of a year** in local time.

```ts
for (const p of moonPhases(2027).filter((x) => x.phase === 'full')) {
  const t = utcToLocal('Europe/Berlin', p.utcMs);
  console.log(t.day, t.month, SIGN_DE[p.sign]);   // 22 1 Löwe ...
}
```

## Why not `Intl`?

Browsers ship the IANA database without the file `backzone`. Places that share their clock with another city since 1970 lose their earlier history there. For 1 July 1946 a current Chrome gives Stockholm UTC+2, the summer time of Berlin. Sweden had no summer time that year. This package is compiled with `backzone` and returns UTC+1.

`resolveLocalTime` also tells you when a clock time happened twice or not at all because of a clock change, and returns both readings.

## What is in it

| Area | Functions |
|---|---|
| Time | `resolveLocalTime`, `offsetAtUtc`, `utcToLocal`, `transitionsBetween`, `tzSubset`, `zoneForPlace` |
| Positions | `bodyPosition`, `allPositions`, `longitude`, `speed`, `sunSignAt` |
| Chart | `computeChart`, `ascendantDistribution`, `aspects` |
| Houses | `housesFromAngles`, `houseOf`, five systems: Placidus, Koch, Porphyry, equal, whole sign |
| Year tables | `moonPhases`, `moonIngresses`, `yearIngresses`, `retrogradePeriods`, `eclipses`, `localSolarEclipses`, `riseSet` |

Bodies: Sun to Pluto, mean and true lunar node, mean Lilith. Chiron is missing.

## Accuracy

In 3,000 random charts from 1930 to 2020 no body from Sun to Pluto was more than 19 arcseconds away from the Swiss Ephemeris. Ascendant, Midheaven and Placidus cusps stayed below one arcsecond outside the polar regions. Table, method and the CSV file with every case: [validation](https://sternzeichenrechner.de/daten/validierung). North of about 66.6 degrees Placidus and Koch are not always defined, the package then falls back to whole sign houses and says so in `chart.notes`.

Signs, houses and aspects are conventions of astrology. The package computes where things are and makes no claim about their meaning.

## Auf Deutsch

Die Bibliothek rechnet Planetenstände, Aszendent, Häuser, Mondphasen und Finsternisse und kennt die historischen Uhrzeiten, auch die getrennten Sommerzeiten der Besatzungszonen 1945. Wie wir damit auf der Website rechnen, steht in der [Methodik](https://sternzeichenrechner.de/methodik).

## Licence

MIT for the code. The time zone data comes from the IANA time zone database 2026f (public domain).
Questions: kontakt@sternzeichenrechner.de
