import { launchGame, shutdown } from './cdp.mjs';
const g = await launchGame({});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  await g.eval(`G.newGame()`);
  await sleep(1200);
  await g.eval(`G.cheat('guns'); E.player.cur = 'pistol';`);
  // 1. is KeyF registered during hold?
  await g.c.key('KeyF', 'keyDown');
  await sleep(80);
  const during = await g.eval(`JSON.stringify({ F: !!G.keys['KeyF'], qc: !!G._qcOpen, state: G.state })`);
  // 2. latch check: hold F 1s, count shots
  await sleep(920);
  const s1 = await g.eval(`E.stats.shots|0`);
  await g.c.key('KeyF', 'keyUp');
  await sleep(300);
  const s2 = await g.eval(`JSON.stringify({shots: E.stats.shots|0, mag: E.player.weapons.pistol.mag, fire: !!G.inp.fire})`);
  console.log('during hold:', during);
  console.log('after 1s hold shots:', s1);
  console.log('after keyUp:', s2);
  // 3. compare with KeyW registration
  await g.c.key('KeyW', 'keyDown');
  await sleep(80);
  console.log('W during hold:', await g.eval(`JSON.stringify({ W: !!G.keys['KeyW'] })`));
  await g.c.key('KeyW', 'keyUp');
} finally { await shutdown(g); }
