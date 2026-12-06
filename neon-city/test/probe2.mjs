import { launchGame, shutdown } from './cdp.mjs';
const g = await launchGame({});
try {
  console.log('sound.init:', await g.eval(`(() => { try { Sound.init(); return 'ok'; } catch (e) { return 'THROW: ' + e.message; } })()`));
  console.log('sound.ui:', await g.eval(`(() => { try { Sound.ui(); return 'ok'; } catch (e) { return 'THROW: ' + e.message; } })()`));
  console.log('newGame direct:', await g.eval(`(() => { try { G.newGame(); return 'ok state=' + G.state; } catch (e) { return 'THROW: ' + e.message; } })()`));
  await new Promise((r) => setTimeout(r, 1200));
  console.log('state now:', await g.eval(`G.state`));
  console.log('click path:', await g.eval(`(() => { try { document.getElementById('btnNew').click(); return 'ok state=' + G.state; } catch (e) { return 'THROW: ' + e.message; } })()`));
  await new Promise((r) => setTimeout(r, 1200));
  console.log('state after click:', await g.eval(`G.state`));
  console.log('console tail:', g.c.console.slice(-4));
} finally { await shutdown(g); }
