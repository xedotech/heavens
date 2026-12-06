import { launchGame, shutdown, shotPath } from './cdp.mjs';
const g = await launchGame({});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  await g.eval(`G.newGame()`);
  await sleep(2000);
  await g.eval(`(() => { const s = City.specials.apartment; E.player.pos[0] = s.door[0]; E.player.pos[2] = s.door[1] - 12; E.player.pos[1] = 0.1;
    G.cam.yaw = Math.atan2(0, 12); G.cam.pitch = -0.18; })()`);
  await sleep(800);
  await g.shot(shotPath('t1-sign-day.png'));
  console.log('err:', await g.errors());
} finally { await shutdown(g); }
