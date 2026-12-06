import { launchGame, shutdown, shotPath } from './cdp.mjs';
const g = await launchGame({});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  await g.eval(`G.newGame()`);
  await sleep(2000);
  await g.eval(`E.timeH = 20.8`);
  // roof vantage confirmed by topAt earlier
  await g.eval(`(() => { E.player.pos[0] = 398; E.player.pos[2] = -80; E.player.pos[1] = 6.3;
    E.player.vel[0] = E.player.vel[1] = E.player.vel[2] = 0; })()`);
  await sleep(500);
  await g.eval(`(() => { const w = City.landmark.wheel; const dx = w.x - E.player.pos[0], dz = w.z - E.player.pos[2], dy = w.y - (E.player.pos[1] + 1.6);
    G.cam.yaw = Math.atan2(dx, -dz); G.cam.pitch = Math.atan2(dy, Math.hypot(dx, dz)); })()`);
  await sleep(700);
  console.log('pos at shot:', await g.eval(`JSON.stringify(E.player.pos.map(v => +v.toFixed(1)))`));
  console.log('cam:', await g.eval(`JSON.stringify([G.cam.yaw.toFixed(2), G.cam.pitch.toFixed(2)])`));
  await g.shot(shotPath('r2-wheel-roof.png'));
} finally { await shutdown(g); }
