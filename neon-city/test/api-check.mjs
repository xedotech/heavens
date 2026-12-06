// Cross-file API existence check: every X.method(...) call must have a definition.
import { readFileSync } from 'node:fs';

const files = ['js/core.js', 'js/audio.js', 'js/city.js', 'js/render.js', 'js/entities.js', 'js/missions.js', 'js/ui.js', 'js/main.js'];
const src = files.map((f) => readFileSync(f, 'utf8')).join('\n');
let issues = 0;

for (const obj of ['Sound', 'UI', 'City', 'Renderer', 'Story', 'E', 'G']) {
  const startRe = new RegExp('(?:const|var|let)\\s+' + obj + '\\s*=\\s*\\{');
  const mStart = src.search(startRe);
  if (mStart < 0) { console.log(obj, ': object not found'); continue; }
  let body = src.slice(mStart, mStart + 200000);
  const endIdx = body.indexOf('\n};');
  if (endIdx > 0) body = body.slice(0, endIdx);

  const defs = new Set();
  let dm;
  const defRe = /(?:^|\n)\s{2}([A-Za-z_$][\w$]*)\s*\(/g;
  while ((dm = defRe.exec(body))) defs.add(dm[1]);
  const defRe2 = /([A-Za-z_$][\w$]*)\s*:\s*(?:function|\()/g;
  while ((dm = defRe2.exec(body))) defs.add(dm[1]);
  // top-level fields like `foo: {` / `foo: 1,` also callable-accessible — record names
  const defRe3 = /(?:^|\n)\s{2}([A-Za-z_$][\w$]*)\s*:/g;
  while ((dm = defRe3.exec(body))) defs.add(dm[1]);

  const calls = new Set();
  const callRe = new RegExp('[^\\w.]' + obj + '\\.(\\w+)\\s*\\(', 'g');
  while ((dm = callRe.exec(src))) calls.add(dm[1]);

  const missing = [...calls].filter((c) => !defs.has(c));
  if (missing.length) { console.log(obj, 'CALLS WITHOUT DEFINITION:', missing.join(', ')); issues++; }
}
console.log(issues === 0 ? 'API CHECK CLEAN' : issues + ' objects with issues');
