import { useState } from 'preact/hooks';
import { useLive } from '../../components/hooks';
import { Icon } from '../../components/Icon';
import { Switch } from '../../components/Switch';
import { db } from '../../db/db';
import { saveKit } from '../../db/setup';
import { num } from '../../logic/format';
import { formOf, type KitForm, type PlateText, readKit } from '../../logic/kit';
import { loadsFor } from '../../logic/weights';
import type { Equipment, HomeGear } from '../../types';

export const GEAR: { id: HomeGear; name: string; sub?: string }[] = [
  { id: 'stang', name: 'Vektstang' }, { id: 'manualer', name: 'Manualer' }, { id: 'strikk', name: 'Treningsstrikk' },
  { id: 'pullupstang', name: 'Pull-up-stang', sub: 'Må sitte fast og tåle kroppsvekten din' }, { id: 'tredemølle', name: 'Tredemølle' }, { id: 'sykkel', name: 'Spinningsykkel' },
];

function Field({ label, value, onChange, whole }: { label: string; value: string; onChange: (v: string) => void; whole?: boolean }) {
  return <label class="note">{label}<input class="field" inputMode={whole ? 'numeric' : 'decimal'} autocomplete="off" value={value} onInput={(e) => onChange(e.currentTarget.value)} /></label>;
}
function PlateFields({ name, list, onChange }: { name: string; list: PlateText[]; onChange: (l: PlateText[]) => void }) {
  const set = (n: number, p: Partial<PlateText>) => onChange(list.map((x, i) => (i === n ? { ...x, ...p } : x)));
  return (
    <div class="stack" role="group" aria-label={name}>
      {list.map((p, n) => (
        <div key={n} class="plate-row"><Field label="Kg per skive" value={p.kg} onChange={(kg) => set(n, { kg })} /><Field whole label="Antall i alt" value={p.count} onChange={(count) => set(n, { count })} />
          <button class="icon" aria-label={`Fjern skive ${n + 1}`} onClick={() => onChange(list.filter((_, i) => i !== n))}><Icon name="lukk" small /></button></div>
      ))}
      <button class="wide" onClick={() => onChange([...list, { kg: '', count: '' }])}>Legg til skive</button>
    </div>
  );
}

/** Utstyret hjemme. Ingenting lagres før «Lagre», og gamle økter beholder vektene sine. */
export function Utstyr() {
  const v = useLive(async () => ({ loc: (await db.locations.get('hjemme'))!, band: !!(await db.locations.get('uten'))?.band }), []);
  const [draft, setDraft] = useState<KitForm | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  if (!v) return <main />;
  const f = draft ?? formOf(v.loc, v.band), set = (p: Partial<KitForm>) => { setDraft({ ...f, ...p }); setErrors([]); };
  const kit = readKit(f, v.loc);
  const range = (q: Equipment, name: string) => {
    const l = kit.errors.length ? null : loadsFor(kit, q);
    return l && <li key={q} class="row between"><span>{name}</span><span class="soft nowrap">{num(l[0]!.kg)}–{num(l.at(-1)!.kg)} kg</span></li>;
  };
  const save = async () => { if (kit.errors.length) setErrors(kit.errors); else { await saveKit(f, kit); history.back(); } };
  const on = GEAR.filter((g) => g.id !== 'stang' && g.id !== 'manualer');
  return (
    <>
      <main>
        <button class="plain back" onClick={() => history.back()}><Icon name="venstre" />Tilbake</button>
        <div><h1>Utstyr hjemme</h1><p class="soft body">Da foreslår appen bare vekter du kan bygge.</p></div>
        <section class="group">
          <Switch checked={f.has.stang} onChange={(x) => set({ has: { ...f.has, stang: x } })}>Vektstang</Switch>
          {f.has.stang && <>
            <div class="fields"><Field label="Stangen veier (kg)" value={f.bar} onChange={(bar) => set({ bar })} /><Field label="Låsene i alt (kg)" value={f.collars} onChange={(collars) => set({ collars })} /></div>
            <h3>Skiver til stangen</h3>
            <PlateFields name="Skiver til stangen" list={f.barPlates} onChange={(barPlates) => set({ barPlates })} />
          </>}
        </section>
        <section class="group">
          <Switch checked={f.has.manualer} onChange={(x) => set({ has: { ...f.has, manualer: x } })}>Manualer</Switch>
          {f.has.manualer && <>
            <div class="segments" role="group" aria-label="Antall manualer">{([1, 2] as const).map((n) => <button key={n} aria-pressed={f.count === n} onClick={() => set({ count: n })}>{n === 1 ? 'Én manual' : 'To manualer'}</button>)}</div>
            <Field label="Ett håndtak veier, med låser (kg)" value={f.handle} onChange={(handle) => set({ handle })} />
            <p class="small muted">Har du manualer med fast vekt, lar du feltet stå tomt. Da velger du vekten selv.</p>
            <h3>Skiver til manualene</h3>
            <PlateFields name="Skiver til manualene" list={f.plates} onChange={(plates) => set({ plates })} />
            {f.plates.length > 0 && <Switch checked={f.single} onChange={(single) => set({ single })}>Alle skivene får plass på én manual<span class="sub">Slå på når du har sjekket det</span></Switch>}
          </>}
        </section>
        <section class="group">
          <h2>Annet</h2>
          <ul class="list end">{on.map((g) => <li key={g.id} class="flat"><Switch checked={f.has[g.id]} onChange={(x) => set({ has: { ...f.has, [g.id]: x } })}>{g.name}{g.sub && <span class="sub">{g.sub}</span>}</Switch></li>)}</ul>
        </section>
        <section class="group">
          <h2>Vektene du kan bygge</h2>
          {!kit.errors.length && (kit.barbell && f.has.stang || kit.dumbbells && f.has.manualer) ? <ul class="list end">
            {f.has.stang && range('stang', 'Stang')}
            {f.has.manualer && range('to manualer', 'To manualer, hver')}
            {f.has.manualer && range('en manual', 'Én manual')}
          </ul> : <p class="soft small">{kit.errors[0] ?? 'Skriv inn stang eller manualer, så vises letteste og tyngste vekt her.'}</p>}
          <p class="small muted">Gamle økter beholder vektene sine. Neste forslag rundes ned til en vekt du kan bygge. Programmet endres ikke. Passer det ikke lenger til utstyret, kan du kjøre oppsettet under Mer.</p>
        </section>
      </main>
      <div class="foot">
        {errors.length > 0 && <p class="warn small" role="alert">{errors.join(' ')}</p>}
        <button class="primary" onClick={save}>Lagre</button>
      </div>
    </>
  );
}
