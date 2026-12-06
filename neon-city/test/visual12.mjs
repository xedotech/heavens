import { launchGame, shutdown, shotPath } from './cdp.mjs';
const g = await launchGame({});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const lookAt = `((tx, tz, ty) => {
  const dx = tx - E.player.pos[0], dz = tz - E.player.pos[2];
  G.cam.yaw = Math.atan2(dx, -dz) + Math.PI;
  G.cam.pitch = -Math.atan2((ty || 4) - (E.player.pos[1] + 1.6), Math.hypot(dx, dz));
})`;
try {
  await g.eval(`G.newGame()`);
  await sleep(2000);
  await g.eval(`E.timeH = 20.8; (() => { E.player.pos[0] = 391; E.player.pos[2] = -96; E.player.pos[1] = 2.75; E.player.vel[1] = 0; })()`);
  await g.eval(`((${lookAt})(424, -96, 14))`);
  await sleep(1100);
  await g.shot(shotPath('s1-wheel-true.png'));
  // sign check with correct aim: club at night
  await g.eval(`E.timeH = 21.2; (() => { const s = City.specials.club; E.player.pos[0] = s.door[0]; E.player.pos[2] = s.door[1] - 12; E.player.pos[1] = 0.1; })()`);
  await g.eval(`((${lookAt})(City.specials.club.x, City.specials.club.door[1], 7))`);
  await sleep(900);
  await g.shot(shotPath('s2-club-sign.png'));
  console.log('err:', await g.errors());
} finally { await shutdown(g); }
