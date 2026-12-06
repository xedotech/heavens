import { launchGame, shutdown } from './cdp.mjs';
const g = await launchGame({});
try {
  await g.eval(`G.newGame()`);
  await new Promise((r) => setTimeout(r, 1200));
  console.log(await g.eval(`JSON.stringify({
    signCells: Object.keys(Renderer.atlas.cells).filter(k => k.indexOf('sign') === 0).length,
    atlasTex: !!Renderer.atlasTex,
    qAlphaN: Renderer._qAlphaN,
    rec0: (() => { const r = Renderer._qAlpha[0]; return r ? { tex: r.tex, u0: +r.u0.toFixed(3), v0: +r.v0.toFixed(3), u1: +r.u1.toFixed(3), v1: +r.v1.toFixed(3), a: r.a } : null; })(),
    canvasSize: [Renderer.atlas.canvas.width, Renderer.atlas.canvas.height],
  })`));
} finally { await shutdown(g); }
