// Vitest feiler på Windows når mappen åpnes som «c:\» med liten bokstav, slik VS Code ofte gjør.
// Derfor startes testene alltid fra den nøyaktige mappebanen.
import { spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';

const cwd = realpathSync.native(process.cwd()).replace(/^[a-z]:/, (d) => d.toUpperCase());
const r = spawnSync(process.execPath, ['node_modules/vitest/vitest.mjs', 'run', ...process.argv.slice(2)], { cwd, stdio: 'inherit' });
process.exit(r.status ?? 1);
