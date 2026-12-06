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
  // apartment sign from across the street
  await g.eval(`(() => { const s = City.specials.apartment; E.player.pos[0] = s.door[0]; E.player.pos[2] = s.door[1] - 12; E.player.pos[1] = 0.1; ((${lookAt})(s.door[0], s.z, 6)); })()`);
  await sleep(700);
  await g.shot(shotPath('z1-sign.png'));
  // wheel from sand
  await g.eval(`(() => { E.player.pos[0] = 388; E.player.pos[2] = -20; E.player.pos[1] = 0.1; ((${lookAt})(City.landmark.wheel.x, City.landmark.wheel.z, City.landmark.wheel.y)); })()`);
  await sleep(800);
  await g.shot(shotPath('z2-wheel.png'));
  // night club sign (CLUB VOLT)
  await g.eval(`E.timeH = 21; (() => { const s = City.specials.club; E.player.pos[0] = s.door[0]; E.player.pos[2] = s.door[1] - 12; E.player.pos[1] = 0.1; ((${lookAt})(s.door[0], s.z, 6)); })()`);
  await sleep(900);
  await g.shot(shotPath('z3-nightsign.png'));
  console.log('err:', await g.errors());
} finally { await shutdown(g); }
