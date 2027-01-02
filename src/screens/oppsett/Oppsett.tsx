import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { AccessFields } from '../../components/AccessSheet';
import { READ_HINT, ReadRow } from '../../components/ExerciseArt';
import { go, useLive } from '../../components/hooks';
import { Icon } from '../../components/Icon';
import { Sheet } from '../../components/Sheet';
import { lower } from '../../components/text';
import { ABOUT } from '../../data/about';
import { EXERCISES } from '../../data/exercises';
import { JOINTS } from '../../data/joints';
import { MOST_PATHS, pathOf, PATHS } from '../../data/paths';
import { cap } from '../../components/cardio';
import { closeSetup, firstAnswers, setupView } from '../../db/setup';
import { type AccessForm, emptyAccess, formError, knownGyms } from '../../db/access';
import { accessList, accessStatus } from '../../logic/access';
import { byPlace } from '../../logic/place';
import { cleanAnswers, withGear, propose, type Step, stepsFor } from '../../logic/setup';
import type { Answers, HomeGear } from '../../types';
import { GEAR_GROUPS, HOME_GEAR } from '../../logic/kit';
import { minutesOf } from '../../logic/setup';
import { pickSize, SIZES } from '../../logic/size';
import { Forslag } from './Forslag';

/** Går tilbake til starten av oppsettet i nettleserens historikk, så tilbakeknappen ikke åpner gamle steg igjen. */
export function leave(depth: number, to: string): void {
  if (depth <= 0) return go(to, true);
  addEventListener('popstate', () => go(to, true), { once: true });
  history.go(-depth);
}

type Option<T> = { id: T; name: string; sub?: string };
function Choice<T extends string | number>({ label, options, value, onChange }: { label: string; options: Option<T>[]; value: T[]; onChange: (id: T) => void }) {
  return (
    <ul class="list end choices" role="group" aria-label={label}>
      {options.map((o) => <li key={o.id}><button class="item" aria-pressed={value.includes(o.id)} onClick={() => onChange(o.id)}><span>{o.name}{o.sub && <small>{o.sub}</small>}</span>{value.includes(o.id) && <Icon name="hake" />}</button></li>)}
    </ul>
  );
}
const toggle = <T,>(list: T[] | undefined, x: T): T[] => (list?.includes(x) ? list.filter((y) => y !== x) : [...(list ?? []), x]);

function AvoidSheet({ value, onChange, onClose }: { value: string[]; onChange: (l: string[]) => void; onClose: () => void }) {
  const [query, setQuery] = useState(''), q = query.trim().toLowerCase();
  const list = EXERCISES.filter((e) => !q || `${e.name} ${e.en ?? ''} ${e.primary}`.toLowerCase().includes(q)).sort((a, b) => a.name.localeCompare(b.name, 'nb'));
  return (
    <Sheet title="Øvelser du ikke vil ha" onClose={onClose}>
      <input type="search" placeholder="Søk etter øvelse eller muskel" aria-label="Søk" value={query} onInput={(e) => setQuery(e.currentTarget.value)} />
      <p class="small muted">{READ_HINT}</p>
      <ul class="list end">{list.map((e) => { const on = value.includes(e.id); return (
        <li key={e.id}><ReadRow exercise={e} sub={<small>{e.primary}</small>}><button class="pick" aria-pressed={on} aria-label={`Velg bort ${e.name}`} onClick={() => onChange(toggle(value, e.id))}>{on ? 'Valgt bort' : 'Velg bort'}</button></ReadRow></li>
      ); })}</ul>
      {list.length === 0 && <p class="muted">Ingen treff.</p>}
      <div class="stick"><button class="primary" onClick={onClose}>Ferdig{value.length ? ` (${value.length})` : ''}</button></div>
    </Sheet>
  );
}

const PLACE_SUB: Record<string, string> = { senter: 'Maskiner, kabler og vekter', hjemme: 'Det utstyret du har', uten: 'Gulv, vegg og en stødig stol' };

/** Oppsettet. Svarene ligger bare i minnet til jeg trykker «Bruk programmet». */
export function Oppsett({ step }: { step?: string }) {
  const v = useLive(setupView, []);
  const [a, setA] = useState<Answers | null>(null);
  const [avoiding, setAvoiding] = useState(false);
  const [access, setAccess] = useState<AccessForm>(emptyAccess);
  const [wrong, setWrong] = useState<string | null>(null);
  const known = useLive(() => knownGyms(), []);
  const clean = a && v && withGear(cleanAnswers(a), v.known.locations), key = JSON.stringify(clean);
  const plan = useMemo(() => (v && clean ? propose(clean, v.bases, v.known) : null), [v?.known.main, v?.bases, key]);
  // Et steg uten svar i minnet betyr at appen er åpnet på nytt midt i. Da starter oppsettet forfra, og ingenting er endret.
  useEffect(() => { if (step && !a) go('oppsett', true); }, [step, !a]);
  if (!v) return <main />;

  if (!step || !a) {
    const begin = (mode: Answers['mode']) => { setA(firstAnswers(v, mode)); go('oppsett/sted'); };
    const close = async () => { await closeSetup(); go(v.old ? 'mer' : 'idag', true); };
    return (
      <>
        <main>
          <div><h1>{v.old ? 'Oppsett' : 'Velkommen til Jevnt'}</h1><p class="soft body">Svar på noen spørsmål, så lager appen et forslag til program. Alt kan hoppes over.</p></div>
          <p class="notice small">{ABOUT}</p>
          <ul class="list end">
            <li><button class="item" onClick={() => begin('standard')}><span>Standard<small>Få spørsmål: sted, dager, start, størrelse, hensyn og utstyr hjemme</small></span><Icon name="hoyre" small /></button></li>
            <li><button class="item" onClick={() => begin('tilpasset')}><span>Tilpasset<small>Også mål, fokus, erfaring, tøying og kondisjon</small></span><Icon name="hoyre" small /></button></li>
          </ul>
          <p class="small muted">{v.old ? 'Ingenting endres før du trykker «Bruk programmet». Økter, vekter og rekorder beholdes uansett.' : 'Du kan kjøre oppsettet senere, under Mer.'}</p>
          {!v.old && <button class="item notice" onClick={() => go('mer')}><span>Jeg har en sikkerhetskopi<span class="sub">Hent den inn under Mer</span></span><Icon name="hoyre" small /></button>}
        </main>
        <div class="foot last"><button class="wide" onClick={close}>{v.old ? 'Avbryt' : 'Ikke nå'}</button></div>
      </>
    );
  }

  const list = v.access, filled = !!(access.from || access.to);
  const steps = stepsFor(a, !accessList(list).some((x) => accessStatus(x, Date.now()) !== 'utløpt')), set = (p: Partial<Answers>) => setA({ ...a, ...p });
  const cancel = (depth: number) => { leave(depth, v.old ? 'mer' : 'oppsett'); if (!v.old) setA(null); };
  if (step === 'forslag') return plan && <Forslag key={key} view={v} answers={clean!} plan={plan} depth={steps.length + 1} access={filled && steps.includes('tilgang') ? access : undefined} onCancel={() => cancel(steps.length + 1)} />;

  const at = Math.max(0, steps.indexOf(step as Step)), now = steps[at]!, next = () => go(`oppsett/${steps[at + 1] ?? 'forslag'}`);
  const page = (title: string, sub: string | null, body: ComponentChildren, skip: Partial<Answers>) => (
    <>
      <main key={now}>
        <div class="row between"><button class="plain back" onClick={() => history.back()}><Icon name="venstre" />Tilbake</button><button class="icon" aria-label="Avbryt oppsettet" onClick={() => cancel(at + 1)}><Icon name="lukk" /></button></div>
        <div class="stack"><div class="steps" aria-hidden="true">{steps.map((s, n) => <i key={s} class={n < at ? 'done' : n === at ? 'now' : ''} />)}</div><span class="small muted">Spørsmål {at + 1} av {steps.length}</span></div>
        <div><h1>{title}</h1>{sub && <p class="soft body">{sub}</p>}</div>
        {body}
      </main>
      <div class="foot last">
        <button class="primary" onClick={() => { const e = now === 'tilgang' && filled ? formError(list, access, known ?? []) : null; setWrong(e); if (!e) next(); }}>{at + 1 < steps.length ? 'Neste' : 'Se forslaget'}</button>
        <button class="plain wide" onClick={() => { if (now === 'tilgang') { setAccess(emptyAccess); setWrong(null); } set(skip); next(); }}>Hopp over</button>
      </div>
      {avoiding && <AvoidSheet value={a.avoid ?? []} onChange={(avoid) => set({ avoid })} onClose={() => setAvoiding(false)} />}
    </>
  );
  /** Ett svar. Et nytt trykk tar det bort. */
  const one = <K extends keyof Answers>(k: K, label: string, options: Option<NonNullable<Answers[K]> & (string | number)>[]) => <Choice label={label} options={options} value={a[k] === undefined ? [] : [a[k] as never]} onChange={(id) => set({ [k]: a[k] === id ? undefined : id })} />;

  switch (now) {
    case 'sted': {
      const places = [...v.known.locations].sort(byPlace), name = (id: string) => ({ senter: 'Treningssenter', hjemme: 'Hjemme', uten: 'Uten utstyr' })[id] ?? id;
      return page('Hvor trener du?', 'Du kan velge flere steder.', <>
        <Choice label="Steder" options={places.map((l) => ({ id: l.id, name: name(l.id), sub: PLACE_SUB[l.id] }))} value={a.places ?? []} onChange={(id) => { const list = toggle(a.places, id); set({ places: list, main: a.main && list.includes(a.main) ? a.main : list[0] }); }} />
        {(a.places?.length ?? 0) > 1 && <><h2>Hvor trener du mest?</h2><div class="segments wrap" role="group" aria-label="Hovedsted">{a.places!.map((id) => <button key={id} aria-pressed={a.main === id} onClick={() => set({ main: id })}>{name(id)}</button>)}</div></>}
      </>, { places: undefined, main: undefined });
    }
    case 'tilgang': return page('Når har du tilgang til treningssenteret?', 'Da sier appen fra før tilgangen slutter. Du kan hoppe over og legge det inn senere, under Mer.', <>
      <AccessFields value={access} onChange={(f) => { setAccess(f); setWrong(null); }} known={known ?? []} />
      {wrong && <p class="warn" role="alert">{wrong}</p>}
    </>, {});
    case 'dager': return page('Hvor mange dager i uka?', 'Bare styrke. Kondisjon kommer utenom.', one('days', 'Dager', [
      { id: 1, name: '1 dag', sub: 'Økt A den ene uka, økt B den neste' }, { id: 2, name: '2 dager', sub: 'Økt A og økt B hver uke' }, { id: 3, name: '3 dager', sub: 'Økt A og B på skift' }, { id: 4, name: '4 dager', sub: '2 sett per øvelse, så uka ikke blir for tung' },
    ]), { days: undefined });
    case 'start': return page('Hvordan vil du starte?', null, <>
      <Choice label="Start" options={[...(v.used ? [{ id: 'fortsett', name: 'Fortsett der jeg er', sub: v.easy ? 'Resten av de rolige øktene, og samme plass i perioden' : 'Ingen ny rolig start, og samme plass i perioden' }] : []), { id: 'rolig', name: 'Rolig start', sub: '4 økter med 2 lette sett per øvelse' }, { id: 'vanlig', name: 'Vanlig start', sub: 'Alle settene fra første økt' }]} value={[a.start ?? (v.used ? 'fortsett' : 'rolig')]} onChange={(id) => set({ start: id as Answers['start'] })} />
      <p class="small muted">{v.used ? 'Velg rolig start hvis du vil ha fire rolige økter på nytt. Har du trent jevnt den siste måneden, kan du velge vanlig start. Perioden og historikken beholdes uansett.' : 'Rolig start er valgt for alle, også når du har trent før. Den gir kroppen tid til å bli vant til øvelsene. Har du trent jevnt den siste måneden, kan du velge vanlig start.'}</p>
    </>, { start: undefined });
    case 'storrelse': {
      // Tallene gjelder økt A på stedet jeg trener mest.
      const p = plan?.places[0], w = p?.workouts[0], base = p && v.bases.find((b) => b.id === p.id);
      const about = (size: (typeof SIZES)[number]['id']) => {
        if (!w || !base) return undefined;
        const n = pickSize(w.rows, size).filter((r) => !r.afterEasy).length, [easy, then] = (['rolig', 'styrke'] as const).map((phase) => minutesOf(w, base, phase, v.known.switchSec, size));
        const calm = plan.start === 'rolig' || (plan.start === 'fortsett' && v.easy);
        return `${n} øvelser${size === 'liten' ? ': bein, press og trekk' : ''}. Ca. ${calm ? `${easy} min de første øktene, senere ca. ${then}` : `${then} min`}.`;
      };
      return page('Hvor store økter vil du ha?', 'Alle størrelsene er hele økter. Du kan endre det når som helst.', <Choice label="Størrelse" options={SIZES.map((s) => ({ ...s, sub: about(s.id) }))} value={[a.size ?? v.known.size ?? 'full']} onChange={(size) => set({ size })} />, { size: undefined });
    }
    case 'ledd': return page('Noe å ta hensyn til?', 'Appen velger like gode øvelser som belaster mindre der det går.', <>
      <h2>Ledd</h2>
      <div class="chips" role="group" aria-label="Ledd">{JOINTS.map((j) => <button key={j} aria-pressed={!!a.joints?.includes(j)} onClick={() => set({ joints: toggle(a.joints, j) })}>{j[0]!.toUpperCase() + j.slice(1)}</button>)}</div>
      <h2>Øvelser du ikke vil ha</h2>
      {!!a.avoid?.length && <p class="soft">{a.avoid.map((id, n) => { const t = EXERCISES.find((e) => e.id === id)?.name ?? id; return n ? lower(t) : t; }).join(', ')}</p>}
      <button class="wide" onClick={() => setAvoiding(true)}>{a.avoid?.length ? 'Endre øvelsene' : 'Velg øvelser'}</button>
      <p class="small muted">Svarene ligger bare på telefonen, og i sikkerhetskopien din. De er ikke med i «Eksport» eller «Spør Claude».</p>
    </>, { joints: undefined, avoid: undefined });
    case 'mal': return page('Hva er målet ditt?', null, one('goal', 'Mål', [
      { id: 'styrke', name: 'Bli sterkere' }, { id: 'armer', name: 'Klare push-ups og pull-ups', sub: 'Egne trinn i øktene' }, { id: 'kondisjon', name: 'Bedre kondisjon', sub: 'To rolige økter på 20 minutter i uka, i tillegg' }, { id: 'bevegelighet', name: 'Mer bevegelighet', sub: 'Lengre tøying' },
    ]), { goal: undefined });
    case 'fokus': return page('Hele kroppen, eller litt ekstra?', 'Hele kroppen er alltid med. Fokus gir én ekstra øvelse i hver økt.', <>
      {(a.size ?? v.known.size) === 'liten' && <p class="notice small">Du har valgt Liten. Ekstra fokus er bare med i Middels og Full.</p>}
      <Choice label="Fokus" options={[{ id: 'hele', name: 'Hele kroppen likt' }, ...(['bein', 'sete', 'rygg', 'bryst', 'skuldre', 'mage'] as const).map((id) => ({ id, name: `Ekstra ${id}` }))]} value={[a.focus ?? 'hele']} onChange={(id) => set({ focus: id === 'hele' ? undefined : id as Answers['focus'] })} />
    </>, { focus: undefined });
    case 'erfaring': return page('Hvor mye har du trent?', null, one('experience', 'Erfaring', [{ id: 'ny', name: 'Ny', sub: 'Starter med en lettere push-up' }, { id: 'litt', name: 'Litt erfaring' }, { id: 'vant', name: 'Vant til å trene' }]), { experience: undefined });
    case 'utstyr': {
      const has = v.known.locations.find((l) => l.id === 'hjemme')?.has;
      const value = a.gear ?? (has ? HOME_GEAR.filter((g) => has[g]) : []);
      return page('Hva har du hjemme?', 'Huk av det du har. Vektene legger du inn etterpå, under Mer og «Utstyr hjemme».', <>
        {GEAR_GROUPS.map((g) => <section key={g.name} class="group"><h2>{g.name}</h2><Choice label={g.name} options={g.items} value={value} onChange={(id) => set({ gear: toggle(value, id as HomeGear) })} /></section>)}
        <button class="wide" aria-pressed={a.gear?.length === 0} onClick={() => set({ gear: [] })}>Ingenting av dette</button>
      </>, { gear: undefined });
    }
    case 'toying': return page('Hvor mye tøying?', null, one('stretch', 'Tøying', [{ id: 'kort', name: 'Kort' }, { id: 'vanlig', name: 'Vanlig' }, { id: 'lang', name: 'Lang', sub: 'Én runde ekstra' }]), { stretch: undefined });
    case 'onske': return page('Er det noe du har lyst til å klare?', `Velg opptil ${MOST_PATHS}, én for hver del av kroppen. Du finner trinnet ditt etterpå. Det kan hoppes over.`, <Choice label="Veier" value={a.wishes ?? []} options={PATHS.map((p) => ({ id: p.id, name: cap(p.name.replace(/^Veien (til|ned|opp)( å)? ?/, (_, w: string) => (w === 'til' ? '' : `${w} `))), sub: p.id === 'pullup' ? 'Krever nedtrekk, assistert pull-up eller stang' : undefined }))}
      onChange={(id) => set({ wishes: a.wishes?.includes(id) ? a.wishes.filter((x) => x !== id) : [...(a.wishes ?? []).filter((x) => pathOf(x).part !== pathOf(id).part), id].slice(-MOST_PATHS) })} />, { wishes: undefined });
    default: return page('Kondisjon i tillegg?', 'Rolige økter på 20 minutter. De teller ikke som styrkeøkter.', <Choice label="Kondisjon" value={[a.cardio ?? (a.goal === 'kondisjon' ? 'mer' : '')]} onChange={(id) => set({ cardio: a.cardio === id ? undefined : id as Answers['cardio'] })} options={[{ id: 'ingen', name: 'Ingen' }, { id: 'litt', name: 'Litt', sub: 'Én rolig økt i uka' }, { id: 'mer', name: 'Mer', sub: 'To rolige økter i uka' }]} />, { cardio: undefined });
  }
}
