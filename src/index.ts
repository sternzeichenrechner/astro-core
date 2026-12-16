/**
 * Birth charts, Moon phases, eclipses and historical UTC offsets.
 *
 * The time zone part is compiled from the IANA database including its file "backzone", so places such as
 * Oslo, Stockholm or Amsterdam keep their own history before 1970. Western Germany in 1945 has a zone of its own.
 * The package is the calculation behind the German site
 * [Sternzeichenrechner.de](https://sternzeichenrechner.de/daten/validierung), where 3,000 test charts are compared
 * with the Swiss Ephemeris.
 *
 * ```ts
 * import '@sternzeichenrechner/astro-core/tzdata';
 * import { moonPhases } from '@sternzeichenrechner/astro-core';
 *
 * const fullMoons = moonPhases(2027).filter((p) => p.phase === 'full');
 * ```
 *
 * @module
 */
export * from './zodiac.ts';
export * from './ephemeris.ts';
export * from './houses.ts';
export * from './chart.ts';
export * from './events.ts';
export * from './time/tz.ts';
