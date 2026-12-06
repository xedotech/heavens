// Performance benchmark: load time, fps across scenarios, draw calls, entity counts.
// Writes JSON results to stdout; test/bench-run.mjs formats BENCHMARKS.md.
import { launchGame, shutdown } from './cdp.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.error('[bench]', ...a);

const g = await launchGame({ width: 1280, height: 720 });
const out = { ua: await g.eval(`navigator.userAgent`), res: '1280x720', scenarios: {} };

try {
  await g.eval(`G.newGame()`);
  await sleep(1000);
  out.loadMs = await g.eval(`G._loadMs|0`);
  out.buildings = await g.eval(`City.stats.buildings|0`);
  out.colliders = await g.eval(`City.stats.colliders|0`);
  out.statics = await g.eval(`City.statics.length|0`);

  async function sample(label, seconds = 12) {
    await g.eval(`Renderer.drawCalls = 0; Renderer.instancesDrawn = 0; G._fps.length = 0; Renderer._benchFrames = 0; Renderer._benchCalls = 0; Renderer._benchInst = 0;
      (function(){ const dc = Renderer.drawCalls, id = Renderer.instancesDrawn;
        Object.defineProperty(Renderer, 'drawCalls', { get(){ return dc; }, set(v){ Renderer._benchCalls += v; } });
        Object.defineProperty(Renderer, 'instancesDrawn', { get(){ return id; }, set(v){ Renderer._benchInst += v; } });
      })()`);
    await sleep(seconds * 1000);
    const r = JSON.parse(await g.eval(`(() => {
      const frames = Renderer._benchFrames || 1;
      const fps = G._fps.length ? G._fps.reduce((a,b)=>a+b,0)/G._fps.length : 0;
      return JSON.stringify({ fps: +fps.toFixed(1), calls: +(Renderer._benchCalls/frames).toFixed(1), inst: Math.round(Renderer._benchInst/frames),
        peds: E.peds.length, cars: E.cars.length, scale: +(G.post.renderScale||1).toFixed(2),
        heap: performance.memory ? Math.round(performance.memory.usedJSHeapSize/1048576) : null });
    })()`));
    out.scenarios[label] = r;
    log(label, JSON.stringify(r));
    // restore plain fields
    await g.eval(`delete Renderer._benchFrames; delete Renderer._benchCalls; delete Renderer._benchInst;`);
    await g.eval(`Renderer.drawCalls = 0; Renderer.instancesDrawn = 0;`);
    return r;
  }

  // frame counter injection (runs each rAF via the game's own update path)
  await g.eval(`(() => { const orig = Renderer.endFrame.bind(Renderer);
    Renderer.endFrame = function (o) { Renderer._benchFrames = (Renderer._benchFrames || 0) + 1; return orig(o); }; })()`);

  // scenario 1: on foot, downtown, daytime
  await g.eval(`E.timeH = 12; (() => { const c = (City.N - 1) / 2 * City.CELL - City.HALF;
    E.player.pos[0] = c; E.player.pos[2] = c - 100; })()`);
  await sample('onfoot_day');

  // scenario 2: on foot, downtown, night (windows + neon + lamps)
  await g.eval(`E.timeH = 21.5`);
  await sample('onfoot_night');

  // scenario 3: driving through traffic
  await g.eval(`(() => { const r = {}; City.randomRoadPos(r); const c = E.spawnCar('sport', r.x, r.z, 0, 'parked');
    c.driver = null; E.player.pos[0] = c.pos[0] + 2.2; E.player.pos[2] = c.pos[2]; E.player.pos[1] = 0; E.player.enterCd = 0; })()`);
  await sleep(400);
  await g.press('KeyE', 150);
  await sleep(500);
  await g.c.key('KeyW', 'keyDown');
  await g.eval(`E.timeH = 12`);
  await sample('driving_day', 14);
  await g.c.key('KeyW', 'keyUp');

  // scenario 4: wanted shootout (cops + tracers + particles)
  await g.eval(`(() => { if (E.player.inCar) E.exitVehicle(); })();
    G.cheat('guns'); E.player.cur = 'smg'; E.timeH = 21.5`);
  await sleep(600);
  await g.eval(`(() => { const d = G.aimDir(); const h = E.spawnPed(E.player.pos[0] + d[0] * 8, E.player.pos[2] + d[2] * 8, 'cop'); })()`);
  await g.press('KeyF', 400);
  await sample('shootout_night', 12);

  log('DONE');
} finally {
  await shutdown(g);
}
console.log('JSON:' + JSON.stringify(out));
