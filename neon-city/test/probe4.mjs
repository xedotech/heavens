import { launchGame, shutdown } from './cdp.mjs';
const g = await launchGame({});
try {
  await g.eval(`G.newGame()`);
  await new Promise((r) => setTimeout(r, 3000));
  console.log('t3s:', await g.eval(`JSON.stringify({peds: E.peds.length, want: Math.floor(90 * E.density() * (G.perfLevel||1))})`));
  console.log('hammer:', await g.eval(`(() => {
    for (let i = 0; i < 200; i++) E._population(0.016);
    return JSON.stringify({peds: E.peds.length, cars: E.cars.length});
  })()`));
  // instrument: run the exact loop logic manually
  console.log('manual loop:', await g.eval(`(() => {
    const pl = E.player; let out = [];
    for (let k = 0; k < 8; k++) {
      const w = {}; City.randomSidewalkPos(w);
      out.push((Math.hypot(pl.pos[0]-w.x, pl.pos[2]-w.z))|0);
    }
    return JSON.stringify(out);
  })()`));
  await new Promise((r) => setTimeout(r, 1500));
  console.log('after 1.5s more:', await g.eval(`E.peds.length`));
} finally { await shutdown(g); }
