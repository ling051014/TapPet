import { defineConfig } from 'vite';
import path from 'node:path';
import release from './website/src/windowsRelease.json';

export default defineConfig({
  root: path.resolve(__dirname, 'website'),
  // Cloudflare Pages serves dist-web at the preview site's root, not a project subdirectory.
  base: '/',
  plugins: [{
    name: 'published-windows-download',
    transformIndexHtml(html) {
      // No renamed release has been verified yet; keep both download controls disabled.
      if (!release.version || !release.commit || !release.publishedAt || !release.app || !release.installer) {
        return html.replace('id="windows-published-version"></span>', 'id="windows-published-version" data-status="pending">TapPet 建置尚未發布</span>');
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
      const label = version + ' · ' + time;
      html = html.replace('id="windows-published-version"></span>',
        'id="windows-published-version" data-status="published" title="建置 ' + release.commit.slice(0, 7) + '">' + label + '</span>');
      for (const [kind, asset] of [['app', release.app], ['installer', release.installer]]) {
        if (!/^TapPet-windows-x64-(app|installer)(-v\d+\.\d+\.\d+)?(-[a-f0-9]{7,40})?\.zip$/.test(asset)) {
          throw new Error('Windows 下載檔名無效');
        }
        html = html.replace('data-download-kind="' + kind + '" aria-disabled="true"',
          'href="https://github.com/ling051014/KuroCat-TW/releases/download/windows-dev/' + asset + '" download="' + asset + '"');
      }
      return html;
    },
  }],
  publicDir: path.resolve(__dirname, 'website/public'),
  build: {
    outDir: path.resolve(__dirname, 'dist-web'),
    emptyOutDir: true,
    assetsInlineLimit: 4096,
  },
});
