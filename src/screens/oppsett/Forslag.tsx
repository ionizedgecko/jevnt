import { useState } from 'preact/hooks';
import { READ_HINT, ReadRow } from '../../components/ExerciseArt';
import { Icon } from '../../components/Icon';
import { Sheet } from '../../components/Sheet';
import { goalText, lower, muscleText } from '../../components/text';
import { EXERCISES } from '../../data/exercises';
import { closeSetup, type SetupView, useProgram } from '../../db/setup';
import type { AccessForm } from '../../db/access';
import { careTips, jointsHit, loadOn } from '../../logic/joints';
import { type Here, minutesOf, options, placeWith, type PlanRow, type PlanWorkout, type Proposal, removeRow, swapRow } from '../../logic/setup';
import { pickSize, sizeName } from '../../logic/size';
import type { Answers } from '../../types';
import { leave } from './Oppsett';

const EX = new Map(EXERCISES.map((e) => [e.id, e]));
const NAME: Record<string, string> = { senter: 'Treningssenter', hjemme: 'Hjemme', uten: 'Uten utstyr' };

/** Forslaget. Jeg kan bytte og ta ut øvelser, og ingenting lagres før «Bruk programmet». */
export function Forslag({ view, answers, plan, depth, access, onCancel }: { access?: AccessForm; view: SetupView; answers: Answers; plan: Proposal; depth: number; onCancel: () => void }) {
  const [mine, setMine] = useState(plan);
  const [place, setPlace] = useState(0);
  const [tab, setTab] = useState(0);
  const [swap, setSwap] = useState<PlanRow | null>(null);
  const [busy, setBusy] = useState(false);
  const p = mine.places[place] ?? mine.places[0]!, w = p.workouts[tab] ?? p.workouts[0]!, base = view.bases.find((b) => b.id === p.id)!, joints = answers.joints ?? [], avoid = answers.avoid ?? [];
  const here: Here = { id: p.id, answers: { joints, avoid }, loc: placeWith(answers, view.known.locations.find((l) => l.id === p.id) ?? { id: p.id }) };
  const change = (next: PlanWorkout) => setMine({ ...mine, places: mine.places.map((x) => (x === p ? { ...p, workouts: p.workouts.map((y) => (y === w ? next : y)) } : x)) });
  const min = minutesOf(w, base, 'styrke', view.known.switchSec, mine.size), easy = minutesOf(w, base, 'rolig', view.known.switchSec, mine.size), inSize = new Set(pickSize(w.rows, mine.size));
  const empty = mine.places.some((x) => x.workouts.some((y) => y.rows.length === 0));
  const care = (id: string) => careTips(id, joints);
  const list = swap ? options(swap.exerciseId, w.rows.map((r) => r.exerciseId), here, { all: true }) : [];
  const use = async () => { setBusy(true); await useProgram(answers, mine, access); leave(depth, answers.wishes?.length ? 'trinn' : 'idag'); };
  const keep = async () => { await closeSetup(); leave(depth, view.old ? 'mer' : 'idag'); };
  return (
    <>
      <main>
        <div class="row between"><button class="plain back" onClick={() => history.back()}><Icon name="venstre" />Tilbake</button><button class="icon" aria-label="Avbryt oppsettet" onClick={onCancel}><Icon name="lukk" /></button></div>
        <div><h1>Forslaget ditt</h1><p class="soft body">{mine.days} {mine.days === 1 ? 'dag' : 'dager'} i uka, {mine.start === 'rolig' ? 'rolig start i 4 økter' : mine.start === 'vanlig' ? 'vanlig start' : 'og du fortsetter der du er'}. Du kan bytte øvelser før du bestemmer deg.</p></div>
        {view.focus !== 'grunnstyrke' && <p class="small soft">Fokus i perioden er {view.focus}. Det justerer reps og sett i økten, som før.</p>}
        {mine.notes.length > 0 && <ul class="routine small soft">{mine.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
        {mine.places.length > 1 && <div class="segments wrap" role="group" aria-label="Sted">{mine.places.map((x, n) => <button key={x.id} aria-pressed={x === p} onClick={() => { setPlace(n); setTab(0); }}>{NAME[x.id] ?? x.id}</button>)}</div>}
        <div class="tabline" role="tablist" aria-label="Økter">{p.workouts.map((x, n) => <button key={x.id} role="tab" aria-selected={x === w} onClick={() => setTab(n)}>{x.name}</button>)}</div>
        <p class="muted small">{mine.places.length === 1 ? `${NAME[p.id] ?? p.id}. ` : ''}Anslått tid: {min} min.{(mine.start === 'rolig' || (mine.start === 'fortsett' && view.easy)) && easy < min ? ` I rolig start: ${easy} min.` : ''}</p>
        {mine.size !== 'full' && <p class="small soft">{sizeName(mine.size)} økt har {inSize.size} av øvelsene. Resten ligger klar i programmet, og er med når du velger en større økt.{mine.size === 'liten' && answers.focus ? ' Ekstra fokus er bare med i Middels og Full.' : ''}</p>}
        {w.missing.map((t) => <p key={t} class="notice warn" role="status">{t}</p>)}
        <p class="small muted">{READ_HINT}</p>
        <ul class="list end flush">
          {w.rows.map((r) => {
            const e = EX.get(r.exerciseId)!, tips = care(e.id);
            return (
              <li key={r.key} class="plan-row">
                <ReadRow exercise={e} place={p.id} sub={<span class="sub">{goalText(r.targets, e.type, e.perSide)}{r.targets.slow ? ', rolig tempo' : ''}{inSize.has(r) ? '' : mine.size === 'liten' && pickSize(w.rows, 'middels').includes(r) ? '. Fra Middels' : '. Bare i Full'}</span>}>{!tips.length && <button class="pick" aria-label={`Bytt ${lower(e.name)}`} onClick={() => setSwap(r)}>Bytt</button>}</ReadRow>
                {r.why && <p class="small soft">{r.why}</p>}
                {tips.length > 0 && <div class="care"><p class="small"><strong class="warn">Ta hensyn</strong></p>{tips.map((t) => <p key={t.joint} class="small soft">{t.joint[0]!.toUpperCase() + t.joint.slice(1)} belastes {t.grade}: {lower(t.tip)}</p>)}
                  <div class="row"><button class="small grow" aria-label={`Bytt ${lower(e.name)}`} onClick={() => setSwap(r)}>Bytt</button><button class="small grow" aria-label={`Ta ut ${lower(e.name)}`} onClick={() => change(removeRow(w, r, base, avoid))}>Ta ut</button></div></div>}
              </li>
            );
          })}
        </ul>
        {w.out.length > 0 && <section class="group"><h3>Tatt ut eller kortet ned</h3><ul class="routine small soft">{w.out.map((t) => <li key={t}>{t}</li>)}</ul></section>}
        {mine !== plan && <button class="plain" onClick={() => setMine(plan)}>Tilbake til forslaget</button>}
        <p class="small muted">Appen gjetter ingen startvekter. Du finner dem selv første gang.{view.old ? ' Økter, vekter og rekorder beholdes, og du kan hente tilbake det gamle programmet under Mer.' : ''}{view.active ? ' Økten som pågår, endres ikke.' : ''}</p>
      </main>
      <div class="foot last">
        {empty && <p class="small warn">En økt er tom. Gå tilbake og endre svarene, eller ta med minst én øvelse.</p>}
        <button class="primary" disabled={busy || empty} onClick={use}>Bruk programmet</button>
        <button class="plain wide" onClick={keep}>{view.old ? 'Behold det jeg har' : 'Ikke nå'}</button>
      </div>
      {swap && (
        <Sheet title={`Bytt ${lower(EX.get(swap.exerciseId)!.name)}`} onClose={() => setSwap(null)}>
          {list.length > 0 && <p class="small muted">{READ_HINT}</p>}
          {list.length ? <ul class="list">{list.map((id) => { const e = EX.get(id)!, hit = jointsHit(id, joints); return (
            <li key={id}><ReadRow exercise={e} place={p.id} sub={<><small>{muscleText(e)}</small>{hit.length > 0 && <small>{care(id).map((t) => `${t.joint} belastes ${t.grade}`).join(', ')}</small>}{joints.length > 0 && loadOn(id, joints) < loadOn(swap.exerciseId, joints) && <span class="tag">Mindre</span>}</>}>
              <button class="pick" aria-label={`Velg ${e.name}`} onClick={() => { change(swapRow(w, swap, id, base, avoid)); setSwap(null); }}>Velg</button></ReadRow></li>
          ); })}</ul> : <p>Ingen andre øvelser for samme del av kroppen passer her.</p>}
          <button class="wide" onClick={() => { change(removeRow(w, swap, base, avoid)); setSwap(null); }}>Ta ut øvelsen</button>
        </Sheet>
      )}
    </>
  );
}
