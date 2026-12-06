import { launchGame, shutdown } from './cdp.mjs';
const g = await launchGame({ url: 'http://localhost:8077/index.html?selftest=1' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  await g.eval(`G.newGame()`);
  await sleep(1000);
  await g.eval(`(() => { const m = Story.marker(); E.player.pos[0] = m.x + 1; E.player.pos[2] = m.z + 1; })()`);
  await sleep(300);
  console.log('precheck:', await g.eval(`Story.tryStartPrecheck()`));
  await g.press('KeyE', 150);
  await sleep(400);
  console.log('after E:', await g.eval(`JSON.stringify({ active: !!Story.active, state: G.state, dialog: UI.dialogActive(), interact: G.inp.interact, idx: Story.idx })`));
  for (let i = 0; i < 8; i++) { await g.press('Enter', 60); await sleep(220); }
  console.log('after Enters:', await g.eval(`JSON.stringify({ active: !!Story.active, dialog: UI.dialogActive(), step: Story.active ? Story.active.def.steps[Story.active.i].type : null })`));
  await sleep(3000);
  console.log('after 3s:', await g.eval(`JSON.stringify({ active: !!Story.active, bar: document.getElementById('missionBar').innerText.slice(0, 50), err: (document.getElementById('errtrap')?.textContent || '').trim().slice(0, 120) })`));
} finally { await shutdown(g); }
