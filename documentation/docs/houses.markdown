# Houses near the poles

Placidus divides the time a point of the ecliptic needs from rising to culmination into three parts. Beyond the polar circle some points never rise, so there is nothing to divide.

The limit is 90 degrees minus the obliquity of the ecliptic, about 66.56 degrees at present. `polarLimit(obliquity)` returns it. Koch has the same problem.

    const chart = computeChart({
      year: 1990, month: 6, day: 1,
      time: { hour: 12, minute: 0 },
      place: { lat: 69.65, lon: 18.96, tz: 'Europe/Oslo' },
      houseSystem: 'placidus',
      polarFallback: 'porphyry',
    });

    chart.houses.requested  // "placidus"
    chart.houses.system     // "porphyry"
    chart.houses.fallback   // true
    chart.notes             // includes "polar-house-fallback"

`polarFallback` can be `whole-sign` (the default), `equal` or `porphyry`. Show the reader which system was used.

## Systems

There are five: `placidus`, `koch`, `porphyry`, `equal`, `whole-sign`.

Which of them is right is not an astronomical question. They are conventions, and published charts differ for that reason alone. The site explains the twelve houses in German under [Häuser](https://sternzeichenrechner.de/haeuser).
