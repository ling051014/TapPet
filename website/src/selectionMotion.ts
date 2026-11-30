/**
 * 只負責呈現互斥選擇的滑塊。既有 active / ARIA 與實際功能仍由原控制器管理。
 * 動態測量按鈕而非寫死寬度，支援中文字數、字型載入、響應式版面與鍵盤操作。
 */
export function initSelectionMotion(): void {
  const groups = document.querySelectorAll<HTMLElement>('.seg-control, .backdrop-pills, .platform-tabs');
  groups.forEach((group) => {
    const buttons = Array.from(group.children).filter((child): child is HTMLButtonElement => child instanceof HTMLButtonElement);
    if (buttons.length < 2 || group.querySelector('.selection-thumb')) return;

    const thumb = document.createElement('span');
    thumb.className = 'selection-thumb';
    thumb.setAttribute('aria-hidden', 'true');
    group.prepend(thumb);

    const sync = () => {
      const selected = buttons.find(button => button.classList.contains('active'));
      if (!selected || selected.offsetWidth === 0 || selected.offsetHeight === 0) {
        thumb.hidden = true;
        group.removeAttribute('data-selection-ready');
        return;
      }
      thumb.hidden = false;
      // offsetLeft/Top 是佈局座標，不會被按壓縮放或前一次滑動影響。
      thumb.style.transform = `translate3d(${selected.offsetLeft}px, ${selected.offsetTop}px, 0)`;
      thumb.style.width = `${selected.offsetWidth}px`;
      thumb.style.height = `${selected.offsetHeight}px`;
      group.dataset.selectionReady = 'true';
    };

    // 初次載入直接定位，避免滑塊從左上角或零尺寸飛入。
    sync();
    requestAnimationFrame(() => { group.dataset.selectionMotion = 'true'; });
    // 同一輪 class / ARIA 更新只執行一次，程式自動切換與鍵盤操作也同步。
    const changes = new MutationObserver(sync);
    buttons.forEach(button => changes.observe(button, { attributes: true, attributeFilter: ['class'] }));
    const resize = new ResizeObserver(sync);
    resize.observe(group);
    buttons.forEach(button => resize.observe(button));
  });
}
