import { launchGame, shutdown } from './cdp.mjs';
const g = await launchGame({});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  await g.eval(`document.getElementById('btnNew').click()`);
  for (let i = 0; i < 8; i++) {
    await sleep(500);
    const s = await g.eval(`JSON.stringify({ state: G.state, focus: document.hasFocus(), vis: document.visibilityState })`);
    console.log(i * 500, s);
    if (JSON.parse(s).state === 'pause') break;
  }
} finally { await shutdown(g); }
