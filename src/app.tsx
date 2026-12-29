import { useEffect } from 'preact/hooks';
import { useLive, useRoute } from './components/hooks';
import { UpdateBanner } from './components/UpdateBanner';
import { db } from './db/db';
import { Fremgang } from './screens/fremgang/Fremgang';
import { Idag } from './screens/idag/Idag';
import { Mer } from './screens/mer/Mer';
import { Okt } from './screens/okt/Okt';
import { Oppsummering } from './screens/oppsummering/Oppsummering';
import { Program } from './screens/program/Program';

const TABS = [
  { route: 'idag', name: 'I dag', path: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z' },
  { route: 'program', name: 'Program', path: 'M5 6h14M5 12h14M5 18h9' },
  { route: 'fremgang', name: 'Fremgang', path: 'M5 20v-6M12 20V10M19 20V4' },
  { route: 'mer', name: 'Mer', path: 'M5 12h.01M12 12h.01M19 12h.01' },
];

function Screen({ name, id }: { name: string; id?: string }) {
  switch (name) {
    case 'okt': return <Okt />;
    case 'oppsummering': return <Oppsummering id={id ?? ''} fromHistory={false} />;
    case 'historikk': return <Oppsummering id={id ?? ''} fromHistory />;
    case 'program': return <Program />;
    case 'fremgang': return <Fremgang />;
    case 'mer': return <Mer />;
    default: return <Idag />;
  }
}

export function App() {
  const [name = 'idag', id] = useRoute().split('/');
  const settings = useLive(() => db.settings.get('app'), []);
  useEffect(() => { if (settings) document.documentElement.dataset.theme = settings.theme; }, [settings?.theme]);
  const inSession = name === 'okt';
  const tab = name === 'historikk' ? 'fremgang' : name === 'oppsummering' ? 'idag' : name;
  return (
    <>
      <UpdateBanner hidden={inSession} />
      <Screen name={name} id={id} />
      {!inSession && (
        <nav class="tabs" aria-label="Hovedmeny">
          {TABS.map((t) => (
            <a key={t.route} href={`#/${t.route}`} aria-current={tab === t.route ? 'page' : undefined}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d={t.path} /></svg>{t.name}
            </a>
          ))}
        </nav>
      )}
    </>
  );
}
