import { launchGame, shutdown } from './cdp.mjs';
const g = await launchGame({});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  await g.eval(`G.newGame()`);
  await sleep(1000);
  console.log(await g.eval(`(() => {
    const d = City.doorPos('apartment');
    E.player.pos[0] = d[0] + 1; E.player.pos[2] = d[2] + 1;
    return JSON.stringify({ door: [d[0], d[1], d[2]], dist: +V.distXZ(E.player.pos, d).toFixed(2), pre: Story.tryStartPrecheck() });
  })()`));
} finally { await shutdown(g); }
