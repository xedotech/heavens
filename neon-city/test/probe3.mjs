import { launchGame, shutdown } from './cdp.mjs';
const g = await launchGame({});
try {
  await g.eval(`G.newGame()`);
  await new Promise((r) => setTimeout(r, 2000));
  console.log('probe:', await g.eval(`(() => {
    const w = {}; City.randomSidewalkPos(w);
    const pl = E.player;
    const d = Math.hypot(pl.pos[0] - w.x, pl.pos[2] - w.z);
    const dens = E.density(); const perf = G.perfLevel;
    const wantPeds = Math.floor(90 * dens * (perf || 1));
    // try a direct spawn
    let err = ''; let spawned = -1;
    try { const h = E.spawnPed(w.x, w.z, 'ped'); spawned = h ? E.peds.length : -1; } catch (e) { err = e.message; }
    return JSON.stringify({ w: [w.x|0, w.z|0], player: [pl.pos[0]|0, pl.pos[2]|0], d: d|0, dens, perf, wantPeds, pedsLen: E.peds.length, spawned, err });
  })()`));
} finally { await shutdown(g); }
