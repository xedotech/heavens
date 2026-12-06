import { launchGame, shutdown } from './cdp.mjs';
const g = await launchGame({ url: 'http://localhost:8077/index.html?selftest=1' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  await g.eval(`G.newGame()`);
  await sleep(1000);
  console.log(await g.eval(`(() => {
    const m = Story.marker(); E.player.pos[0] = m.x + 1; E.player.pos[2] = m.z + 1;
    const d = City.doorPos('apartment');
    return JSON.stringify({ marker: [m.x, m.z], door: [d[0], d[1]], dist: +V.distXZ(E.player.pos, d).toFixed(2), inCar: !!E.player.inCar });
  })()`));
} finally { await shutdown(g); }
