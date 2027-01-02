import { render } from 'preact';
import { App } from './app';
import { loadArt } from './components/ExerciseArt';
import { ensureSeed } from './db/seed';
import { syncPaths } from './db/paths';
import { purgeDiscarded } from './db/sessions';
import '@fontsource-variable/figtree/index.css';
import './styles.css';
import './figure.css';

const root = document.getElementById('app')!;
ensureSeed().then(purgeDiscarded).then(() => syncPaths().catch((e: unknown) => console.error(e))).then(
  () => {
    render(<App />, root);
    setTimeout(() => void loadArt(), 1500);
  },
  (e: unknown) => {
    console.error(e);
    render(
      <main>
        <h1>Appen kunne ikke åpne lagringen</h1>
        <p>Treningsdataene er ikke slettet. Lukk appen helt og åpne den igjen. Virker det fortsatt ikke, kontroller at telefonen har ledig plass og at du ikke bruker privat fane.</p>
        <button onClick={() => location.reload()}>Prøv igjen</button>
      </main>, root);
  },
);
// Ber nettleseren om å ikke rydde bort treningsdata når telefonen har lite plass.
void navigator.storage?.persist?.();
