import { liveQuery } from 'dexie';
import { useEffect, useState } from 'preact/hooks';

/** Leser fra databasen og oppdaterer skjermen når dataene endres. */
export function useLive<T>(query: () => Promise<T>, deps: unknown[]): T | undefined {
  const [value, setValue] = useState<T>();
  useEffect(() => {
    const sub = liveQuery(query).subscribe({ next: setValue, error: (e) => console.error(e) });
    return () => sub.unsubscribe();
  }, deps);
  return value;
}

const read = () => location.hash.replace(/^#\/?/, '') || 'idag';

export function useRoute(): string {
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const f = () => { setRoute(read()); scrollTo(0, 0); };
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);
  return route;
}

export function go(route: string, replace = false): void {
  if (replace) location.replace(`#/${route}`);
  else location.hash = `/${route}`;
}
