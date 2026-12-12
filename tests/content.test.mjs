import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
const src=fs.readFileSync(new URL('../src/content/defaults.ts',import.meta.url),'utf8');
test('content defaults define brand name unchanged',()=>{assert.match(src,/'brand\.name': 'BHARATH PETROLEUM'/)});
test('content layer touches only the shell: no business module imports it',()=>{
  for(const f of ['db.ts','pages.tsx','pages2.tsx','pages3.tsx','pages4.tsx','money.js','summary.tsx','attendance.js','analytics.js'])assert.ok(!fs.readFileSync(new URL('../src/'+f,import.meta.url),'utf8').includes('./content'),f);
  const app=fs.readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');
  assert.deepEqual([...app.matchAll(/from '\.\/content([^']*)'/g)].map(m=>m[1]),['/runtime']);   // App only calls applyNav
});
