// The same wall clock time in Munich and Dresden in June 1945 is not the same instant.
import '../src/time/tzdata-full.ts';
import { formatOffset, resolveLocalTime, zoneForPlace } from '../src/index.ts';

const noon = { year: 1945, month: 6, day: 1, hour: 12, minute: 0 };
for (const [city, admin1] of [['Munich', '02'], ['Dresden', '13']] as const) {
  const zone = zoneForPlace({ tz: 'Europe/Berlin', country: 'DE', admin1 });
  const r = resolveLocalTime(zone, noon).result;
  console.log(city, zone, formatOffset(r.offsetSec), new Date(r.utcMs).toISOString());
}
