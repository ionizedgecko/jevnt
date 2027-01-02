import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { useLive } from '../../components/hooks';
import { RestTime } from '../../components/RestTime';
import { SHORT_REST_SEC } from '../../data/programs';
import { SMALL_REST } from '../../logic/size';
import { Plates } from '../../components/Plates';
import { Sheet } from '../../components/Sheet';
import { patchSession, patchSet, programRest, setRestNow } from '../../db/sessions';
import { feelOf, setToAsk } from '../../logic/feel';
import { clock } from '../../logic/format';
import { suggestSet } from '../../logic/suggest';
import { ceiling, isBand, isSplit, scaleFor, stepWeight } from '../../logic/weights';
import { goalFor } from '../../logic/plan';
import { adjustRest } from '../../logic/rest';
import type { Exercise, Location, Session, SessionExercise, SetRow } from '../../types';
import { loadText } from '../../components/text';
import { markOf, proposalToday } from './ExerciseView';
import { FeelQuestion } from './FeelQuestion';

interface Props {
  session: Session; loc: Location; set: SetRow; work: SetRow[]; ex: SessionExercise; exercise: Exercise; exerciseDone: boolean; left: number;
  header: ComponentChildren; next: { label: string; detail: string; action: string; skip?: { action: string; onClick: () => void }; extra?: { action: string; onClick: () => void } }; onProceed: () => void;
  /** Øvelsen etter denne, når det er flere sett igjen her. */
  later?: ComponentChildren;
}

export function RestView({ session, loc, set, work, ex, exercise, exerciseDone, left, header, next, onProceed, later }: Props) {
  const asks = exerciseDone && set.type === 'arbeid' && exercise.type !== 'distanse' && exercise.type !== 'tid';
  const [visible, setVisible] = useState(() => asks && (feelOf(set) !== null || setToAsk([set], 0, Date.now()) !== null));
  const [panel, setPanel] = useState(false);
  const standard = useLive(() => programRest(session.locationId, exercise.id), [exercise.id]);
  const end = session.restEndsAt!;
  const total = Math.max(1, (end - set.completedAt) / 1000);
  const over = left === 0;
  const scale = scaleFor(loc, exercise), top = set.kg !== null && !isBand(scale) && stepWeight(scaleFor(loc, exercise), set.kg, exercise.type === 'assistert' ? -1 : 1) === set.kg;
  const stop = ex.pain || markOf(ex) ? 'vondt' : session.light || session.easyWeek ? 'lett' : ex.tempo ? 'tempo' : isSplit(scale, work) ? 'hopp' : top ? 'tyngst' : null;
  // Er neste sett lettere fordi noe gjorde vondt, vises skivene som skal av mens jeg hviler.
  const nextKg = exerciseDone || !work.length ? null : suggestSet({ type: exercise.type, scale: scaleFor(loc, exercise), proposal: { kg: null, amounts: [1] }, index: 0, current: work, painAt: ex.pain?.at }).kg;
  /** Har settene ulik vekt i dag, står vekten for neste sett i hvilen. */
  const split = exerciseDone || !ex.prior?.past ? null : proposalToday(session, ex, exercise, loc, ex.prior, !!markOf(ex));
  const coming = split?.kgs ? suggestSet({ type: exercise.type, scale, proposal: split, index: work.length, current: work, painAt: ex.pain?.at }).kg : null;
  /** Første gang med øvelsen etter et bytte av sted. Da betyr svaret ekstra mye. */
  const arrived = ex.prior?.arrivedAt, first = arrived !== undefined && session.startedAt >= arrived && !ex.prior?.past?.some((p) => p.at >= arrived);
  const change = (s: number) => patchSession(session.id, { restEndsAt: adjustRest(end, Date.now(), s) });
  return (
    <>
      <main class="resting">
        {header}
        <div class="rest-clock">
          <p class="soft body" role="status">{over ? 'Pausen er over' : 'Hvile'}</p>
          <div class="time" role="timer" aria-label={`${left} sekunder igjen`}>{clock(left)}</div>
          <div class="meter"><i style={`width:${Math.min(100, (left / total) * 100)}%`} /></div>
          <div class="row" style="justify-content:center">
            <button class="adjust" aria-label="15 sekunder kortere" disabled={over} onClick={() => change(-15)}>−15 s</button>
            <button class="adjust" aria-label="15 sekunder lengre" onClick={() => change(15)}>+15 s</button>
          </div>
          <button class="plain small" onClick={() => setPanel(true)}>Fast hviletid: {clock(ex.targets.restSec)}. Endre</button>
        </div>
        {nextKg !== null && nextKg !== set.kg && <Plates loc={loc} exercise={exercise} kg={nextKg} from={set.kg} />}
        {visible && (
          <FeelQuestion set={set} title="Hvordan kjentes siste sett?" phase={session.phase} type={exercise.type} max={ceiling(scale, set.kg, goalFor(ex.targets, session.phase).max)} stop={stop}
            onAnswer={(feel) => patchSet(set.id, { feel })} onExpire={first ? undefined : () => setVisible(false)}
            note={first ? 'Første gang etter byttet. Kjenn godt etter, for svaret avgjør vekten neste gang.' : undefined} />
        )}
      </main>
      {panel && standard !== undefined && (
        <Sheet title={`Hviletid for ${exercise.name}`} onClose={() => setPanel(false)}>
          <RestTime value={ex.targets.restSec} standard={session.short ? SHORT_REST_SEC : session.size ? Math.min(SMALL_REST, standard ?? 120) : standard ?? 120} onChange={(sec, isStandard) => setRestNow(session, ex, sec, isStandard)} />
          <p class="small muted">Gjelder også pausen du er i nå{session.short ? ', men bare i denne korte økten.' : session.size ? ', og huskes i små og middels økter. Hvil gjerne lenger når du vil.' : ', og huskes til neste gang.'}</p>
        </Sheet>
      )}
      <div class="foot last">
        <div class="row between body"><span><span class="muted">Neste: </span>{next.label}</span><span class="muted nowrap">{coming === null ? next.detail : loadText(exercise, coming)}</span></div>
        {later}
        <button class={over ? 'primary' : 'main-button'} onClick={onProceed}>{over ? next.action : next.skip ? next.action : 'Hopp over hvilen'}</button>
        {(next.skip || next.extra) && <div class="actions">{next.extra && <button class="plain" onClick={next.extra.onClick}>{next.extra.action}</button>}{next.skip && <button class="plain" onClick={next.skip.onClick}>{next.skip.action}</button>}</div>}
      </div>
    </>
  );
}
