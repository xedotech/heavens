import { launchGame, shutdown } from './cdp.mjs';
const g = await launchGame({});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  await g.eval(`G.newGame()`);
  await sleep(1500);
  await g.eval(`G.cheat('god'); G.cheat('guns'); E.player.cur = 'pistol';`);
  await sleep(300);
  const s0 = await g.eval(`E.stats.shots|0`);
  await g.press('KeyF', 200);
  await sleep(400);
  const s1 = await g.eval(`E.stats.shots|0`);
  console.log('shots:', s0, '→', s1);
  console.log('fire state:', await g.eval(`JSON.stringify({
    dead: E.player.dead, fireCd: +E.player.fireCd.toFixed(2), reloading: E.player.reloading,
    cur: E.player.cur, mag: E.player.weapons.pistol.mag, owned: E.player.weapons.pistol.owned,
    inpFire: G.inp.fire, keysF: !!G.keys['KeyF'] })`));
} finally { await shutdown(g); }
