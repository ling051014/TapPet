import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=p=>readFileSync(p,'utf8');
const files=['src/previewStates.ts','src/idleMotion.ts','src/socialMotion.ts','src/signalMotion.ts','src/lifeMotion.ts','src/inputScenarios.ts','src/systemPreview.ts','src/spatialMotion.js'];
const ids=files.flatMap(p=>[...source(p).matchAll(/\{\s*["']?id["']?\s*:\s*['"]([^'"]+)['"]\s*,\s*["']?name["']?\s*:/g)].map(m=>m[1]));
const rows=[...source('docs/BEHAVIOR_CATALOG.md').matchAll(/^\| `([a-z0-9-]+)` \|[^\n]*\| (雙圖鑑|訊號接入|空間原型|系統接入) \|$/gm)];
assert.equal(rows.length,191);assert.equal(new Set(rows.map(m=>m[1])).size,191);assert.equal(ids.length,187);assert.equal(new Set(ids).size,187);
const semantic=new Set(rows.map(m=>m[1])),system=rows.filter(m=>m[2]==='系統接入').map(m=>m[1]),spatial=rows.filter(m=>m[2]==='空間原型').map(m=>m[1]);assert.equal(system.length,6);assert.equal(spatial.length,25);assert.deepEqual(ids.filter(x=>!semantic.has(x)).sort(),['prey-mouse','prey-spider']);assert(rows.every(m=>ids.includes(m[1])||system.includes(m[1])));
for(const path of ['src/catEngine.ts','src/catEngine3d.ts']){const s=source(path),cases=new Set([...s.matchAll(/\bcase\s+['"]([^'"]+)['"]\s*:/g)].map(m=>m[1]));assert(ids.every(id=>spatial.includes(id)||cases.has(id)));assert(s.includes('if(isSpatialId(state))'));}
console.log('191 unique semantic IDs; 187 preview entries; 162 direct cases per engine; 25 spatial prototypes; 6 lifecycle entries. Static coverage only.');
