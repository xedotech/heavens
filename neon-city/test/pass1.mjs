// Browser test pass 1: boot, title, new game, walk, drive, shoot.
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { launchGame, shutdown } from './cdp.mjs';

const SHOTS = fileURLToPath(new URL('./shots/', import.meta.url));
mkdirSync(SHOTS, { recursive: true });
const log = (...a) => console.log('[pass1]', ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const g = await launchGame({ soft: process.env.SOFT === '1' });
log('webgl2 available:', g.webgl);
const P = (n) => SHOTS + n;
let fails = 0;
const check = (name, ok, detail = '') => { log(`${ok ? 'PASS' : 'FAIL'} — ${name}`, detail); if (!ok) fails++; };

try {
  check('boot reaches title', await g.eval(`G.state`) === 'title', await g.eval(`G.state`));
  await g.shot(P('01-title.png'));

  // 2. new game
  await g.eval(`document.getElementById('btnNew').click()`);
  await g.waitFor(`G.state === 'play'`, 8000);
  check('new game enters play', true);
  let st = await g.state();
  log('spawn state:', st);
  check('player hp 100', (JSON.parse(st).hp) === 100, st);
  check('cash 350', JSON.parse(st).cash === 350);
  await g.shot(P('02-spawn.png'));

  // 2b. let the population trickle fill (2/frame), then sample
  await sleep(8000);
  st = await g.state();
  log('settled state:', st);
  check('peds populated', JSON.parse(st).peds >= 30, 'peds=' + JSON.parse(st).peds);
  check('cars populated', JSON.parse(st).cars >= 10, 'cars=' + JSON.parse(st).cars);
  await g.shot(P('02b-crowd.png'));

  // 3. walk forward 2s, verify displacement
  const p0 = await g.eval(`[E.player.pos[0], E.player.pos[2]]`);
  await g.eval(`G.cam.yaw += 1.2;`);
  await g.c.key('KeyW', 'keyDown');
  await sleep(2000);
  await g.c.key('KeyW', 'keyUp');
  const p1 = await g.eval(`[E.player.pos[0], E.player.pos[2]]`);
  const dWalk = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
  check('walking displaces player', dWalk > 2, `moved ${dWalk.toFixed(1)}m`);
  await g.shot(P('03-walk.png'));

  // 4. jack a car placed on an open road facing down the lane (deterministic:
  //    clear nearby traffic so nothing runs the player over or pushes them away)
  const carInfo = await g.eval(`(() => { const r = {};
    City.randomRoadPos(r);
    const yaw = r.axis === 0 ? (r.dir > 0 ? Math.PI / 2 : -Math.PI / 2) : (r.dir > 0 ? Math.PI : 0);
    const c = E.spawnCar('sedan', r.x, r.z, yaw, 'parked');
    c.driver = null; c.vel[0] = 0; c.vel[2] = 0;
    for (let i = E.cars.length - 1; i >= 0; i--) { const t = E.cars[i];
      if (t !== c && t.mode === 'traffic' && V.distXZ(t.pos, c.pos) < 60) E.cars.splice(i, 1); }
    E.player.pos[0] = c.pos[0] + 2.5; E.player.pos[1] = 0; E.player.pos[2] = c.pos[2];
    E.player.inCar = null; E.player.enterCd = 0; return c.type; })()`);
  await sleep(300);
  await g.press('KeyE', 150);
  await sleep(600);
  const inCar = await g.eval(`!!E.player.inCar`);
  check('vehicle jacked', inCar, 'car=' + carInfo + ' hp=' + await g.eval(`E.player.hp|0`));
  await g.shot(P('04-car.png'));

  // 5. drive 3s, verify speed + displacement
  const c0 = await g.eval(`[E.player.inCar ? E.player.inCar.pos[0] : -1, E.player.inCar ? E.player.inCar.pos[2] : -1]`);
  await g.c.key('KeyW', 'keyDown');
  await sleep(3000);
  const spd = await g.eval(`E.player.inCar ? Math.hypot(E.player.inCar.vel[0], E.player.inCar.vel[2])|0 : -1`);
  await g.c.key('KeyW', 'keyUp');
  const c1 = await g.eval(`[E.player.inCar ? E.player.inCar.pos[0] : -1, E.player.inCar ? E.player.inCar.pos[2] : -1]`);
  const dDrive = Math.hypot(c1[0] - c0[0], c1[1] - c0[1]);
  check('car accelerates', spd > 8, `spd=${spd}`);
  check('car displaces', dDrive > 10, `moved ${dDrive.toFixed(1)}m`);
  await g.shot(P('05-drive.png'));

  // 6. brake to a stop, then exit car
  await g.c.key('KeyS', 'keyDown');
  await sleep(1800);
  await g.c.key('KeyS', 'keyUp');
  await g.press('KeyE', 150);
  await sleep(600);
  check('exited car', await g.eval(`!E.player.inCar`), 'spd=' + await g.eval(`E.player.inCar ? Math.hypot(E.player.inCar.vel[0], E.player.inCar.vel[2])|0 : 0`));

  // 7. grant arsenal (god mode: the road is shared with traffic), fire at a spawned target ped
  await g.eval(`G.cheat('god'); G.cheat('guns'); E.player.cur = 'pistol';`);
  let fired = false;
  for (let attempt = 0; attempt < 3 && !fired; attempt++) {
    // headless quirk: the page can lose focus and auto-pause; resume and retry
    await g.eval(`if (G.state === 'pause') G.setState('play');`);
    const s0 = await g.eval(`E.stats.shots|0`);
    await g.press('KeyF', 200);
    await sleep(400);
    const s1 = await g.eval(`E.stats.shots|0`);
    fired = s1 > s0;
    if (!fired) log(`fire attempt ${attempt + 1} failed (state=${await g.eval(`G.state`)})`);
  }
  check('gun fires', fired);
  await g.shot(P('06-fire.png'));

  // console + trap errors
  const trap = (await g.errors()).trim();
  log('errtrap:', trap || '(empty)');
  check('no page errors', !trap, trap.split('\n')[0]);
  const realErrs = g.c.console.filter((e) => !e.includes('pointer lock') && !e.includes('WrongDocument'));
  check('no console errors', realErrs.length === 0, realErrs[0] || 'clean');
  const fps = await g.eval(`G._fps.length ? Math.round(G._fps.reduce((a,b)=>a+b,0)/G._fps.length) : 0`);
  log('headless fps (software-renderer baseline):', fps);
  check('headless fps >= 15', fps >= 15, 'fps=' + fps);
} finally {
  await shutdown(g);
}
log(fails === 0 ? 'ALL PASS' : `${fails} FAILURES`);
process.exit(fails === 0 ? 0 : 1);
