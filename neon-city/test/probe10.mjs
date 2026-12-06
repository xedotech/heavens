import { launchGame, shutdown } from './cdp.mjs';
const g = await launchGame({});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  await g.eval(`G.newGame()`);
  await sleep(1500);
  // mimic pass1: walk, car, exit, then fire
  await g.eval(`document.getElementById('btnNew').click()`);
  await sleep(2000);
  await g.eval(`G.cheat('god'); G.cheat('guns'); E.player.cur = 'pistol';`);
  await sleep(200);
  await g.c.key('KeyF', 'keyDown');
  await sleep(80);
  const during = await g.eval(`JSON.stringify({ F: !!G.keys['KeyF'], state: G.state, inCar: !!E.player.inCar, dead: !!E.player.dead, qc: !!G._qcOpen })`);
  await g.c.key('KeyF', 'keyUp');
  await sleep(300);
  console.log('during:', during);
  console.log('after:', await g.eval(`JSON.stringify({ shots: E.stats.shots|0, mag: E.player.weapons.pistol.mag, inpFire: !!G.inp.fire })`));
} finally { await shutdown(g); }
