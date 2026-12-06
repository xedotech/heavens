// Quick live-state probe using bare global identifiers (const script scope).
import { launchGame, shutdown } from './cdp.mjs';

const g = await launchGame({ soft: process.env.SOFT === '1' });
try {
  console.log('probe1:', await g.eval(`JSON.stringify({
    G: typeof G, E: typeof E, Story: typeof Story, UI: typeof UI, City: typeof City, Renderer: typeof Renderer,
    state: G?.state, courierSpots: Array.isArray(Story?.courierSpots) ? Story.courierSpots.length : String(Story?.courierSpots),
    sideState: !!Story?.sideState, active: Story?.active,
    hp: E?.player?.hp, cash: E?.player?.cash, peds: E?.peds?.length, cars: E?.cars?.length,
    gl: Renderer?.gl ? 'ok' : String(Renderer?.gl), atlas: !!Renderer?.atlas,
    qDarkLen: Renderer?._qDark?.length, qCap: Renderer?._quadCap,
    bootMsg: document.getElementById('bootMsg')?.textContent,
  })`));
  // start new game
  await g.eval(`document.getElementById('btnNew').click()`);
  await new Promise((r) => setTimeout(r, 1500));
  console.log('probe2:', await g.eval(`JSON.stringify({
    state: G.state, hp: E.player.hp, peds: E.peds.length, cars: E.cars.length,
    courierSpots: Array.isArray(Story.courierSpots) ? Story.courierSpots.length : String(Story.courierSpots),
    quadN: [Renderer._qDarkN, Renderer._qAlphaN, Renderer._qAddN], boxN: Renderer._dynN,
    fps: G.fpsAvg|0, err: (document.getElementById('errtrap')?.textContent||'').trim().slice(0,200),
  })`));
  console.log('console:', g.c.console.slice(-6));
} finally { await shutdown(g); }
