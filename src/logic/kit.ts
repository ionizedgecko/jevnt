import type { Band, Barbell, Dumbbells, HandWeights, HomeGear, Plate } from '../types';
import { num, parseNum } from './format';
import { BANDS, buildLoads, loadsFor } from './weights';

/** Utstyret jeg kan huke av, gruppert slik det vises. */
export const GEAR_GROUPS: { name: string; items: { id: HomeGear; name: string; sub?: string }[] }[] = [
  { name: 'Vekter', items: [{ id: 'stang', name: 'Vektstang' }, { id: 'manualer', name: 'Manualer' }, { id: 'kettlebell', name: 'Kettlebell' }] },
  { name: 'Stativ og støtte', items: [{ id: 'benk', name: 'Flat benk' }, { id: 'justerbar', name: 'Justerbar benk', sub: 'Kan stå både flatt og skrått' }, { id: 'trinnkasse', name: 'Trinnkasse' }, { id: 'pullupstang', name: 'Pull-up-stang', sub: 'Må sitte fast og tåle kroppsvekten din' }] },
  { name: 'Strikk og kabel', items: [{ id: 'strikk', name: 'Treningsstrikk' }, { id: 'kabel', name: 'Hjemmeapparat med kabel' }] },
  { name: 'Kondisjon', items: [{ id: 'tredemølle', name: 'Tredemølle' }, { id: 'sykkel', name: 'Spinningsykkel' }, { id: 'romaskin', name: 'Romaskin' }, { id: 'ellipsemaskin', name: 'Ellipsemaskin' }] },
];
export const HOME_GEAR: HomeGear[] = GEAR_GROUPS.flatMap((g) => g.items.map((i) => i.id));
/** Slik starter en ny installasjon. */
export const NOTHING = Object.fromEntries(HOME_GEAR.map((g) => [g, false])) as Record<HomeGear, boolean>;
/** Utstyret appen kjente til før listen ble utvidet. Bare dette regnes som at det finnes når det ikke er besvart. */
const FIRST: HomeGear[] = ['stang', 'manualer', 'pullupstang', 'tredemølle', 'sykkel'];

/** Skjemaet under «Utstyr hjemme», slik det er skrevet inn. */
export interface PlateText { kg: string; count: string }
export interface KitForm {
  has: Record<HomeGear, boolean>;
  bar: string; collars: string; barPlates: PlateText[];
  count: 1 | 2; handle: string; plates: PlateText[]; single: boolean;
  /** Hva slags manualer jeg har. */
  kind: 'skiver' | 'fast' | 'justerbar';
  fixed: { kg: string; two: boolean }[]; min: string; max: string; step: string;
  bells: string[]; bands: Band[];
}
export interface Kit { barbell: Barbell | null; dumbbells: Dumbbells | null; hand?: HandWeights; kettlebells?: number[]; bands?: Band[] }

const text = (list: Plate[] | undefined): PlateText[] => (list ?? []).map((p) => ({ kg: num(p.kg), count: String(p.count) }));

/** Det som ligger der fra før. Utstyr jeg ikke har svart på, vises slik appen regner med det i dag. */
export function formOf(loc: Kit & { has?: Partial<Record<HomeGear, boolean>> }, band: boolean): KitForm {
  const on = (g: HomeGear) => loc.has?.[g] ?? (g === 'strikk' ? band : FIRST.includes(g)), h = loc.hand, a = h?.kind === 'justerbar' ? h : undefined;
  return {
    has: Object.fromEntries(HOME_GEAR.map((g) => [g, on(g)])) as Record<HomeGear, boolean>,
    kind: h?.kind ?? 'skiver', fixed: h?.kind === 'fast' ? h.list.map((x) => ({ kg: num(x.kg), two: x.two })) : [],
    min: a ? num(a.min) : '', max: a ? num(a.max) : '', step: a ? num(a.step) : '', bells: (loc.kettlebells ?? []).map(num), bands: loc.bands ?? [],
    bar: loc.barbell ? num(loc.barbell.bar) : '', collars: loc.barbell ? num(loc.barbell.collars) : '', barPlates: text(loc.barbell?.plates),
    count: a && !a.two ? 1 : loc.dumbbells?.count ?? 2, handle: loc.dumbbells ? num(loc.dumbbells.handle) : '', plates: text(loc.dumbbells?.plates), single: loc.dumbbells?.singleConfirmed ?? false,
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
  let { barbell, dumbbells, hand, kettlebells, bands } = old;
  if (f.has.stang) {
    const bar = parseNum(f.bar), collars = f.collars.trim() ? parseNum(f.collars) : 0, list = plates(f.barPlates, 'Stang', errors);
    if (!f.bar.trim()) { barbell = null; if (list.length) errors.push('Stang: skriv hva stangen veier.'); }
    else if (bar === null || bar < 1 || bar > 50) errors.push('Stang: skriv vekten som et tall mellom 1 og 50.');
    else if (collars === null || collars > 10) errors.push('Stang: skriv vekten på låsene som et tall, høyst 10.');
    else barbell = { bar, collars, plates: list };
  }
  if (f.has.kettlebell) {
    const list = f.bells.filter((b) => b.trim()).map(parseNum);
    if (list.some((n) => n === null || n <= 0 || n > 100)) errors.push('Kettlebell: skriv vekten som et tall mellom 0,1 og 100.');
    else kettlebells = list.length ? [...new Set(list as number[])].sort((a, b) => a - b) : undefined;
  }
  if (f.has.strikk) bands = f.bands.length ? BANDS.filter((b) => f.bands.includes(b)) : undefined;
  if (f.has.manualer && f.kind === 'fast') {
    const list = f.fixed.filter((x) => x.kg.trim()).map((x) => ({ kg: parseNum(x.kg), two: x.two })), byKg = new Map<number, boolean>();
    if (list.some((x) => x.kg === null || x.kg <= 0 || x.kg > 100)) errors.push('Manualer: skriv vekten som et tall mellom 0,1 og 100.');
    else {
      for (const x of list) byKg.set(x.kg!, x.two || byKg.has(x.kg!));
      hand = { kind: 'fast', list: [...byKg].map(([kg, two]) => ({ kg, two })).sort((a, b) => a.kg - b.kg) }; dumbbells = null;
    }
  } else if (f.has.manualer && f.kind === 'justerbar') {
    const [min, max, step] = [f.min, f.max, f.step].map(parseNum) as [number | null, number | null, number | null];
    if (![f.min, f.max, f.step].some((x) => x.trim())) { hand = undefined; dumbbells = null; }
    else if (min === null || max === null || min <= 0 || max > 100 || max < min) errors.push('Manualer: skriv laveste og høyeste vekt, høyst 100 kg.');
    else if (step === null || step < 0.25 || step > 20) errors.push('Manualer: skriv hvor mye vekten øker per trinn, mellom 0,25 og 20 kg.');
    else { hand = { kind: 'justerbar', min, max, step, two: f.count === 2 }; dumbbells = null; }
  } else if (f.has.manualer) {
    hand = undefined;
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
  // Det som ikke er fylt ut, skrives ikke. Da er utstyr fra før helt likt.
  return { barbell, dumbbells, ...(hand ? { hand } : {}), ...(kettlebells ? { kettlebells } : {}), ...(bands ? { bands } : {}), errors: [...new Set(errors)] };
}

/** Vektene hjemme som en kort tekst. Tom når ingenting er lagt inn. */
export function kitText(loc: Kit & { has?: Partial<Record<HomeGear, boolean>> }): string {
  const top = (q: 'stang' | 'to manualer' | 'en manual' | 'kettlebell') => loadsFor(loc, q)?.at(-1)?.kg, out: string[] = [], dumb = loc.has?.manualer !== false;
  const bar = loc.barbell && loc.has?.stang !== false ? top('stang') : undefined, two = dumb ? top('to manualer') : undefined, one = dumb ? top('en manual') : undefined, bell = loc.has?.kettlebell ? top('kettlebell') : undefined;
  if (bar !== undefined) out.push(`Stang opp til ${num(bar)} kg.`);
  if (two !== undefined) out.push(`To manualer opp til ${num(two)} kg hver.`);
  if (one !== undefined) out.push(`Én manual opp til ${num(one)} kg.`);
  if (bell !== undefined) out.push(`Kettlebell opp til ${num(bell)} kg.`);
  if (loc.has?.strikk && loc.bands?.length) out.push(`Strikk: ${loc.bands.join(', ')}.`);
  return out.join(' ');
}
