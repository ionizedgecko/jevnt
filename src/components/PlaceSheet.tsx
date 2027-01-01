import { useState } from 'preact/hooks';
import { accessList, accessText, currentAccess } from '../logic/access';
import { setLocation } from '../db/queries';
import type { Location } from '../types';
import { go } from './hooks';
import { Icon } from './Icon';
import { Sheet } from './Sheet';
import { Switch } from './Switch';

interface ListProps { places: Location[]; current: string; onPick: (id: string) => void; sub?: (l: Location) => string | null }

export function PlaceList({ places, current, onPick, sub }: ListProps) {
  return (
    <ul class="list">
      {places.map((l) => (
        <li key={l.id}>
          <button class="item" aria-current={l.id === current} onClick={() => onPick(l.id)}><span>{l.name}{sub?.(l) && <small>{sub(l)}</small>}</span>{l.id === current && <Icon name="hake" />}</button>
        </li>
      ))}
    </ul>
  );
}

/** Velger treningssted, for godt eller bare for i dag. */
export function PlaceSheet({ places, current, temporary, onClose }: { places: Location[]; current: string; temporary: boolean; onClose: () => void }) {
  const [onlyToday, setOnlyToday] = useState(temporary);
  const now = Date.now(), list = places.find((l) => l.id === 'senter')?.access, has = currentAccess(list, now), expired = !has && accessList(list).length > 0;
  const text = (l: Location) => (l.id !== 'senter' ? null : has ? `Tilgang: ${accessText(has, now).replace(/^./, (c) => c.toLowerCase())}` : expired ? 'Ingen tilgang registrert nå. Kan velges likevel, for eksempel med dagskort.' : null);
  return (
    <Sheet title="Hvor trener du?" onClose={onClose}>
      <Switch checked={onlyToday} onChange={(on) => { setOnlyToday(on); if (!on && temporary) void setLocation(current, false); }}>
        Bare i dag<span class="sub">I morgen vises det vanlige stedet igjen</span>
      </Switch>
      <PlaceList places={places} current={current} sub={text} onPick={async (id) => { if (id !== current) await setLocation(id, onlyToday); onClose(); }} />
      {expired && <button class="wide" onClick={() => go('tilgang/ny')}>Legg til ny tilgang</button>}
    </Sheet>
  );
}

export function PlaceButton({ name, onClick }: { name: string; onClick: () => void }) {
  return <button class="pill" aria-label={`Treningssted: ${name}. Bytt`} onClick={onClick}>{name}<Icon name="ned" small /></button>;
}
