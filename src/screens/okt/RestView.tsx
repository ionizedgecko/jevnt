import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { patchSession, patchSet } from '../../db/sessions';
import { feelOf, setToAsk } from '../../logic/feel';
import { clock } from '../../logic/format';
import { goalFor } from '../../logic/plan';
import { adjustRest } from '../../logic/rest';
import type { Exercise, Session, SessionExercise, SetRow } from '../../types';
import { FeelQuestion } from './FeelQuestion';

interface Props {
  session: Session; set: SetRow; ex: SessionExercise; exercise: Exercise; exerciseDone: boolean; left: number;
  header: ComponentChildren; next: { label: string; detail: string; action: string; skip?: { action: string; onClick: () => void } }; onProceed: () => void;
}

export function RestView({ session, set, ex, exercise, exerciseDone, left, header, next, onProceed }: Props) {
  const asks = exerciseDone && set.type === 'arbeid' && exercise.type !== 'distanse' && exercise.type !== 'tid';
  const [visible, setVisible] = useState(() => asks && (feelOf(set) !== null || setToAsk([set], 0, Date.now()) !== null));
  const end = session.restEndsAt!;
  const total = Math.max(1, (end - set.completedAt) / 1000);
  const over = left === 0;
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
        </div>
        {visible && (
          <FeelQuestion set={set} title="Hvordan kjentes siste sett?" phase={session.phase} type={exercise.type} max={goalFor(ex.targets, session.phase).max}
            onAnswer={(feel) => patchSet(set.id, { feel })} onExpire={() => setVisible(false)} />
        )}
      </main>
      <div class="foot last">
        <div class="row between body"><span><span class="muted">Neste: </span>{next.label}</span><span class="muted nowrap">{next.detail}</span></div>
        <button class={over ? 'primary' : 'main-button'} onClick={onProceed}>{over ? next.action : next.skip ? next.action : 'Hopp over hvilen'}</button>
        {next.skip && <div class="actions"><button class="plain" onClick={next.skip.onClick}>{next.skip.action}</button></div>}
      </div>
    </>
  );
}
