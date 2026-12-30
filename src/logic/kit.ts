import type { Barbell, Dumbbells, HomeGear, Plate } from '../types';
import { num, parseNum } from './format';
import { buildLoads } from './weights';

/** Skjemaet under «Utstyr hjemme», slik det er skrevet inn. */
export interface PlateText { kg: string; count: string }
export interface KitForm {
  has: Record<HomeGear, boolean>;
  bar: string; collars: string; barPlates: PlateText[];
  count: 1 | 2; handle: string; plates: PlateText[]; single: boolean;
}
export interface Kit { barbell: Barbell | null; dumbbells: Dumbbells | null }

const text = (list: Plate[] | undefined): PlateText[] => (list ?? []).map((p) => ({ kg: num(p.kg), count: String(p.count) }));

/** Det som ligger der fra før. Utstyr jeg ikke har svart på, vises slik appen regner med det i dag. */
export function formOf(loc: Kit & { has?: Partial<Record<HomeGear, boolean>> }, band: boolean): KitForm {
  const on = (g: HomeGear) => loc.has?.[g] ?? true;
  return {
    has: { stang: on('stang'), manualer: on('manualer'), strikk: loc.has?.strikk ?? band, pullupstang: on('pullupstang'), 'tredemølle': on('tredemølle'), sykkel: on('sykkel') },
    bar: loc.barbell ? num(loc.barbell.bar) : '', collars: loc.barbell ? num(loc.barbell.collars) : '', barPlates: text(loc.barbell?.plates),
    count: loc.dumbbells?.count ?? 2, handle: loc.dumbbells ? num(loc.dumbbells.handle) : '', plates: text(loc.dumbbells?.plates), single: loc.dumbbells?.singleConfirmed ?? false,
  };
}

function plates(list: PlateText[], name: string, errors: string[]): Plate[] {
  const out = new Map<number, number>();
  for (const p of list) {
    if (!p.kg.trim() && !p.count.trim()) continue;
    const kg = parseNum(p.kg), count = parseNum(p.count);
    if (kg === null || kg <= 0 || kg > 50) errors.push(`${name}: skriv hva skiven veier, mellom 0,1 og 50 kg.`);
    else if (count === null || !Number.isInteger(count) || count < 1 || count > 40) errors.push(`${name}: skriv hvor mange skiver du har på ${num(kg)} kg, fra 1 til 40.`);
    else out.set(kg, (out.get(kg) ?? 0) + count);
  }
  return [...out].map(([kg, count]) => ({ kg, count })).sort((a, b) => b.kg - a.kg);
}
const same = (a: Plate[], b: Plate[] | undefined) => JSON.stringify(a) === JSON.stringify([...(b ?? [])].sort((x, y) => y.kg - x.kg));

/** Leser skjemaet. Et tomt felt for stangen eller håndtaket betyr at vektene er faste, og da velges de fritt. */
export function readKit(f: KitForm, old: Kit): Kit & { errors: string[] } {
  const errors: string[] = [];
  let { barbell, dumbbells } = old;
  if (f.has.stang) {
    const bar = parseNum(f.bar), collars = f.collars.trim() ? parseNum(f.collars) : 0, list = plates(f.barPlates, 'Stang', errors);
    if (!f.bar.trim()) { barbell = null; if (list.length) errors.push('Stang: skriv hva stangen veier.'); }
    else if (bar === null || bar < 1 || bar > 50) errors.push('Stang: skriv vekten som et tall mellom 1 og 50.');
    else if (collars === null || collars > 10) errors.push('Stang: skriv vekten på låsene som et tall, høyst 10.');
    else barbell = { bar, collars, plates: list };
  }
  if (f.has.manualer) {
    const handle = parseNum(f.handle), list = plates(f.plates, 'Manualer', errors);
    if (!f.handle.trim()) { dumbbells = null; if (list.length) errors.push('Manualer: skriv hva håndtaket veier.'); }
    else if (handle === null || handle <= 0 || handle > 20) errors.push('Manualer: skriv vekten på håndtaket som et tall, høyst 20.');
    else {
      const d = old.dumbbells, kept = !!d && d.handle === handle && same(list, d.plates);
      dumbbells = { ...(f.count === 1 ? { count: 1 as const } : {}), handle, plates: list, singleConfirmed: f.single,
        // Til jeg har sjekket at alle skivene får plass, stopper én manual der to manualer stopper.
        singleUnconfirmedMax: kept ? d.singleUnconfirmedMax : buildLoads(handle, list, 2).at(-1)!.kg };
    }
  }
  return { barbell, dumbbells, errors: [...new Set(errors)] };
}
