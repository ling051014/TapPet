const RELEASE_API = 'https://api.github.com/repos/ling051014/KuroCat-TW/releases/tags/windows-dev';
const DOWNLOAD_BASE = 'https://github.com/ling051014/KuroCat-TW/releases/download/windows-dev/';

/** 公開下載，不要求登入或把訪客送至建置頁。首次建置尚無檔案時，按鈕保持停用。 */
export function initWindowsDownloads(): void {
  const status = document.getElementById('windows-dev-status');
  const links = [...document.querySelectorAll<HTMLAnchorElement>('.dev-direct-link[data-release-asset]')];
  if (!status || links.length === 0) return;
  const check = async () => {
    try {
      const response = await fetch(RELEASE_API, { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-cache', signal: AbortSignal.timeout(8000) });
      if (response.status === 404) {
        status.textContent = '首次開發版尚未打包完成';
        return;
      }
      if (!response.ok) throw Error('下載狀態無法取得');
      const release = await response.json() as { assets?: Array<{name: string; state: string}>; draft?: boolean };
      if (release.draft) { status.textContent = '開發版尚未公開'; return; }
      let ready = 0;
      for (const link of links) {
        const name = link.dataset.releaseAsset!;
        if (release.assets?.some(asset => asset.name === name && asset.state === 'uploaded')) {
          link.href = DOWNLOAD_BASE + name;
          link.download = name;
          link.removeAttribute('aria-disabled');
          ready++;
        }
      }
      status.textContent = ready === links.length ? '開發版可下載' : ready ? '部分下載檔案已就緒' : '開發版尚未打包完成';
    } catch {
      // 不將未知狀態冒稱檔案不存在，也不提供跳往 Actions 的替代按鈕。
      status.textContent = '無法確認下載狀態，請重新整理頁面';
    }
  };
  void check();
}
