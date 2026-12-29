import { useEffect } from 'preact/hooks';
import { useLive, useRoute } from './components/hooks';
import { db } from './db/db';
import { Idag } from './screens/idag/Idag';

const TABS = [
  { route: 'idag', name: 'I dag', path: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z' },
  { route: 'program', name: 'Program', path: 'M5 6h14M5 12h14M5 18h9' },
  { route: 'fremgang', name: 'Fremgang', path: 'M5 20v-6M12 20V10M19 20V4' },
  { route: 'mer', name: 'Mer', path: 'M5 12h.01M12 12h.01M19 12h.01' },
];

export function App() {
  const route = useRoute();
  const settings = useLive(() => db.settings.get('app'), []);
  useEffect(() => { if (settings) document.documentElement.dataset.theme = settings.theme; }, [settings?.theme]);
  return (
    <>
      <Idag />
      <nav class="tabs" aria-label="Hovedmeny">
        {TABS.map((t) => (
          <a key={t.route} href={`#/${t.route}`} aria-current={route === t.route ? 'page' : undefined}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={t.path} /></svg>{t.name}
          </a>
        ))}
      </nav>
    </>
  );
}
