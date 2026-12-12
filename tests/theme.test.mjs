// Guards the sky-blue (#009FE3) / golden-yellow (#FADC06) theme: no dark blue/navy, no old green/purple, CSS variables all defined, text contrast >= WCAG AA.
import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync,readdirSync} from 'node:fs';
const root=new URL('../',import.meta.url);
const files=[...readdirSync(new URL('src/',root)).filter(f=>/\.(tsx?|css|js)$/.test(f)).map(f=>'src/'+f),'index.html','admin.html'];
const read=f=>readFileSync(new URL(f,root),'utf8');
const hexes=t=>[...t.matchAll(/#([0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3})\b/gi)].map(m=>m[1].toLowerCase());
const rgb=h=>{if(h.length===3)h=[...h].map(c=>c+c).join('');return[0,2,4].map(i=>parseInt(h.slice(i,i+2),16))};
const hue=h=>{const [r,g,b]=rgb(h).map(v=>v/255),mx=Math.max(r,g,b),mn=Math.min(r,g,b),d=mx-mn;if(!d)return{h:0,s:0};const s=d/(1-Math.abs(mx+mn-1));let H=mx===r?((g-b)/d)%6:mx===g?(b-r)/d+2:(r-g)/d+4;H=(H*60+360)%360;return{h:H,s}};
const lum=h=>{const [r,g,b]=rgb(h).map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4});return .2126*r+.7152*g+.0722*b};
const cr=(a,b)=>{const x=lum(a),y=lum(b);return(Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
const NEUTRAL_DARK=new Set(['10212b','41586a']);   // near-black text colours (allowed; they are text, not theme colour)
test('no dark blue / navy and no old-theme colours (green, purple, pink) anywhere',()=>{
  const bad=[];for(const f of files)for(const h of hexes(read(f))){const c=h.length===8?h.slice(0,6):h;if(NEUTRAL_DARK.has(c))continue;const {h:H,s}=hue(c);
    if(s>.12&&((H>=70&&H<=165)||(H>=250&&H<=340)))bad.push(f+' '+h+' green/purple/pink');
    if(s>.12&&H>=170&&H<=265&&lum(c)<0.2)bad.push(f+' '+h+' dark blue');                    // anything blue and dark = navy
  }
  assert.deepEqual(bad,[]);
});
test('removed old tokens',()=>{
  for(const f of files){const t=read(f);assert.doesNotMatch(t,/--bp-green|--bp-navy|--bp-blue-d\b|--ink2/,f);assert.doesNotMatch(t,/#0b3f9e|#071a3d|#0a2a66|#0a1f44|#082c73|#12306b|#00843d|#16a34a|#7c3aed/i,f);assert.doesNotMatch(t,/\b(?:color|background|fill|stroke)\s*[:=]\s*\{?['"]?(green|purple|violet|teal|lime|navy|darkblue)\b/i,f)}
});
test('every CSS variable used is defined',()=>{
  const css=read('src/styles.css'),defs=new Set([...css.matchAll(/(--[a-z0-9-]+)\s*:/g)].map(m=>m[1]));
  for(const f of files){for(const m of read(f).matchAll(/var\((--[a-z0-9-]+)/g))assert.ok(defs.has(m[1]),f+' uses undefined '+m[1])}
});
test('brand identity: sky blue #009FE3 dominant, yellow #FADC06 accent, white/light surfaces',()=>{
  const css=read('src/styles.css');
  assert.match(css,/--bp-blue:#009FE3/);assert.match(css,/--bp-yellow:#FADC06/);assert.match(css,/--bg:#F2FAFE/);
  assert.match(css,/\.side\{[^}]*#1AAEEA,var\(--bp-blue\)/);                       // sidebar is sky blue
  assert.match(css,/\.side a\.active\{background:var\(--bp-yellow\)/);assert.match(css,/\.btn\.gold\{background:var\(--bp-yellow\)/);
  assert.match(css,/\.btn\{[^}]*background:var\(--bp-blue\)/);assert.match(css,/\.login\{[^}]*var\(--bp-blue\)/);
  for(const f of['index.html','admin.html'])assert.match(read(f),/theme-color" content="#009FE3"/);
  assert.match(read('src/charts.tsx'),/const COL=\['#009FE3','#FADC06'/);
  assert.match(read('src/AdminPortal.tsx'),/\.ap-hero\{background:radial-gradient\(circle at 20% 20%,#5CC6F0,#009FE3/);
});
test('text/background pairs meet WCAG AA (4.5:1)',()=>{
  const P=[['10212b','009fe3','button / sidebar text on sky blue'],['10212b','33b1e9','button hover'],['10212b','1aaeea','sidebar gradient top'],['10212b','5cc6f0','login / admin gradient light end'],['10212b','fadc06','gold button / active nav'],['10212b','e0c405','gold hover'],
   ['10212b','f2fafe','body'],['10212b','ffffff','card'],['41586a','ffffff','muted on card'],['41586a','eaf7fd','muted on table head'],['41586a','f2fafe','muted on page'],['10212b','e6f6fd','ok message / calc / row hover'],
   ['8a5300','ffffff','warning text'],['8f1d1d','fdecec','error'],['ffffff','c62828','red button']];
  for(const [f,b,n] of P)assert.ok(cr(f,b)>=4.5,n+" "+cr(f,b).toFixed(2));
});
test('chart internals and native controls are themed (no library default greys / browser blue)',()=>{
  const c=read('src/charts.tsx');
  assert.doesNotMatch(c,/<CartesianGrid strokeDasharray="3 3"\/>/);assert.doesNotMatch(c,/<Tooltip\/>/);assert.doesNotMatch(c,/<[XY]Axis(?![^>]*stroke=)[^>]*>/);
  assert.match(c,/activeBar=/);assert.match(c,/#CDE8F6/);
  assert.match(read('src/styles.css'),/accent-color:#009FE3/);
});
test('every inline style colour is a theme variable or a theme hex',()=>{
  const ok=/^(var\(--[a-z0-9-]+\)|none|transparent|inherit|currentColor|#fff|#ffffff)$/i,theme=new Set(['009fe3','10212b','f2fafe','fadc06','41586a','10212b8c']);
  for(const f of files.filter(f=>f.endsWith('.tsx'))){
    for(const m of read(f).matchAll(/\b(color|background|borderLeft|borderTop)\s*:\s*'([^']*)'/g)){const v=m[2];assert.ok(ok.test(v)||theme.has(v.replace('#','').toLowerCase()),f+' inline '+m[1]+': '+v)}}
});
