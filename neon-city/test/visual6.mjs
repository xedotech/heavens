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
  // pier approach: on the beach road looking east at the pier + wheel
  await g.eval(`(() => { E.player.pos[0] = 340; E.player.pos[2] = -96; E.player.pos[1] = 0.1; ((${lookAt})(424, -96, 14)); })()`);
  await sleep(800);
  await g.shot(shotPath('p1-pier.png'));
  // on the deck under the wheel
  await g.eval(`(() => { E.player.pos[0] = 400; E.player.pos[2] = -96; E.player.pos[1] = 2.8; ((${lookAt})(424, -96, 14)); })()`);
  await sleep(700);
  console.log('deck y:', await g.eval(`E.player.pos[1].toFixed(2)`));
  await g.shot(shotPath('p2-wheel.png'));
  console.log('err:', await g.errors());
} finally { await shutdown(g); }
