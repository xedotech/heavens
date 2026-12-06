import { launchGame, shutdown, shotPath } from './cdp.mjs';
const g = await launchGame({});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  await g.eval(`G.newGame()`);
  await sleep(2000);
  // ped close-up, day
  await g.eval(`(() => { const p = E.player.pos;
    const h = E.spawnPed(p[0] + 3.2, p[2] + 4.0, 'ped');
    h.state = 'idle'; h.chatWith = null; h.x = h.pos[0]; h.z = h.pos[2];
    G.cam.yaw = Math.atan2(-3.2, -4.0); G.cam.pitch = -0.06; E.timeH = 12; })()`);
  await sleep(900);
  await g.shot(shotPath('c1-ped.png'));
  // player self view: mirror-style — place ped-like camera in front of player
  await g.eval(`(() => { G.cam.yaw = Math.PI; G.cam.pitch = -0.04; })();
    (() => { if (G.cam.dist !== undefined) G.cam.dist = 3; })()`);
  await sleep(800);
  await g.shot(shotPath('c2-player.png'));
  console.log('err:', await g.errors());
} finally { await shutdown(g); }
