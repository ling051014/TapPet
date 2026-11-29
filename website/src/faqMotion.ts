/** 沿用 RealDate FAQ 的高度伸縮、內容淡入淡出與反向切換。 */
export function initFaqMotion(): void {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  document.querySelectorAll<HTMLDetailsElement>('.faq-list > details').forEach(details => {
    const summary = details.querySelector<HTMLElement>(':scope > summary');
    const answer = details.querySelector<HTMLElement>(':scope > .faq-answer');
    if (!summary || !answer) return;

    const originalOverflow = details.style.overflow;
    let desiredOpen = details.open;
    let running: { height: Animation; fade: Animation } | null = null;
    const cancelMotion = () => {
      if (!running) return;
      running.height.onfinish = null;
      running.height.cancel();
      running.fade.cancel();
      running = null;
    };
    const settle = () => {
      cancelMotion();
      details.open = desiredOpen;
      details.classList.remove('is-closing');
      details.style.overflow = originalOverflow;
    };

    summary.addEventListener('click', event => {
      if ((event.target as Element | null)?.closest('a, button')) return;
      // 保留原生 details 的鍵盤與無動畫操作。
      if (reducedMotion.matches || typeof details.animate !== 'function') {
        if (running) settle();
        return;
      }
      event.preventDefault();
      const startHeight = details.getBoundingClientRect().height;
      const reversing = running !== null;
      const startOpacity = reversing ? parseFloat(getComputedStyle(answer).opacity) : (details.open ? 1 : 0);
      desiredOpen = !(reversing ? desiredOpen : details.open);
      cancelMotion();

      // 收合動畫結束前維持 open，避免答案瞬間消失；箭頭立即反向。
      details.classList.toggle('is-closing', !desiredOpen);
      details.open = true;
      const expandedHeight = details.getBoundingClientRect().height;
      const style = getComputedStyle(details);
      const collapsedHeight = summary.getBoundingClientRect().height
        + parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth)
        + parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
      const targetHeight = desiredOpen ? expandedHeight : collapsedHeight;
      if (Math.abs(targetHeight - startHeight) < 1) {
        settle();
        return;
      }

      details.style.overflow = 'hidden';
      const height = details.animate(
        [{ height: `${startHeight}px` }, { height: `${targetHeight}px` }],
        { duration: 260, easing: 'ease-in-out' }
      );
      const fade = answer.animate(
        [{ opacity: startOpacity }, { opacity: desiredOpen ? 1 : 0 }],
        { duration: 210, delay: desiredOpen ? 20 : 0, easing: 'ease-out', fill: 'both' }
      );
      running = { height, fade };
      height.onfinish = () => {
        if (running?.height === height) settle();
      };
    });

    details.addEventListener('toggle', () => {
      if (!running) desiredOpen = details.open;
      else if (!details.open) { desiredOpen = false; settle(); }
    });
    reducedMotion.addEventListener('change', () => {
      if (reducedMotion.matches && running) settle();
    });
  });
}
