import { useState } from 'preact/hooks';
import { setLocation } from '../db/queries';
import type { Location } from '../types';
import { Icon } from './Icon';
import { Sheet } from './Sheet';
import { Switch } from './Switch';

interface ListProps { places: Location[]; current: string; onPick: (id: string) => void }

export function PlaceList({ places, current, onPick }: ListProps) {
  return (
    <ul class="list">
      {places.map((l) => (
        <li key={l.id}>
          <button class="item" aria-current={l.id === current} onClick={() => onPick(l.id)}><span>{l.name}</span>{l.id === current && <Icon name="hake" />}</button>
        </li>
      ))}
    </ul>
  );
}

/** Velger treningssted, for godt eller bare for i dag. */
export function PlaceSheet({ places, current, temporary, onClose }: { places: Location[]; current: string; temporary: boolean; onClose: () => void }) {
  const [onlyToday, setOnlyToday] = useState(temporary);
  return (
    <Sheet title="Hvor trener du?" onClose={onClose}>
      <Switch checked={onlyToday} onChange={(on) => { setOnlyToday(on); if (!on && temporary) void setLocation(current, false); }}>
        Bare i dag<span class="sub">I morgen vises det vanlige stedet igjen</span>
      </Switch>
      <PlaceList places={places} current={current} onPick={async (id) => { if (id !== current) await setLocation(id, onlyToday); onClose(); }} />
    </Sheet>
  );
}

export function PlaceButton({ name, onClick }: { name: string; onClick: () => void }) {
  return <button class="pill" aria-label={`Treningssted: ${name}. Bytt`} onClick={onClick}>{name}<Icon name="ned" small /></button>;
}
