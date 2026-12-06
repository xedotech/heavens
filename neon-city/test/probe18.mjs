import { launchGame, shutdown } from './cdp.mjs';
const g = await launchGame({ url: 'http://localhost:8077/index.html?selftest=1' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  await g.eval(`G.newGame()`);
  await sleep(1200);
  const st = await g.eval(`document.getElementById('selftest').innerText`);
  console.log('selftest fails:', st.split('\n').filter(l => l.includes('FAIL')));
  // tryStart probe
  const m = JSON.parse(await g.eval(`JSON.stringify(Story.marker())`));
  console.log('marker:', m);
  await g.eval(`(() => { E.player.pos[0] = ${m.x} + 1; E.player.pos[2] = ${m.z} + 1; })()`);
  await sleep(300);
  console.log('tryStart direct:', await g.eval(`(() => { try { const r = Story.tryStart(); return JSON.stringify({ r: r === undefined ? 'void' : r, active: !!Story.active }); } catch (e) { return 'THREW: ' + e.message; } })()`));
  console.log('inp.interact path:', await g.eval(`JSON.stringify({ state: G.state, dialog: UI.dialogActive() })`));
} finally { await shutdown(g); }
