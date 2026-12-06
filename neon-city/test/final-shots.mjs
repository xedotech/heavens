import { launchGame, shutdown, shotPath } from './cdp.mjs';
const g = await launchGame({});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  await g.eval(`G.newGame()`);
  await sleep(2500);
  // third-person on the beach, wheel + ocean behind, golden hour
  await g.eval(`E.timeH = 17.8; (() => { E.player.pos[0] = 391; E.player.pos[2] = -96; E.player.pos[1] = 2.75;
    const w = City.landmark.wheel; const dx = w.x - E.player.pos[0], dz = w.z - E.player.pos[2];
    G.cam.yaw = Math.atan2(-dx, -dz); G.cam.pitch = 0.05; })()`);
  await sleep(900);
  await g.shot(shotPath('f1-thirdperson.png'));
  // driving with the car visible
  await g.eval(`(() => { const r = {}; City.randomRoadPos(r); const c = E.spawnCar('sport', r.x, r.z, 0, 'parked');
    c.driver = null; c.color = [0.85, 0.15, 0.2];
    E.player.pos[0] = c.pos[0] + 2.2; E.player.pos[2] = c.pos[2]; E.player.inCar = null; E.player.enterCd = 0; })()`);
  await sleep(400);
  await g.press('KeyE', 150);
  await sleep(500);
  await g.c.key('KeyW', 'keyDown');
  await sleep(2200);
  await g.shot(shotPath('f2-driving.png'));
  await g.c.key('KeyW', 'keyUp');
  console.log('err:', await g.errors());
} finally { await shutdown(g); }
