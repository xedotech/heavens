import { launchGame, shutdown, shotPath } from './cdp.mjs';
const g = await launchGame({});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  await g.eval(`G.newGame()`);
  await sleep(2000);
  // stand ON the pier deck mid-way, look east at the wheel
  await g.eval(`(() => { E.player.pos[0] = 398; E.player.pos[1] = 2.75; E.player.pos[2] = -80;
    const w = City.landmark.wheel; G.cam.yaw = Math.atan2(w.x - 398, 0); G.cam.pitch = 0.35; })()`);
  await sleep(700);
  console.log('on deck y:', await g.eval(`E.player.pos[1].toFixed(2)`));
  await g.shot(shotPath('z5-wheel-deck.png'));
} finally { await shutdown(g); }
