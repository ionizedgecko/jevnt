import { Icon } from '../../components/Icon';
import { Sheet } from '../../components/Sheet';
import { patchSet } from '../../db/sessions';
import { num } from '../../logic/format';
import type { ExerciseType, Phase, SetRow } from '../../types';
import { FeelQuestion } from './FeelQuestion';

interface Props {
  title: string; set: SetRow; phase: Phase; type: ExerciseType; max: number; kgName: string; hasKg: boolean;
  amount: { field: 'reps' | 'meters' | 'seconds'; name: string; unit: string };
  onEdit: (field: 'kg' | 'reps' | 'meters' | 'seconds') => void; onUndo: () => void; onClose: () => void;
}

/** Endre et fullført sett. */
export function SetSheet({ title, set, phase, type, max, kgName, hasKg, amount, onEdit, onUndo, onClose }: Props) {
  return (
    <Sheet title={title} onClose={onClose}>
      <ul class="list">
        {hasKg && <li><button class="item" onClick={() => onEdit('kg')}><span>Vekt</span><span class="soft nowrap">{num(set.kg ?? 0)} {kgName}</span><Icon name="hoyre" small /></button></li>}
        <li><button class="item" onClick={() => onEdit(amount.field)}><span>{amount.name}</span><span class="soft nowrap">{num(set[amount.field] ?? 0)} {amount.unit}</span><Icon name="hoyre" small /></button></li>
      </ul>
      {set.type === 'arbeid' && amount.field === 'reps' && (
        <FeelQuestion set={set} title="Hvordan kjentes settet?" phase={phase} type={type} max={max} onAnswer={(feel) => patchSet(set.id, { feel })} />
      )}
      <button class="plain" onClick={onUndo}>Angre settet</button>
    </Sheet>
  );
}
