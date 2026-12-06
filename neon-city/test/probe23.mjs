import { launchGame, shutdown } from './cdp.mjs';
const g = await launchGame({});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  await g.eval(`G.newGame()`);
  await sleep(2000);
  await g.eval(`(() => { const p = E.player.pos;
    window.__ped = E.spawnPed(p[0] + 3.2, p[2] + 4.0, 'ped');
    window.__ped.state = 'idle'; G.cam.yaw = Math.atan2(-3.2, -4.0); G.cam.pitch = -0.06; })()`);
  await sleep(900);
  console.log(await g.eval(`JSON.stringify({
    ped: window.__ped.pos.map(v => +v.toFixed(2)), pedState: window.__ped.state,
    player: E.player.pos.map(v => +v.toFixed(2)),
    camPos: Renderer.camPos.map(v => +v.toFixed(2)), camYaw: +G.cam.yaw.toFixed(2), camPitch: +G.cam.pitch.toFixed(2),
    dist: +Math.hypot(window.__ped.pos[0] - Renderer.camPos[0], window.__ped.pos[2] - Renderer.camPos[2]).toFixed(1),
    dynN: Renderer._dynN })`));
} finally { await shutdown(g); }
