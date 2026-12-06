import { launchGame, shutdown, shotPath } from './cdp.mjs';
const g = await launchGame({});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  await g.eval(`G.newGame()`);
  await sleep(2000);
  await g.eval(`E.timeH = 20.6; (() => { E.player.pos[0] = 388; E.player.pos[2] = -96; E.player.pos[1] = 2.75;
    G.cam.yaw = Math.PI / 2; G.cam.pitch = 0.3; })()`);
  await sleep(1100);
  await g.shot(shotPath('p5-wheel-dusk.png'));
  // also the full pier from the side at night, from the sand
  await g.eval(`(() => { E.player.pos[0] = 396; E.player.pos[2] = -60; E.player.pos[1] = 0.1;
    G.cam.yaw = Math.atan2(30, 40); G.cam.pitch = 0.12; })()`);
  await sleep(900);
  await g.shot(shotPath('p6-pier-night.png'));
  console.log('err:', await g.errors());
} finally { await shutdown(g); }
