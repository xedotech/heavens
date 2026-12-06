import { launchGame, shutdown } from './cdp.mjs';
const g = await launchGame({});
try {
  await g.eval(`G.newGame()`);
  await new Promise((r) => setTimeout(r, 1000));
  console.log('replica:', await g.eval(`(() => {
    const pl = E.player; const wantPeds = Math.floor(90 * E.density() * (G.perfLevel || 1));
    let spawns = 0, tries = 0, log = [];
    while (E._pedCount() < wantPeds && spawns < 2 && tries < 8) {
      tries++;
      const w = {};
      City.randomSidewalkPos(w);
      const d = V.distXZ(pl.pos, [w.x, w.z]);
      log.push([d | 0, w.x | 0, w.z | 0, pl.pos[0] | 0, pl.pos[2] | 0]);
      if (d > 70 && d < 140) { E.spawnPed(w.x, w.z, 'ped'); spawns++; }
    }
    return JSON.stringify({ wantPeds, pedCount: E._pedCount(), spawns, tries, log: log.slice(0, 5) });
  })()`));
} finally { await shutdown(g); }
