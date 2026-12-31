const PATHS = {
  lukk: 'M6 6l12 12M18 6L6 18', liste: 'M4 7h16M4 12h16M4 17h11', ned: 'M6 9l6 6 6-6', hoyre: 'M9 6l6 6-6 6', venstre: 'M15 6l-6 6 6 6', hake: 'M5 13l4.5 4.5L19 7',
  info: 'M12 3.5a8.5 8.5 0 1 0 0 17a8.5 8.5 0 0 0 0-17zM12 11.5v4.5M12 8h.01',
  hjem: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', stolper: 'M5 20v-6M12 20V10M19 20V4', prikker: 'M5 12h.01M12 12h.01M19 12h.01',
};

export function Icon({ name, small, class: extra = '' }: { name: keyof typeof PATHS; small?: boolean; class?: string }) {
  return <svg class={`i${small ? ' s' : ''}${name === 'prikker' ? ' dots' : ''} ${extra}`} viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>;
}
