import { launchGame, shutdown } from './cdp.mjs';
const g = await launchGame({});
try {
  await g.eval(`G.newGame()`);
  await new Promise((r) => setTimeout(r, 1000));
  console.log('patched hammer:', await g.eval(`(() => {
    let calls = 0, accepted = 0, dists = [];
    const orig = E.spawnPed.bind(E);
    E.spawnPed = function (x, z, k) { calls++; dists.push(Math.hypot(E.player.pos[0]-x, E.player.pos[2]-z)|0); return orig(x, z, k); };
    for (let i = 0; i < 100; i++) E._population(0.016);
    E.spawnPed = orig;
    return JSON.stringify({ spawnPedCalls: calls, peds: E.peds.length, sampleD: dists.slice(0, 10) });
  })()`));
} finally { await shutdown(g); }
