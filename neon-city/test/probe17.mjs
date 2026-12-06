import { launchGame, shutdown, shotPath } from './cdp.mjs';
const g = await launchGame({});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  await g.eval(`G.newGame()`);
  await sleep(2000);
  await g.eval(`(() => { E.player.pos[0] = 428; E.player.pos[2] = -96; E.player.pos[1] = 2.75; G.cam.yaw = Math.PI / 2; G.cam.pitch = 0.9; })()`);
  await sleep(700);
  console.log('standing at:', await g.eval(`JSON.stringify([E.player.pos[0], E.player.pos[1], E.player.pos[2]])`));
  await g.shot(shotPath('p4-wheel-up.png'));
  console.log('wheel static check:', await g.eval(`City.statics.filter(s => Math.abs(s.z + 96) < 1 && s.y > 2 && s.y < 3).length`));
} finally { await shutdown(g); }
