import { launchGame, shutdown, shotPath } from './cdp.mjs';
const g = await launchGame({});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  await g.eval(`G.newGame()`);
  await sleep(2000);
  // pier + wheel close: stand on sand 40m south of pier, look NE at it
  await g.eval(`(() => { E.player.pos[0] = City.HALF - 10; E.player.pos[2] = -120; G.cam.yaw = -Math.PI / 2 + 0.5; G.cam.pitch = 0.18; })()`);
  await sleep(800);
  await g.shot(shotPath('x1-wheel.png'));
  // downtown skyline: south edge looking north at center
  await g.eval(`(() => { E.player.pos[0] = 0; E.player.pos[2] = -City.HALF + 24; G.cam.yaw = Math.PI; G.cam.pitch = 0.3; })()`);
  await sleep(800);
  await g.shot(shotPath('x2-downtown.png'));
  console.log('aimDir check:', await g.eval(`JSON.stringify(G.aimDir())`));
  console.log('err:', await g.errors());
} finally { await shutdown(g); }
