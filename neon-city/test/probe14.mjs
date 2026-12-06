import { launchGame, shutdown, shotPath } from './cdp.mjs';
const g = await launchGame({});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  await g.eval(`G.newGame()`);
  await sleep(2000);
  console.log('landmark:', await g.eval(`JSON.stringify(City.landmark)`));
  // stand 25m from the wheel
  await g.eval(`(() => { const w = City.landmark.wheel; E.player.pos[0] = w.x - 18; E.player.pos[2] = w.z + 18; E.player.pos[1] = 0.1;
    G.cam.yaw = Math.atan2(w.x - E.player.pos[0], -(w.z - E.player.pos[2])); G.cam.pitch = 0.5; })()`);
  await sleep(700);
  await g.shot(shotPath('z4-wheel-close.png'));
  console.log('dynN:', await g.eval(`Renderer._dynN`));
} finally { await shutdown(g); }
