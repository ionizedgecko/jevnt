import { useEffect } from 'preact/hooks';
import { useLive, useRoute } from './components/hooks';
import { RestElsewhere } from './components/RestBar';
import { unlockAudio } from './components/signal';
import { Icon } from './components/Icon';
import { UndoDiscard } from './components/UndoDiscard';
import { UpdateBanner } from './components/UpdateBanner';
import { db } from './db/db';
import { Claude } from './screens/claude/Claude';
import { Eksport } from './screens/eksport/Eksport';
import { Fremgang } from './screens/fremgang/Fremgang';
import { Ovelse } from './screens/fremgang/Ovelse';
import { Gjennomgang } from './screens/gjennomgang/Gjennomgang';
import { Klargjor } from './screens/klargjor/Klargjor';
import { Idag } from './screens/idag/Idag';
import { Kondisjon } from './screens/kondisjon/Kondisjon';
import { Mer } from './screens/mer/Mer';
import { Okt } from './screens/okt/Okt';
import { Oppsett } from './screens/oppsett/Oppsett';
import { Oppsummering } from './screens/oppsummering/Oppsummering';
import { Rediger } from './screens/rediger/Rediger';
import { Program } from './screens/program/Program';
import { Trinn } from './screens/trinn/Trinn';
import { Tilgang } from './screens/tilgang/Tilgang';
import { Utstyr } from './screens/utstyr/Utstyr';

const TABS = [
  { route: 'idag', name: 'I dag', icon: 'hjem' },
  { route: 'program', name: 'Program', icon: 'liste' },
  { route: 'fremgang', name: 'Fremgang', icon: 'stolper' },
  { route: 'mer', name: 'Mer', icon: 'prikker' },
] as const;

function Screen({ name, id }: { name: string; id?: string }) {
  switch (name) {
    case 'okt': return <Okt back={id === 'ovelse'} />;
    case 'oppsummering': return <Oppsummering id={id ?? ''} fromHistory={false} />;
    case 'historikk': return <Oppsummering id={id ?? ''} fromHistory />;
    case 'rediger': return <Rediger key={id} id={id ?? ''} />;
    case 'claude': return <Claude key={id} exerciseId={id?.startsWith('_') ? null : id ?? null} start={id === '_program' ? 'program' : null} />;
    case 'gjennomgang': return <Gjennomgang key={id} number={Number(id)} />;
    case 'klargjor': return <Klargjor key={id} id={id ?? ''} />;
    case 'kondisjon': return <Kondisjon />;
    case 'program': return <Program />;
    case 'trinn': return <Trinn key={id} id={id} />;
    case 'fremgang': return <Fremgang />;
    case 'ovelse': return <Ovelse key={id} id={id ?? ''} />;
    case 'mer': return <Mer />;
    case 'oppsett': return <Oppsett step={id} />;
    case 'tilgang': return <Tilgang key={id} start={id === 'ny'} />;
    case 'utstyr': return <Utstyr key={id} swap={id} />;
    case 'eksport': return <Eksport />;
    default: return <Idag />;
  }
}

export function App() {
  const [name = 'idag', id] = useRoute().split('/');
  const settings = useLive(() => db.settings.get('app'), []);
  // Oppsettet åpnes av seg selv bare i en helt ny app, og bare når appen startes.
  const fresh = useLive(async () => (await db.settings.get('app'))?.setup === 'ny' && !(await db.sessions.count()), []);
  const start = !location.hash.replace(/^#\/?/, ''), setup = name === 'oppsett' || (start && fresh === true);
  useEffect(() => { 
    if (!settings) return;
    document.documentElement.dataset.theme = settings.theme;
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', settings.theme === 'lys' ? '#f4f8f5' : '#0e1512');
  }, [settings?.theme]);
  // Nettleseren gir bare lov til lyd etter et trykk. Da virker signalet også når appen nettopp er åpnet igjen.
  useEffect(() => { addEventListener('click', unlockAudio, true); return () => removeEventListener('click', unlockAudio, true); }, []);
  const inSession = name === 'okt';
  const tab = name === 'historikk' || name === 'ovelse' || name === 'rediger' || name === 'gjennomgang' ? 'fremgang' : name === 'eksport' || name === 'utstyr' || name === 'tilgang' ? 'mer' : name === 'oppsummering' || name === 'kondisjon' || name === 'claude' || name === 'klargjor' ? 'idag' : name === 'trinn' ? 'program' : name;
  return (
    <>
      <UpdateBanner hidden={inSession} />
      {start && fresh === undefined ? <main /> : <Screen name={setup ? 'oppsett' : name} id={id} />}
      {!inSession && <RestElsewhere />}
      <UndoDiscard hidden={inSession} />
      {!inSession && !setup && (
        <nav class="tabs" aria-label="Hovedmeny">
          {TABS.map((t) => (
            <a key={t.route} href={`#/${t.route}`} aria-current={tab === t.route ? 'page' : undefined}>
              <Icon name={t.icon} />{t.name}
            </a>
          ))}
        </nav>
      )}
    </>
  );
}
