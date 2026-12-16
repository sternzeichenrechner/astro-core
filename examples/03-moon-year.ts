// All full Moons of 2027 in German time.
import '../src/time/tzdata-full.ts';
import { moonPhases, SIGN_DE, utcToLocal } from '../src/index.ts';

const two = (n: number) => String(n).padStart(2, '0');
for (const p of moonPhases(2027).filter((x) => x.phase === 'full')) {
  const t = utcToLocal('Europe/Berlin', p.utcMs);
  console.log(`${t.year}-${two(t.month)}-${two(t.day)} ${two(t.hour)}:${two(t.minute)}`, SIGN_DE[p.sign]);
}
