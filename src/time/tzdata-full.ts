/**
 * Registers the full compiled time zone data (about 280 KB raw, all zones). Import it once.
 * Browsers can register a subset instead: `tzSubset` on the server, `registerTzData` in the page.
 *
 * @module
 */
import data from '../../data/tzdata.json' with { type: 'json' };
import { type TzData, registerTzData } from './tz.ts';

registerTzData(data as unknown as TzData);

/** Release of the IANA database the data was compiled from, e.g. "2026f+backzone". */
export const TZ_FULL_VERSION: string = (data as unknown as TzData).version;
