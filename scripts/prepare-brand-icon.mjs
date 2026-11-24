import {readFileSync,writeFileSync} from 'node:fs';
const source=new URL('../website/public/assets/kurocat-logo.svg',import.meta.url);
const dest=new URL('../src-tauri/icons/brand-source.svg',import.meta.url);
const svg=readFileSync(source,'utf8');
if(!svg.includes('viewBox="0 0 64 64"'))throw Error('官網品牌 SVG 無法識別');
writeFileSync(dest,svg.replace('<svg ','<svg width="1024" height="1024" '));
