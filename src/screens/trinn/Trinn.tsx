import { useState } from 'preact/hooks';
import { cap } from '../../components/cardio';
import { READ_HINT, ReadRow } from '../../components/ExerciseArt';
import { go, useLive } from '../../components/hooks';
import { Icon } from '../../components/Icon';
import { PathAsk } from '../../components/PathAsk';
import { Sheet } from '../../components/Sheet';
import { Switch } from '../../components/Switch';
import { atPlace, lower } from '../../components/text';
import { TRAPPER } from '../../data/moves';
import { type Path, PATHS, type PathStep } from '../../data/paths';
import { endPath, setBarAt, followPath, pathList, type PathPlace, type PathView, pathView, setPathGoal, setPathStep } from '../../db/paths';
import { careTips } from '../../logic/joints';
import { active, blocked, shownSteps, spotsIn, stepAt, stepNumber, stepsHere } from '../../logic/paths';
import type { Exercise, PathId } from '../../types';

const day = (t: number) => new Date(t).toLocaleDateString('nb-NO', { day: 'numeric', month: 'short', year: 'numeric' });
const ON_GOING = 'Avslutt økten som pågår først. Da endres ingenting midt i den.';

export function Trinn({ id }: { id?: string }) {
  return id && PATHS.some((p) => p.id === id) ? <OnePath id={id as PathId} /> : <AllPaths />;
}

function AllPaths() {
  const v = useLive(pathList, []);
  if (!v) return <main />;
  const wished = (p: Path) => v.wishes.includes(p.id), row = (p: Path, sub: string) => (
    <li key={p.id}><button class="item" onClick={() => go(`trinn/${p.id}`)}><span>{p.name}<small>{sub}</small></span>{wished(p) && !v.mine.some((m) => m.path === p) && <span class="tag">Ønsket</span>}<Icon name="hoyre" small /></button></li>
  );
  return (
    <main>
      <button class="plain back" onClick={() => go('program')}><Icon name="venstre" />Program</button>
      <div><h1>Trinn for trinn</h1><p class="soft body">Velg noe du har lyst til å klare. Du går fra en lett øvelse til en tyngre, i ditt eget tempo.</p></div>
      {v.mine.map((m) => <PathAsk key={m.path.id} now={m} />)}
      {v.mine.length > 0 && <section class="group"><h2>Mine veier</h2><ul class="list end">{v.mine.map((m) => row(m.path, `${stepNumber(m.path, m.step.key, m.places[0] ?? { id: 'senter' })}: ${m.step.name}`))}</ul></section>}
      <section class="group">
        {v.mine.length > 0 && <h2>Andre veier</h2>}
        <ul class="list end">{[...v.others].sort((a, b) => Number(wished(b)) - Number(wished(a))).map((p) => row(p, `${p.steps.filter((s) => !s.noBar).length} trinn${p.cardio ? ', utenom styrkeøkten' : ''}`))}</ul>
      </section>
      <p class="small muted">Du kan følge opptil tre veier, én for hver del av kroppen. Alle mål er like gode, og ingen av dem har en frist.</p>
    </main>
  );
}

function OnePath({ id }: { id: PathId }) {
  const v = useLive(() => pathView(id), [id]);
  const [adding, setAdding] = useState(false);
  if (!v) return <main />;
  return v.on && !adding ? <Following v={v} onAdd={() => setAdding(true)} /> : <Choosing key={id} v={v} onDone={() => setAdding(false)} />;
}

const Back = () => <button class="plain back" onClick={() => go('trinn')}><Icon name="venstre" />Trinn for trinn</button>;

interface RowProps { v: PathView; step: PathStep; n: number; tags: string[]; current?: boolean; children?: preact.ComponentChildren }
/** Ett trinn på stien. Et trykk på navnet åpner forklaringen. */
function StepRow({ v, step, n, tags, current, children }: RowProps) {
  const exercise = step.exerciseId ? v.exercises.get(step.exerciseId) as Exercise : v.path.cardio === 'trapper' ? TRAPPER : undefined, at = v.reached[step.key];
  const sub = <><small>{step.goalText}</small>{tags.length > 0 && <small class="tags">{tags.map((t) => <span key={t} class={`tag${t === 'Du er her' ? '' : ' off'}`}>{t}</span>)}</small>}{at !== undefined && <small class="good">Klart {day(at)}</small>}</>;
  return (
    <li class={`${at !== undefined ? 'done' : ''}${current ? ' now' : ''}`} aria-current={current ? 'step' : undefined}>
      <i class="dot" aria-hidden="true">{at !== undefined ? <Icon name="hake" small /> : n + 1}</i>
      {exercise ? <ReadRow exercise={{ ...exercise, name: cap(step.name) }} place={v.loc.id} sub={sub}>{children}</ReadRow> : <div class="row between"><span>{cap(step.name)}{sub}</span>{children}</div>}
    </li>
  );
}

function Following({ v, onAdd }: { v: PathView; onAdd: () => void }) {
  const [panel, setPanel] = useState<'mål' | 'trinn' | 'slutt' | null>(null);
  const { path, busy } = v, { state, step, next, below, run, places, ask } = v.on!, close = () => setPanel(null);
  const here = places[0] ?? v.loc, met = state.step === state.goal && v.reached[state.goal] !== undefined, inUse = !!path.cardio || places.length > 0;
  const tags = (s: PathStep) => [s.key === state.start && s.key !== step.key ? 'Startet her' : '', s.key === step.key ? 'Du er her' : '', s.key === next?.key && state.tryAt != null ? 'Prøver' : s.key === next?.key ? 'Neste' : '', s.key === state.goal ? 'Målet ditt' : ''].filter(Boolean);
  const order = (k: string) => path.steps.findIndex((s) => s.key === k);
  return (
    <>
      <main>
        <Back />
        <div><h1>{path.name.split(' ').map((w, i) => <>{i ? ' ' : ''}<span class="nowrap">{w}</span></>)}</h1><p class="soft body">{stepNumber(path, step.key, here)}: {step.name}</p></div>
        {!busy && ask && <PathAsk now={v.on!} />}
        {met && <p class="notice">Du har klart målet ditt. Du kan bli på trinnet så lenge du vil, eller velge et nytt mål.</p>}
        {!inUse && <div class="notice stack"><p>Trinnet er ikke i programmet nå.</p><button disabled={busy} onClick={onAdd}>Legg til i programmet</button></div>}
        {state.tryAt != null && next ? <p class="soft">Du prøver {next.name} i {run.tries === 1 ? 'ett sett' : `${run.tries} sett`}. Går det bra, tas ett sett til neste gang.</p>
          : !ask && !met && <p class="soft">{step.once ? 'Én rep med god kontroll er nok.' : 'Når målet på trinnet er nådd i to økter på rad, uten «Tungt» eller «Gjør vondt», foreslår appen neste trinn.'}{run.run === 1 && !step.once ? ' Det er nådd i én økt.' : ''}</p>}
        <ol class="path" aria-label="Trinnene">{shown(v).map((s, n) => <StepRow key={s.key} v={v} step={s} n={n} tags={tags(s)} current={s.key === step.key} />)}</ol>
        {path.note && <p class="small soft">{path.note}</p>}
        <BarSwitch v={v} />
        {path.cardio ? <button class="wide" onClick={() => go('kondisjon')}>Til Kondisjon</button> : places.length > 0 && <p class="small muted">Trinnet er med {places.map(atPlace).join(' og ')}.</p>}
        {busy && <p class="small muted">{ON_GOING}</p>}
        <div class="stack">
          {below && <button class="wide" disabled={busy} onClick={() => setPathStep(path.id, below.key)}>Gå ned ett trinn</button>}
          <button class="wide" disabled={busy} onClick={() => setPanel('trinn')}>Velg trinn</button>
          <button class="wide" disabled={busy} onClick={() => setPanel('mål')}>Bytt mål</button>
          <button class="plain wide" disabled={busy} onClick={() => setPanel('slutt')}>Avslutt veien</button>
        </div>
      </main>
      {panel === 'mål' && (
        <Sheet title="Hvilket trinn er målet ditt?" onClose={close}>
          <p class="soft small">Alle trinnene er like gode mål.</p>
          <ul class="list choices">{shown(v).filter((s) => order(s.key) >= order(step.key)).map((s) => <li key={s.key}><button class="item" aria-pressed={s.key === state.goal} onClick={async () => { await setPathGoal(path.id, s.key); close(); }}><span>{cap(s.name)}<small>{s.goalText}</small></span>{s.key === state.goal && <Icon name="hake" />}</button></li>)}</ul>
        </Sheet>
      )}
      {panel === 'trinn' && (
        <Sheet title="Velg trinn" onClose={close}>
          <p class="soft small">Velg det første du klarer med god kontroll. Øvelsen byttes fra neste økt.</p>
          <ul class="list choices">{shown(v).map((s) => { const no = lacks(v, s, places.length ? v.places.filter((x) => places.some((l) => l.id === x.loc.id)) : v.places); return <li key={s.key}>{no ? <div class="item off"><span>{cap(s.name)}<small>{no}</small></span></div> : <button class="item" aria-pressed={s.key === step.key} onClick={async () => { if (s.key !== step.key) await setPathStep(path.id, s.key); close(); }}><span>{cap(s.name)}<small>{s.goalText}</small></span>{s.key === step.key && <Icon name="hake" />}</button>}</li>; })}</ul>
        </Sheet>
      )}
      {panel === 'slutt' && (
        <Sheet title="Avslutt veien?" onClose={close}>
          <p>{path.cardio ? 'Turene dine beholdes.' : path.keep ? 'Øvelsen blir stående i programmet, uten forslag om neste trinn. Tok trinnet plassen til en annen øvelse, kommer den tilbake.' : 'Øvelsen som sto der før, kommer tilbake fra neste økt.'} Det du har klart, huskes.</p>
          <button class="main-button" onClick={async () => { await endPath(path.id); close(); go('trinn', true); }}>Avslutt veien</button>
          <button class="plain wide" onClick={close}>Fortsett på veien</button>
        </Sheet>
      )}
    </>
  );
}

/** Hvorfor trinnet ikke kan velges. Null når det kan. */
function lacks(v: PathView, s: PathStep, places: PathPlace[]): string | null {
  if (s.exerciseId && v.avoid.includes(s.exerciseId)) return 'Du har valgt bort denne øvelsen';
  return places.some((x) => stepsHere(v.path, x.loc).includes(s)) ? null : 'Utstyret til trinnet mangler. Velg et annet trinn.';
}

const shown = (v: PathView) => shownSteps(v.path, v.places.map((x) => x.loc), v.on?.step.key);
/** Et senter har stang til jeg sier noe annet. */
function BarSwitch({ v }: { v: PathView }) {
  const loc = v.path.id === 'pullup' ? v.places.find((x) => x.loc.id === 'senter')?.loc : undefined;
  return loc && !v.busy ? <div class="flat"><Switch checked={!loc.noBar} onChange={(on) => void setBarAt(loc.id, on)}>Senteret har stang til pull-up<span class="sub">Mangler den, fortsetter veien med assistert pull-up med mindre hjelp</span></Switch></div> : null;
}

interface Offer { key: string; place: PathPlace; rowId?: string; text: string; sub: string; first: boolean; /** Et trinn på veien står her fra før. */ own?: boolean }
/** Det trinnet kan bytte plass med på hvert sted, og hva som skjer. */
function offers(v: PathView, step: PathStep): { list: Offer[]; not: PathPlace[] } {
  const list: Offer[] = [], not: PathPlace[] = [], { path } = v, others = active(v.states).filter((s) => s.id !== path.id).map((s) => s.id), to = v.exercises.get(step.exerciseId!)!;
  for (const place of v.places) {
    const { loc } = place, here = loc.id === v.loc.id;
    if (!stepsHere(path, loc).includes(step)) { not.push(place); continue; }
    if (path.warm?.includes(loc.id)) { list.push({ key: loc.id, place, text: `${cap(atPlace(loc))}: balansen legges i oppvarmingen`, sub: 'Rett etter sykkel eller tredemølle, som kortes like mye. Den delen blir aldri under 3 minutter.', first: here }); continue; }
    const spots = spotsIn(path, step, place.rows, others);
    if (!spots.length) not.push(place);
    for (const { workoutId, row } of spots) {
      const old = v.exercises.get(row.exerciseId), name = place.workouts.find((w) => w.id === workoutId)?.name ?? '', same = row.exerciseId === step.exerciseId, own = path.steps.some((s) => s.exerciseId === row.exerciseId);
      const loaded = !!old && old.equipment !== 'kropp' && to.equipment === 'kropp' && !own;
      list.push({ key: row.id, place, rowId: row.id, own, first: here, text: `${name} ${atPlace(loc)}: ${same ? `${lower(to.name)} er alt med` : row.slow ? 'push-ups i rolig tempo følger ett trinn under' : `${lower(old?.name ?? '')} byttes med ${lower(to.name)}`}`,
        sub: [same ? path.keep ? 'Raden endres ikke.' : `Målet blir ${step.goalText}.` : 'Økten får like mange øvelser som før.', path.id === 'pullup' && loc.id === 'hjemme' && !own ? 'Da beholder du roingen.' : '', loaded ? 'Øvelsen med vekt er ute så lenge du følger veien.' : ''].filter(Boolean).join(' ') });
    }
  }
  // Står push-ups alt i programmet, følger bare de radene veien til jeg velger noe mer. Pull-up-trinnene er ulike fra sted til sted, så der gjelder stedet jeg trener på.
  const kept = !!path.keep && list.some((o) => o.own && (path.id === 'pushup' || o.first));
  return { list: kept ? list.map((o) => ({ ...o, first: !!o.own })) : list, not };
}

function Choosing({ v, onDone }: { v: PathView; onDone: () => void }) {
  const { path } = v, kept = v.on?.state ?? v.old;
  const [step, setStep] = useState<string | null>(v.on?.step.key ?? v.inProgram);
  const [goal, setGoal] = useState(kept?.goal ?? path.steps.at(-1)!.key);
  const [picks, setPicks] = useState<Record<string, boolean>>({});
  const stop = blocked(path.id, v.states), chosen = step === null ? undefined : stepAt(path, step), at = (k: string) => path.steps.findIndex((s) => s.key === k);
  const offer = chosen?.exerciseId ? offers(v, chosen) : null, on = (o: Offer) => picks[o.key] ?? o.first, used = offer?.list.filter(on) ?? [];
  const none = path.steps.every((s) => lacks(v, s, v.places)), tips = chosen?.exerciseId ? careTips(chosen.exerciseId, v.joints) : [];
  const ready = !stop && !v.busy && !!chosen && at(goal) >= at(chosen.key) && (!offer || used.length > 0);
  const start = async () => { if (chosen && await followPath(path.id, chosen.key, goal, used.flatMap((o) => o.rowId ?? []), used.flatMap((o) => (o.rowId ? [] : [o.place.loc.id])))) { onDone(); document.querySelector('main')?.scrollTo(0, 0); } };
  return (
    <>
      <main>
        <Back />
        <div><h1>{path.name.split(' ').map((w, i) => <>{i ? ' ' : ''}<span class="nowrap">{w}</span></>)}</h1><p class="soft body">Velg det første du klarer med god kontroll.</p></div>
        {stop && <p class="notice">{stop}</p>}
        {none && <p class="notice">Ingen av trinnene kan gjøres med utstyret du har lagt inn. Velg gjerne en annen vei.</p>}
        {v.inProgram && !v.on && <p class="soft">Du har alt et trinn i programmet. Det er valgt under.</p>}
        <p class="small muted">{READ_HINT}</p>
        <ol class="path" aria-label="Trinnene">{shown(v).map((s, n) => { const no = lacks(v, s, v.places); return (
          <StepRow key={s.key} v={v} step={s} n={n} current={s.key === step} tags={[no ? lower(no.split('.')[0]!) : '', s.key === goal ? 'Målet ditt' : ''].filter(Boolean)}>
            {!no && !stop && <button class="pick" aria-pressed={s.key === step} aria-label={`Start på ${s.name}`} onClick={() => { setStep(s.key); if (at(goal) < at(s.key)) setGoal(s.key); }}>{s.key === step ? 'Valgt' : 'Start her'}</button>}
          </StepRow>
        ); })}</ol>
        {path.note && <p class="small soft">{path.note}</p>}
        {!stop && <BarSwitch v={v} />}
        {chosen && !stop && (
          <>
            {tips.map((t) => <p key={t.joint} class="small soft"><strong class="warn">Ta hensyn.</strong> {cap(t.joint)} belastes {t.grade}: {lower(t.tip)}</p>)}
            <label class="note">Målet ditt<select class="field" value={goal} onChange={(e) => setGoal(e.currentTarget.value)}>{shown(v).filter((s) => at(s.key) >= at(chosen.key)).map((s) => <option key={s.key} value={s.key}>{cap(s.name)}</option>)}</select></label>
            {offer && (
              <section class="group">
                <h2>Dette byttes</h2>
                <p class="small muted">Fra neste økt. Velg hvor trinnet skal være med.</p>
                <ul class="list end">{offer.list.map((o) => <li key={o.key} class="flat"><Switch checked={on(o)} onChange={(x) => setPicks((p) => ({ ...p, [o.key]: x }))}>{o.text}<span class="sub">{o.sub}</span></Switch></li>)}</ul>
                {offer.not.map((x) => <p key={x.loc.id} class="small muted">Trinnet kan ikke gjøres {atPlace(x.loc)}.</p>)}
              </section>
            )}
            {path.cardio && <p class="soft">Veien går utenom styrkeøkten, så programmet endres ikke.</p>}
          </>
        )}
        {v.busy && <p class="small muted">{ON_GOING}</p>}
      </main>
      {!stop && <div class="foot">{chosen && offer && !used.length && <p class="small muted center">Slå på minst ett sted.</p>}<button class="primary" disabled={!ready} onClick={start}>{chosen ? offer ? 'Godkjenn og start' : 'Følg veien' : 'Velg et trinn først'}</button></div>}
    </>
  );
}
