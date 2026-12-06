import { launchGame, shutdown, shotPath } from './cdp.mjs';
const g = await launchGame({});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  await g.eval(`G.newGame()`);
  await sleep(2000);
  // pier + ferris wheel from the beach
  await g.eval(`(() => { E.player.pos[0] = City.beachX - 30; E.player.pos[2] = -40; G.cam.yaw = -Math.PI / 2 - 0.4; G.cam.pitch = 0.12; })()`);
  await sleep(800);
  await g.shot(shotPath('w1-pier.png'));
  // downtown supertall skyline
  await g.eval(`(() => { E.player.pos[0] = -City.HALF + 30; E.player.pos[2] = (City.N / 2 | 0) * 0 + 40; G.cam.yaw = Math.PI / 2 - 0.2; G.cam.pitch = 0.28; })()`);
  await sleep(800);
  await g.shot(shotPath('w2-skyline.png'));
  // sign closeup (apartment)
  await g.eval(`(() => { const s = City.specials.apartment; E.player.pos[0] = s.door[0]; E.player.pos[2] = s.door[1] - 10; G.cam.yaw = Math.PI; G.cam.pitch = 0.32; })()`);
  await sleep(700);
  await g.shot(shotPath('w3-sign.png'));
  // docks containers + crane
  await g.eval(`(() => { const R = City._blockRect(City.N - 1, 3); E.player.pos[0] = (R.x0 + R.x1) / 2 - 20; E.player.pos[2] = (R.z0 + R.z1) / 2; G.cam.yaw = -Math.PI / 2; G.cam.pitch = 0.1; })()`);
  await sleep(700);
  await g.shot(shotPath('w4-docks.png'));
  // night city from park with pond
  await g.eval(`E.timeH = 21.5; (() => { const p = City.parkCenters[0]; E.player.pos[0] = p.x - 25; E.player.pos[2] = p.z - 18; G.cam.yaw = Math.PI / 2 + 0.5; G.cam.pitch = 0.06; })()`);
  await sleep(900);
  await g.shot(shotPath('w5-night.png'));
  console.log('err:', await g.errors());
} finally { await shutdown(g); }
