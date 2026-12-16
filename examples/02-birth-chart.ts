// Ulm, 14 March 1879, 11:30 local mean time.
import '../src/time/tzdata-full.ts';
import { computeChart, formatPositionDe } from '../src/index.ts';

const chart = computeChart({
  year: 1879, month: 3, day: 14,
  time: { hour: 11, minute: 30 },
  place: { lat: 48.383, lon: 10, tz: 'Europe/Berlin', country: 'DE', admin1: '01' },
});
console.log(chart.utcOffset.label, chart.utcOffset.source);
console.log('Ascendant', formatPositionDe(chart.angles!.asc));
for (const b of chart.bodies) console.log(b.id, formatPositionDe(b.lon), 'house', b.house, b.retrograde ? 'R' : '');
