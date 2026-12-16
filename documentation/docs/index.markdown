# astro-core

A library for anyone who needs to turn a birth date, a clock time and a place into an instant, and then into positions on the sky. Those are two separate problems, and the first one causes most of the errors.

## Install

    git clone https://github.com/sternzeichenrechner/astro-core
    cd astro-core && npm install && npm run build

Register the time zone data once, then use the functions:

    import '@sternzeichenrechner/astro-core/tzdata';
    import { computeChart, moonPhases } from '@sternzeichenrechner/astro-core';

In a browser the full data costs about 30 KB compressed. If you know the zone beforehand, cut it down on the server with `tzSubset(['Europe/Vienna'])` and pass the result to `registerTzData` in the page.

## Contents

- [Clock time before 1970](time-zones.markdown): why the offset from your browser can be wrong, and the case of Germany in 1945
- [Houses near the poles](houses.markdown): what happens to Placidus above 66.6 degrees
- [A worked example](example.markdown): one chart from input to house cusps
- [Accuracy](accuracy.markdown): the comparison with the Swiss Ephemeris

## Where it runs

The German calculators for [Ascendant](https://sternzeichenrechner.de/aszendent-berechnen), [Moon sign](https://sternzeichenrechner.de/mondzeichen-berechnen) and [birth chart](https://sternzeichenrechner.de/geburtshoroskop-berechnen) use this calculation in the visitor's browser.
