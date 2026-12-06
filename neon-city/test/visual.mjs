import { launchGame, shutdown, shotPath } from './cdp.mjs';
const g = await launchGame({});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  await g.eval(`G.newGame()`);
  await sleep(2500);
  // face the apartment special front-on from the south sidewalk
  await g.eval(`(() => { const s = City.specials.apartment;
    E.player.pos[0] = s.door[0]; E.player.pos[2] = s.door[1] - 14; G.cam.yaw = Math.PI; G.cam.pitch = 0.05; })()`);
  await sleep(700);
  await g.shot(shotPath('v1-apartment.png'));
  // shard close-up
  await g.eval(`(() => { const sh = City.shards.find(s => !s.taken);
    E.player.pos[0] = sh.x; E.player.pos[2] = sh.z - 6; G.cam.yaw = Math.PI; G.cam.pitch = 0.1; })()`);
  await sleep(700);
  await g.shot(shotPath('v2-shard.png'));
  // docks water edge
  await g.eval(`(() => { E.player.pos[0] = City.HALF - 20; E.player.pos[2] = 0; G.cam.yaw = -Math.PI / 2; G.cam.pitch = 0.15; })()`);
  await sleep(700);
  await g.shot(shotPath('v3-docks.png'));
  // downtown skyline at dusk for the money shot
  await g.eval(`E.timeH = 19.2; (() => { const c = (City.N - 1) / 2 * City.CELL - City.HALF;
    E.player.pos[0] = c; E.player.pos[2] = c - City.HALF + 40; G.cam.yaw = Math.PI / 2; G.cam.pitch = 0.18; })()`);
  await sleep(900);
  await g.shot(shotPath('v4-dusk.png'));
  console.log('done, err:', await g.errors());
} finally { await shutdown(g); }
