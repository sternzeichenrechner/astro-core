import '../src/time/tzdata-full.ts';
import { computeChart, formatOffset, longitude, offsetAtUtc, type BirthPlace, type Chart } from '../src/index.ts';

const PLACES: Record<string, BirthPlace> = {
  'Munich': { lat: 48.137, lon: 11.576, tz: 'Europe/Berlin', country: 'DE', admin1: '02' },
  'Dresden': { lat: 51.051, lon: 13.738, tz: 'Europe/Berlin', country: 'DE', admin1: '13' },
  'Berlin': { lat: 52.52, lon: 13.405, tz: 'Europe/Berlin', country: 'DE', admin1: '16' },
  'Hamburg': { lat: 53.551, lon: 9.994, tz: 'Europe/Berlin', country: 'DE', admin1: '04' },
  'Cologne': { lat: 50.938, lon: 6.957, tz: 'Europe/Berlin', country: 'DE', admin1: '07' },
  'Vienna': { lat: 48.208, lon: 16.372, tz: 'Europe/Vienna', country: 'AT' },
  'Zurich': { lat: 47.377, lon: 8.54, tz: 'Europe/Zurich', country: 'CH' },
  'Amsterdam': { lat: 52.374, lon: 4.89, tz: 'Europe/Amsterdam', country: 'NL' },
  'Stockholm': { lat: 59.333, lon: 18.065, tz: 'Europe/Stockholm', country: 'SE' },
  'Oslo': { lat: 59.913, lon: 10.746, tz: 'Europe/Oslo', country: 'NO' },
  'Tromsø': { lat: 69.649, lon: 18.956, tz: 'Europe/Oslo', country: 'NO' },
  'London': { lat: 51.507, lon: -0.128, tz: 'Europe/London', country: 'GB' },
  'New York': { lat: 40.713, lon: -74.006, tz: 'America/New_York', country: 'US' },
  'Sydney': { lat: -33.868, lon: 151.207, tz: 'Australia/Sydney', country: 'AU' },
};
const SIGN = ['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces'];
const NAME: Record<string, string> = { sun: 'Sun', moon: 'Moon', mercury: 'Mercury', venus: 'Venus', mars: 'Mars', jupiter: 'Jupiter', saturn: 'Saturn', uranus: 'Uranus', neptune: 'Neptune', pluto: 'Pluto', trueNode: 'True node' };
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const pos = (lon: number) => {
  const m = Math.floor((((lon % 360) + 360) % 360) * 60);
  return `${Math.floor((m % 1800) / 60)}° ${String(m % 60).padStart(2, '0')}′ ${SIGN[Math.floor(m / 1800)]}`;
};

/** Lit part of the disk for an elongation in degrees, as an SVG path on a unit circle. */
function moonPath(elong: number): string {
  const r = Math.cos((elong * Math.PI) / 180);
  const waxing = elong < 180;
  return `M0,-1 A1,1 0 0 ${waxing ? 1 : 0} 0,1 A${Math.abs(r).toFixed(4)},1 0 0 ${(waxing ? r > 0 : r <= 0) ? 0 : 1} 0,-1Z`;
}

function browserOffset(zone: string, utcMs: number): string {
  try {
    const p = new Intl.DateTimeFormat('en', { timeZone: zone, timeZoneName: 'longOffset' }).formatToParts(utcMs).find((x) => x.type === 'timeZoneName')!.value;
    return p === 'GMT' ? '+00:00' : p.replace('GMT', '');
  } catch {
    return 'not supported';
  }
}

function code(city: string, date: string, time: string, p: BirthPlace): string {
  const [y, m, d] = date.split('-').map(Number);
  const [h, mi] = time.split(':').map(Number);
  const admin = p.admin1 ? `, admin1: '${p.admin1}'` : '';
  return `import '@sternzeichenrechner/astro-core/tzdata';
import { computeChart } from '@sternzeichenrechner/astro-core';

// ${city}
const chart = computeChart({
  year: ${y}, month: ${m}, day: ${d},
  time: { hour: ${h}, minute: ${mi} },
  place: { lat: ${p.lat}, lon: ${p.lon}, tz: '${p.tz}', country: '${p.country}'${admin} },
});
chart.utcOffset.label;  // the offset used
chart.angles.asc;       // longitude in degrees
chart.houses.cusps;     // twelve house cusps`;
}

function run(): void {
  const city = $<HTMLSelectElement>('city').value;
  const date = $<HTMLInputElement>('date').value;
  const time = $<HTMLInputElement>('time').value;
  if (!date || !time) return;
  const p = PLACES[city]!;
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  const [hour, minute] = time.split(':').map(Number) as [number, number];
  if (year < 1850 || year > 2100) { $('off').textContent = 'Years 1850 to 2100'; return; }
  const c: Chart = computeChart({ year, month, day, time: { hour, minute }, place: p });
  const ours = formatOffset(c.utcOffset.source === 'lmt' ? c.utcOffset.seconds : offsetAtUtc(c.utcOffset.zone, c.utcMs / 1000).offsetSec);
  const theirs = browserOffset(p.tz, c.utcMs);
  $('off').textContent = `UTC ${ours}`;
  $('utc').textContent = `${c.utcIso.slice(0, 10)} ${c.utcIso.slice(11, 16)} UTC`;
  $('intl').textContent = `UTC ${theirs}`;
  $('verdict').textContent = theirs === ours ? 'Your browser agrees for this moment.'
    : c.utcOffset.source === 'lmt' ? 'Before standard time the local mean time of the place applies.'
    : 'Your browser gives a different offset. Its time zone data has no separate history for this place.';
  const elong = (longitude('moon', c.utcMs) - longitude('sun', c.utcMs) + 360) % 360;
  $('lit').setAttribute('d', moonPath(elong));
  $('moon').textContent = `${Math.round(((1 - Math.cos((elong * Math.PI) / 180)) / 2) * 100)}% lit, ${elong < 180 ? 'waxing' : 'waning'}`;
  const rows = c.bodies.filter((b) => NAME[b.id]).map((b) => `<tr><th scope="row">${NAME[b.id]}</th><td>${pos(b.lon)}</td><td>${b.house}</td><td>${b.retrograde && b.id !== 'trueNode' ? 'retrograde' : ''}</td></tr>`);
  $('rows').innerHTML = `<tr><th scope="row">Ascendant</th><td>${pos(c.angles!.asc)}</td><td>1</td><td></td></tr><tr><th scope="row">Midheaven</th><td>${pos(c.angles!.mc)}</td><td></td><td></td></tr>` + rows.join('');
  $('sys').textContent = c.houses!.fallback ? 'Houses: whole sign, because Placidus is not defined this far north.' : 'Houses: Placidus.';
  $('src').textContent = code(city, date, time, p);
}

$('city').innerHTML = Object.keys(PLACES).map((c) => `<option>${c}</option>`).join('');
for (const id of ['city', 'date', 'time']) $(id).addEventListener('input', run);
for (const b of document.querySelectorAll<HTMLButtonElement>('[data-set]')) {
  b.addEventListener('click', () => {
    const [c, d, t] = b.dataset.set!.split('|') as [string, string, string];
    $<HTMLSelectElement>('city').value = c;
    $<HTMLInputElement>('date').value = d;
    $<HTMLInputElement>('time').value = t;
    run();
  });
}
run();
