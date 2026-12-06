import { launchGame, shutdown } from './cdp.mjs';
const g = await launchGame({});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const st = (tag) => g.eval(`JSON.stringify({s: G.state, f: document.hasFocus()})`).then((r) => console.log(tag, r));
try {
  await st('start');
  await g.eval(`document.getElementById('btnNew').click()`);
  await st('after click');
  await sleep(2000); await st('after 2s');
  await g.eval(`G.cheat('god')`); await st('after god');
  await g.eval(`G.cheat('guns')`); await st('after guns');
  await sleep(200); await st('after 200ms');
  await g.c.key('KeyF', 'keyDown');
  await sleep(80); await st('during F');
  await g.c.key('KeyF', 'keyUp');
  await sleep(300); await st('after F');
  console.log('shots:', await g.eval(`E.stats.shots|0`));
} finally { await shutdown(g); }
