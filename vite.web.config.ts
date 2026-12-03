import { defineConfig } from 'vite';
import path from 'node:path';
import { cpSync, mkdirSync, readdirSync, readFileSync, existsSync } from 'node:fs';
import {createHash} from 'node:crypto';
import release from './website/src/windowsRelease.json';
import macosRelease from './website/src/macosRelease.json';
import linuxRelease from './website/src/linuxRelease.json';

// 來源內容而非手動版號決定圖像快取，防止新版動畫或毛色仍使用舊圖。
const sourceRoot=path.resolve(__dirname,'src');
const hash=createHash('sha256');
function hashSources(dir:string){
  for(const entry of readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){
    const file=path.join(dir,entry.name);
    if(entry.isDirectory())hashSources(file);
    else if(/\.(ts|js|json)$/.test(entry.name)){hash.update(path.relative(sourceRoot,file).replaceAll('\\','/'));hash.update(readFileSync(file));}
  }
}
hashSources(sourceRoot);
hash.update(readFileSync(path.resolve(__dirname,'website/src/builtinCats.ts')));
hash.update(readFileSync(path.resolve(__dirname,'package-lock.json')));
hash.update('web-preview-v1');
const previewVersion=hash.digest('hex').slice(0,20);
const previewRoot=path.resolve(__dirname,'website/public/preview-assets');
let previewFiles:string[]=[];
const manifestPath=path.join(previewRoot,'manifest.json');
if(existsSync(manifestPath)){
  try{
    const manifest=JSON.parse(readFileSync(manifestPath,'utf8'));
    if(manifest.version===previewVersion&&Array.isArray(manifest.files)){
      previewFiles=[...new Set<string>(manifest.files.filter((file:unknown):file is string=>typeof file==='string'&&/^(avatar|state)\/(2d|3d)\/[a-z0-9-]+(?:\/[a-z0-9-]+)?\.(png|webp)$/.test(file)))].filter(file=>existsSync(path.join(previewRoot,previewVersion,file)));
    }
  }catch(error){console.warn('預產縮圖清冊無效，改用按需產生',error);}
}
export default defineConfig({
  define:{
    __TAPPET_WEB_PREVIEW_VERSION__:JSON.stringify(previewVersion),
    __TAPPET_WEB_PREVIEW_FILES__:JSON.stringify(previewFiles),
  },
  root: path.resolve(__dirname, 'website'),
  // Relative production asset URLs work at both / and the existing /kurocat/ preview URL.
  base: './',
  plugins: [{
    name: 'published-platform-download',
    transformIndexHtml(html) {
      const revision=process.env.CF_PAGES_COMMIT_SHA||process.env.GITHUB_SHA||'';
      if(/^[0-9a-f]{40}$/i.test(revision))html=html.replace('data-web-build="local" title="官網實際建置來源">網站建置：本機','data-web-build="'+revision+'" title="官網實際建置來源 '+revision+'">網站建置：'+revision.slice(0,7));
      // 已成功發布的版本是持久資料。失敗的建置不能把下載區清空；
      // 若資料意外遭清除，禁止部署取代仍可下載的上一版網站。
      if (!release.version || !release.commit || !release.publishedAt || !release.app || !release.installer) {
        throw new Error('缺少最後一次成功發布的 Windows 版本資料，禁止清空下載區');
      }
      const date = new Date(release.publishedAt);
      if (!Number.isFinite(date.getTime()) || !/^[a-f0-9]{40}$/i.test(release.commit) || !/^\d+\.\d+\.\d+$/.test(release.version)) {
        throw new Error('Windows 已發布版本資料無效');
      }
      const time = new Intl.DateTimeFormat('zh-TW', {
        timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
      }).format(date);
      const version = release.version === '4.7.0' ? '舊版開發建置' : 'v' + release.version;
      const legacy = ('binaryName' in release && release.binaryName === 'KuroCat-TW.exe') || release.app.startsWith('KuroCat-TW-');
      type Verification={complete:boolean};
      const review=(release as typeof release&{verification?:Verification}).verification;
      const label = version + ' · ' + time + ' · ' + release.commit.slice(0,7) + (legacy ? '（改名前建置）' : '') + (review&&!review.complete?'（完整回歸未全數通過，詳見版本紀錄）':'');
      html = html.replace('id="windows-published-version"></span>',
        'id="windows-published-version" data-status="published" title="建置 ' + release.commit.slice(0, 7) + '">' + label + '</span>');
      for (const [kind, asset] of [['app', release.app], ['installer', release.installer]]) {
        if (!/^(?:TapPet|KuroCat-TW)-windows-x64-(app|installer)-v\d+\.\d+\.\d+-[a-f0-9]{7,40}\.zip$/.test(asset) || !asset.includes('-'+kind+'-v'+release.version+'-') || !asset.endsWith('-'+release.commit.slice(0,7)+'.zip')) {
          throw new Error('Windows 下載檔名無效');
        }
        html = html.replace('data-download-kind="' + kind + '" aria-disabled="true"',
          'href="https://github.com/ling051014/TapPet/releases/download/windows-dev/' + asset + '" download="' + asset + '"');
      }
      // 各平台獨立保存最近一次成功的公開資產；未通過的建置不清空既有版本。
      type Meta={version:string;commit:string;publishedAt:string;files:Record<string,string>;verification?:Verification};
      for(const [os,raw,formats] of [
        ['macos',macosRelease,{dmg:'.dmg',app:'.app.tar.gz'}],
        ['linux',linuxRelease,{appimage:'.AppImage',deb:'.deb'}],
      ] as const){
        if(!raw)continue;
        const m=raw as unknown as Meta,when=new Date(m.publishedAt);
        if(!/^\d+\.\d+\.\d+$/.test(m.version)||!/^[a-f0-9]{40}$/.test(m.commit)||!Number.isFinite(when.getTime()))throw Error(os+' 發布資料無效');
        const arch=os==='macos'?'universal':'x64';
        for(const [kind,ext] of Object.entries(formats)){
          const asset=m.files[kind]||'',prefix='TapPet-'+os+'-'+arch+'-v'+m.version+'-'+m.commit.slice(0,7)+'-';
          if(!asset.startsWith(prefix)||!asset.endsWith(ext)||!/^\d+-\d+$/.test(asset.slice(prefix.length,-ext.length)))throw Error(os+' 下載檔名無效');
          html=html.replace('data-platform-download="'+os+'-'+kind+'" aria-disabled="true"','data-platform-download="'+os+'-'+kind+'" href="https://github.com/ling051014/TapPet/releases/download/'+os+'-dev/'+asset+'" download="'+asset+'"');
        }
        const label='v'+m.version+' · '+new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(when)+' · '+m.commit.slice(0,7)+(m.verification&&!m.verification.complete?'（完整回歸未全數通過，詳見版本紀錄）':'');
        html=html.replace('id="'+os+'-published-version" data-status="pending">等待首次成功發布','id="'+os+'-published-version" data-status="published" title="建置 '+m.commit.slice(0,7)+'">'+label);
        html=html.replace('id="'+os+'-availability"><span class="status-dot"></span> 等待開發版','id="'+os+'-availability"><span class="status-dot"></span> 開發測試版');
      }
      return html;
    },
  }, {
    name: 'existing-preview-entry',
    apply: 'build',
    writeBundle: {
      order: 'post',
      handler(outputOptions) {
        // Publish a real static entry at the established preview URL as well as at /.
        // Do not depend on a SPA fallback or on Cloudflare's directory layout.
        const output = path.resolve(outputOptions.dir ?? path.resolve(__dirname, 'dist-web'));
        const alias = path.join(output, 'kurocat');
        mkdirSync(alias, { recursive: true });
        for (const item of readdirSync(output)) {
          if (item === 'kurocat') continue;
          cpSync(path.join(output, item), path.join(alias, item), { recursive: true });
        }
      },
    },
  }],
  publicDir: path.resolve(__dirname, 'website/public'),
  build: {
    outDir: path.resolve(__dirname, 'dist-web'),
    emptyOutDir: true,
    assetsInlineLimit: 4096,
  },
});
