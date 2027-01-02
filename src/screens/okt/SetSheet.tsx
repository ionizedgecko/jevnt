import { Icon } from '../../components/Icon';
import { Sheet } from '../../components/Sheet';
import { num } from '../../logic/format';
import type { Stop } from '../../logic/feel';
import type { ExerciseType, Feel, Phase, SetRow, SetType } from '../../types';
import { FeelQuestion } from './FeelQuestion';

interface Props {
  title: string; set: SetRow; phase: Phase; type: ExerciseType; max: number; stop?: Stop; /** «60 kg» eller «lett strikk». Mangler når øvelsen er uten vekt. */ load: { name: string; text: string } | null;
  amount: { field: 'reps' | 'meters' | 'seconds'; name: string; unit: string };
  onEdit: (field: 'kg' | 'reps' | 'meters' | 'seconds') => void; onFeel: (feel: Feel | null) => void;
  /** Gjør et oppvarmingssett om til et vanlig sett, eller omvendt. */
  onType: (type: SetType) => void;
  onRemove: () => void; removeText: string; onClose: () => void;
}

/** Endre et fullført sett. */
export function SetSheet({ title, set, phase, type, max, stop, load, amount, onEdit, onFeel, onType, onRemove, removeText, onClose }: Props) {
  return (
    <Sheet title={title} onClose={onClose}>
      <ul class="list">
        {load && <li><button class="item" onClick={() => onEdit('kg')}><span>{load.name}</span><span class="soft nowrap">{load.text}</span><Icon name="hoyre" small /></button></li>}
        <li><button class="item" onClick={() => onEdit(amount.field)}><span>{amount.name}</span><span class="soft nowrap">{num(set[amount.field] ?? 0)} {amount.unit}</span><Icon name="hoyre" small /></button></li>
      </ul>
      {set.type === 'arbeid' && amount.field === 'reps' && (
        <FeelQuestion set={set} title="Hvordan kjentes settet?" phase={phase} type={type} max={max} stop={stop} onAnswer={onFeel} />
      )}
      <button class="wide" onClick={() => onType(set.type === 'arbeid' ? 'oppvarming' : 'arbeid')}>{set.type === 'arbeid' ? 'Det var oppvarming' : 'Det var et vanlig sett'}</button>
      <button class="plain" onClick={onRemove}>{removeText}</button>
    </Sheet>
  );
}
