import { launchGame, shutdown } from './cdp.mjs';
const g = await launchGame({});
try {
  await g.eval(`G.newGame()`);
  await new Promise((r) => setTimeout(r, 1500));
  console.log(await g.eval(`JSON.stringify({
    topAt: City.topAt(398, -80, 3.3),
    boxes: City.queryColliders(397, -81, 399, -79).length,
    hasLandmark: !!City.landmark,
    hasTopAt: typeof City.topAt,
    deckStatic: City.statics.filter(s => s.z === -80 && s.y > 2).length,
  })`));
} finally { await shutdown(g); }
