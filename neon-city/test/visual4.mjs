import { launchGame, shutdown, shotPath } from './cdp.mjs';
const g = await launchGame({});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const lookAt = `((tx, tz, ty) => {
  const dx = tx - E.player.pos[0], dz = tz - E.player.pos[2];
  G.cam.yaw = Math.atan2(dx, -dz);
  G.cam.pitch = Math.atan2((ty || 4) - (E.player.pos[1] + 1.6), Math.hypot(dx, dz));
})`;
try {
  await g.eval(`G.newGame()`);
  await sleep(2000);
  // wheel: stand on sand at (388, -20), look at wheel hub
  await g.eval(`(() => { E.player.pos[0] = 388; E.player.pos[2] = -20; E.player.pos[1] = 0.1; })()`);
  await g.eval(`((${lookAt})(City.landmark.wheel.x, City.landmark.wheel.z, City.landmark.wheel.y))`);
  await sleep(800);
  await g.shot(shotPath('y1-wheel.png'));
  // downtown: stand at road intersection (0, -352), look at obelisk
  await g.eval(`(() => { E.player.pos[0] = 0; E.player.pos[2] = -352; E.player.pos[1] = 0.1; })()`);
  await g.eval(`((${lookAt})(City.landmark.obelisk.x, City.landmark.obelisk.z, 30))`);
  await sleep(800);
  await g.shot(shotPath('y2-downtown.png'));
  console.log('err:', await g.errors());
} finally { await shutdown(g); }
