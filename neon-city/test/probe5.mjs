import { launchGame, shutdown } from './cdp.mjs';
const g = await launchGame({});
try {
  await g.eval(`G.newGame()`);
  await new Promise((r) => setTimeout(r, 1000));
  console.log('served _population head:', await g.eval(`String(E._population).slice(0, 400)`));
} finally { await shutdown(g); }
