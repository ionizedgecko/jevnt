import { useState } from 'preact/hooks';
import { useLive } from '../../components/hooks';
import { Icon } from '../../components/Icon';
import { Switch } from '../../components/Switch';
import { db } from '../../db/db';
import { gearView, saveKit } from '../../db/setup';
import { gearChanges, missingGear } from '../../logic/gear';
import { num } from '../../logic/format';
import { formOf, GEAR_GROUPS, type KitForm, type PlateText, readKit } from '../../logic/kit';
import { BANDS, loadsFor } from '../../logic/weights';
import type { Equipment, HomeGear, Location } from '../../types';
import { Bytte } from './Bytte';

const KINDS = { skiver: 'Løse skiver', fast: 'Fast vekt', justerbar: 'Justerbare' } as const;
const SKIP = 'Du kan hoppe over dette. Da velger du vekten selv.';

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
export function Utstyr({ swap }: { /** Åpnes rett på byttene, med denne øvelsen synlig. */ swap?: string }) {
  const v = useLive(async () => ({ loc: (await db.locations.get('hjemme'))!, band: !!(await db.locations.get('uten'))?.band, view: await gearView() }), []);
  const [draft, setDraft] = useState<KitForm | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [changed, setChanged] = useState<Location | null>(null);
  if (!v) return <main />;
  if (changed || swap) return <Bytte before={changed ?? v.loc} show={swap} />;
  const f = draft ?? formOf(v.loc, v.band), set = (p: Partial<KitForm>) => { setDraft({ ...f, ...p }); setErrors([]); };
  const kit = readKit(f, v.loc);
  const range = (q: Equipment, name: string) => {
    const l = kit.errors.length ? null : loadsFor(kit, q);
    return l && <li key={q} class="row between"><span>{name}</span><span class="soft nowrap">{l.length > 1 && `${num(l[0]!.kg)}–`}{num(l.at(-1)!.kg)} kg</span></li>;
  };
  const missing = missingGear(v.view.rows, v.loc);
  const lines = [f.has.stang && range('stang', 'Stang'), f.has.manualer && range('to manualer', 'To manualer, hver'), f.has.manualer && range('en manual', 'Én manual'), f.has.kettlebell && range('kettlebell', 'Kettlebell')];
  const save = async () => { if (kit.errors.length) setErrors(kit.errors); else {
      // Det som ikke var besvart, regnes slik det sto på skjermen.
      const before = { ...v.loc, has: formOf(v.loc, v.band).has };
      await saveKit(f, kit);
      const view = await gearView();
      if (gearChanges(view.rows, before, view.loc, view.answers).length) { setChanged(before); window.scrollTo(0, 0); } else history.back();
    } };
  const flip = (id: HomeGear, x: boolean) => set({ has: { ...f.has, [id]: x } });
  const pair = (two: boolean, onPick: (two: boolean) => void, label: string) => <div class="segments" role="group" aria-label={label}>{([false, true] as const).map((t) => <button key={String(t)} aria-pressed={two === t} onClick={() => onPick(t)}>{two === t && <Icon name="hake" small />}{t ? 'To' : 'Én'}</button>)}</div>;
  const details: Partial<Record<HomeGear, () => preact.ComponentChildren>> = {
    stang: () => <>
      <p class="small muted">{SKIP}</p>
      <div class="fields"><Field label="Stangen veier (kg)" value={f.bar} onChange={(bar) => set({ bar })} /><Field label="Låsene i alt (kg)" value={f.collars} onChange={(collars) => set({ collars })} /></div>
      <h3>Skiver til stangen</h3>
      <PlateFields name="Skiver til stangen" list={f.barPlates} onChange={(barPlates) => set({ barPlates })} />
    </>,
    manualer: () => <>
      <div class="segments wrap" role="group" aria-label="Type manualer">{(Object.keys(KINDS) as (keyof typeof KINDS)[]).map((k) => <button key={k} aria-pressed={f.kind === k} onClick={() => set({ kind: k })}>{f.kind === k && <Icon name="hake" small />}{KINDS[k]}</button>)}</div>
      <p class="small muted">{SKIP}</p>
      {f.kind !== 'fast' && <div class="segments" role="group" aria-label="Antall manualer">{([1, 2] as const).map((n) => <button key={n} aria-pressed={f.count === n} onClick={() => set({ count: n })}>{f.count === n && <Icon name="hake" small />}{n === 1 ? 'Én manual' : 'To manualer'}</button>)}</div>}
      {f.kind === 'skiver' && <>
        <Field label="Ett håndtak veier, med låser (kg)" value={f.handle} onChange={(handle) => set({ handle })} />
        <h3>Skiver til manualene</h3>
        <PlateFields name="Skiver til manualene" list={f.plates} onChange={(plates) => set({ plates })} />
        {f.plates.length > 0 && <Switch checked={f.single} onChange={(single) => set({ single })}>Alle skivene får plass på én manual<span class="sub">Slå på når du har sjekket det</span></Switch>}
      </>}
      {f.kind === 'fast' && <>
        {f.fixed.map((x, n) => { const edit = (p: Partial<typeof x>) => set({ fixed: f.fixed.map((y, i) => (i === n ? { ...y, ...p } : y)) }); return (
          <div key={n} class="plate-row"><Field label="Vekt (kg)" value={x.kg} onChange={(kg) => edit({ kg })} /><div class="note">Antall{pair(x.two, (two) => edit({ two }), `Antall av manual ${n + 1}`)}</div>
            <button class="icon" aria-label={`Fjern manual ${n + 1}`} onClick={() => set({ fixed: f.fixed.filter((_, i) => i !== n) })}><Icon name="lukk" small /></button></div>
        ); })}
        <button class="wide" onClick={() => set({ fixed: [...f.fixed, { kg: '', two: true }] })}>Legg til vekt</button>
      </>}
      {f.kind === 'justerbar' && <>
        <div class="fields"><Field label="Laveste vekt (kg)" value={f.min} onChange={(min) => set({ min })} /><Field label="Høyeste vekt (kg)" value={f.max} onChange={(max) => set({ max })} /></div>
        <Field label="Øker per trinn (kg)" value={f.step} onChange={(step) => set({ step })} />
      </>}
    </>,
    kettlebell: () => <>
      <p class="small muted">{SKIP}</p>
      {f.bells.map((b, n) => <div key={n} class="plate-row"><Field label="Vekt (kg)" value={b} onChange={(kg) => set({ bells: f.bells.map((y, i) => (i === n ? kg : y)) })} /><span />
        <button class="icon" aria-label={`Fjern kettlebell ${n + 1}`} onClick={() => set({ bells: f.bells.filter((_, i) => i !== n) })}><Icon name="lukk" small /></button></div>)}
      <button class="wide" onClick={() => set({ bells: [...f.bells, ''] })}>Legg til kettlebell</button>
    </>,
    strikk: () => <><p class="small muted">Velg alle du har</p><div class="chips" role="group" aria-label="Strikkene du har">{BANDS.map((b) => <button key={b} aria-pressed={f.bands.includes(b)} onClick={() => set({ bands: f.bands.includes(b) ? f.bands.filter((x) => x !== b) : [...f.bands, b] })}>{f.bands.includes(b) && <Icon name="hake" small />}{b[0]!.toUpperCase() + b.slice(1)}</button>)}</div></>,
  };
  return (
    <>
      <main>
        <button class="plain back" onClick={() => history.back()}><Icon name="venstre" />Tilbake</button>
        <div><h1>Utstyr hjemme</h1><p class="soft body">Huk av det du har. Da foreslår appen bare vekter som finnes hjemme hos deg.</p></div>
        {missing.length > 0 && !draft && <button class="item notice" onClick={() => setChanged(v.loc)}><span>{missing.length === 1 ? 'Én øvelse' : `${missing.length} øvelser`} i programmet mangler utstyr<span class="sub">Se forslag</span></span><Icon name="hoyre" small /></button>}
        {GEAR_GROUPS.map((g) => (
          <section key={g.name} class="group">
            <h2>{g.name}</h2>
            <ul class="list end">{g.items.map((i) => { const more = f.has[i.id] && details[i.id]; return (
              <li key={i.id} class="flat"><Switch checked={f.has[i.id]} onChange={(x) => flip(i.id, x)}>{i.name}{i.sub && <span class="sub">{i.sub}</span>}</Switch>{more && <div class="stack gear-more">{more()}</div>}</li>
            ); })}</ul>
          </section>
        ))}
        <section class="group">
          <h2>Vektene du kan bruke</h2>
          {kit.errors.length ? <p class="soft small">{kit.errors[0]}</p> : lines.some(Boolean) ? <ul class="list end">{lines}</ul> : <p class="soft small">Legger du inn vekter, vises letteste og tyngste her.</p>}
          <p class="small muted">Gamle økter beholder vektene sine. Neste forslag rundes ned til en vekt du har. Når du lagrer, ser du om noen øvelser kan byttes. Ingenting byttes før du velger det.</p>
        </section>
      </main>
      <div class="foot">
        {errors.length > 0 && <p class="warn small" role="alert">{errors.join(' ')}</p>}
        <button class="primary" onClick={save}>Lagre</button>
      </div>
    </>
  );
}
