import { launchGame, shutdown, shotPath } from './cdp.mjs';
const g = await launchGame({});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  await g.eval(`G.newGame()`);
  await sleep(2000);
  await g.eval(`E.timeH = 20.8; (() => { E.player.pos[0] = 391; E.player.pos[2] = -96; E.player.pos[1] = 2.75;
    G.cam.yaw = Math.PI / 2; G.cam.pitch = 0.22; })()`);
  await sleep(1100);
  await g.shot(shotPath('r1-wheel-hero.png'));
  console.log('err:', await g.errors());
} finally { await shutdown(g); }
