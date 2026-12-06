// Browser test pass 2: selftest, missions, shops, map, radio, wanted, death, save/load.
import { launchGame, shutdown } from './cdp.mjs';

const log = (...a) => console.log('[pass2]', ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const g = await launchGame({ url: 'http://localhost:8077/index.html?selftest=1' });
let fails = 0;
const check = (name, ok, detail = '') => { log(`${ok ? 'PASS' : 'FAIL'} — ${name}`, detail); if (!ok) fails++; };

try {
  // 1. built-in selftest suite
  await g.eval(`G.newGame()`);
  await sleep(1500);
  const st = await g.eval(`document.getElementById('selftest').innerText`);
  const passN = (st.match(/PASS/g) || []).length, failN = (st.match(/FAIL/g) || []).length;
  check('selftest suite', failN === 0, `${passN} pass, ${failN} fail`);

  // 2. mission: stand at the start marker (apartment door) and interact
  await g.eval(`(() => { const m = Story.marker(); E.player.pos[0] = m.x + 1; E.player.pos[2] = m.z + 1; })()`);
  await sleep(400);
  await g.press('KeyE', 150);
  await sleep(1200);
  // dialogs may open — advance through them
  for (let i = 0; i < 6; i++) { await g.press('Enter', 60); await sleep(250); }
  for (let i = 0; i < 20 && await g.eval(`UI.dialogActive()`); i++) await g.eval(`UI.dialogAdvance()`);
  const mActive = await g.eval(`!!Story.active`);
  const mBar = await g.eval(`!document.getElementById('missionBar').classList.contains('hidden')`);
  check('mission starts at marker', mActive || mBar, `active=${mActive} bar=${mBar}`);
  await sleep(4000);
  check('mission updates without errors', !(await g.errors()).trim(), (await g.errors()).trim().slice(0, 80));
  const mBarTxt = await g.eval(`document.getElementById('missionBar').innerText.slice(0, 60)`);
  log('mission bar:', JSON.stringify(mBarTxt));

  // 3. fail the mission cleanly (leave the map area / or use fail path)
  await g.eval(`if (Story.active) Story._fail('TEST')`);
  await sleep(800);
  await g.eval(`document.getElementById('btnMCont').click()`); // dismiss MISSION FAILED splash
  await sleep(600);
  check('back to play after fail', await g.eval(`G.state === 'play'`), 'state=' + await g.eval(`G.state`));
  check('mission fail path safe', !(await g.errors()).trim());

  // 4. shops: gunshop — buy pistol
  await g.eval(`(() => { const s = City.specials.gunshop; E.player.pos[0] = s.door[0]; E.player.pos[2] = s.door[1]; })()`);
  await sleep(400);
  await g.press('KeyE', 150);
  await sleep(900);
  const shopOpen = await g.eval(`G.state === 'shop'`);
  check('gunshop opens', shopOpen);
  if (shopOpen) {
    const before = await g.eval(`E.player.cash`);
    await g.eval(`document.querySelector('#shopItems .mbtn').click()`);
    await sleep(500);
    const after = await g.eval(`JSON.stringify({ cash: E.player.cash, own: E.player.weapons.pistol.owned })`);
    check('pistol purchased', JSON.parse(after).own === true && JSON.parse(after).cash < before, after);
    await g.press('Escape', 80);
    await sleep(500);
    check('shop closes', await g.eval(`G.state === 'play'`));
  }

  // 5. apartment: sleep to morning (finish story first — otherwise E restarts the mission)
  await g.eval(`Story.idx = 99`);
  await g.eval(`(() => { const s = City.specials.apartment; E.player.pos[0] = s.door[0]; E.player.pos[2] = s.door[1]; E.timeH = 22; })()`);
  await sleep(400);
  await g.press('KeyE', 150);
  await sleep(900);
  const aptOpen = await g.eval(`G.state === 'shop'`);
  if (aptOpen) {
    await g.eval(`[...document.querySelectorAll('#shopItems .mbtn')][0].click()`); // SLEEP (free)
    await sleep(500);
    check('apartment sleep sets morning', await g.eval(`Math.abs(E.timeH - 8) < 0.1`), 'timeH=' + await g.eval(`E.timeH.toFixed(1)`));
    await g.press('Escape', 80);
    await sleep(400);
  } else check('apartment opens', false, 'state=' + await g.eval(`G.state`));
  await g.eval(`Story.idx = 0`);

  // 6. map: open, click, waypoint set
  await g.press('KeyM', 80);
  await sleep(600);
  const mapOpen = await g.eval(`G.state === 'map'`);
  check('map opens', mapOpen);
  if (mapOpen) {
    await g.eval(`(() => { const c = document.getElementById('bigmap'); const r = c.getBoundingClientRect();
      c.dispatchEvent(new MouseEvent('click', { clientX: r.left + r.width * 0.7, clientY: r.top + r.height * 0.3, bubbles: true })); })()`);
    await sleep(300);
    check('waypoint set from map click', await g.eval(`!!G.waypoint`));
    await g.press('KeyM', 80);
    await sleep(400);
  }

  // 7. radio: in-car B cycles stations
  await g.eval(`(() => { const r = {}; City.randomRoadPos(r); const c = E.spawnCar('sedan', r.x, r.z, 0, 'parked');
    c.driver = null; E.player.pos[0] = c.pos[0] + 2.2; E.player.pos[2] = c.pos[2]; E.player.inCar = null; E.player.enterCd = 0; })()`);
  await sleep(300);
  await g.press('KeyE', 150);
  await sleep(600);
  const inCar = await g.eval(`!!E.player.inCar`);
  check('re-entered car', inCar);
  if (inCar) {
    await g.press('KeyB', 80);
    await sleep(400);
    const stName = await g.eval(`Sound.stationName()`);
    check('radio plays station', !!stName, stName);
    const s2 = await g.eval(`Sound.radioNext(); Sound.stationName()`);
    check('radio cycles', s2 !== stName, `${stName} → ${s2}`);
    await g.press('KeyE', 150); // exit
    await sleep(700);
  }

  // 8. wanted: kill a ped with the pistol, stars rise, cops come, ghost clears
  await g.eval(`G.cheat('guns'); E.player.cur = 'pistol';`);
  await g.eval(`(() => { const d = G.aimDir(); const h = E.spawnPed(E.player.pos[0] + d[0] * 5, E.player.pos[2] + d[2] * 5, 'ped'); h.hp = 1; })()`);
  await g.press('KeyF', 150);
  await sleep(600);
  await g.press('KeyF', 150);
  await sleep(400);
  const heat = await g.eval(`+E.wanted.heat.toFixed(2)`);
  check('crime raises heat', heat > 0, 'heat=' + heat);
  await sleep(4000);
  const cops = await g.eval(`E.peds.filter(p => p.kind === 'cop').length + E.cars.filter(c => c.type === 'police').length`);
  check('police respond to stars', cops > 0 || heat < 1, 'cops=' + cops);
  await g.eval(`G.cheat('ghost')`);
  await sleep(400);
  check('ghost clears heat', await g.eval(`E.wanted.heat < 0.05`));

  // 9. death + respawn
  await g.eval(`E.damagePlayer(999)`);
  await sleep(900);
  const dead = await g.eval(`!!E.player.dead`);
  check('player dies from 999 dmg', dead);
  await g.eval(`UI.respawn()`);
  await sleep(900);
  check('respawn restores player', await g.eval(`E.player.hp === 100 && !E.player.dead`));

  // 10. save / load round-trip
  await g.eval(`E.player.cash = 7777; G.save();`);
  await sleep(300);
  await g.eval(`E.player.cash = 0;`);
  const loaded = await g.eval(`G.load()`);
  await sleep(400);
  check('save/load restores cash', loaded === true && (await g.eval(`E.player.cash`)) === 7777,
    'cash=' + await g.eval(`E.player.cash`));

  const trap = (await g.errors()).trim();
  log('errtrap:', trap || '(empty)');
  check('no page errors', !trap, trap.split('\n')[0]);
} finally {
  await shutdown(g);
}
log(fails === 0 ? 'ALL PASS' : `${fails} FAILURES`);
process.exit(fails === 0 ? 0 : 1);
