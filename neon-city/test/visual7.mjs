import { launchGame, shutdown, shotPath } from './cdp.mjs';
const g = await launchGame({});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  await g.eval(`G.newGame()`);
  await sleep(2000);
  // facts first
  console.log('isWater(430,-96):', await g.eval(`City.isWater(430, -96)`));
  console.log('isWater(424,-96):', await g.eval(`City.isWater(424, -96)`));
  console.log('topAt deck:', await g.eval(`City.topAt(410, -96, 3.3)`));
  // stand on warehouse roof overlooking the pier corridor
  await g.eval(`(() => { E.player.pos[0] = 398; E.player.pos[2] = -80; E.player.pos[1] = 6.4; })();
  setTimeout(() => {}, 0)`);
  await sleep(400);
  await g.eval(`(() => { const w = City.landmark.wheel; const dx = w.x - E.player.pos[0], dz = w.z - E.player.pos[2];
    G.cam.yaw = Math.atan2(dx, -dz); G.cam.pitch = 0.42; })()`);
  await sleep(600);
  console.log('roof y:', await g.eval(`E.player.pos[1].toFixed(2)`));
  await g.shot(shotPath('p3-overlook.png'));
} finally { await shutdown(g); }
