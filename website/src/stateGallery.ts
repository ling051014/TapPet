import { KuroCatEngine } from '../../src/catEngine';
import { BUILTIN_WEB_CATS } from './builtinCats';

/**
 * 九態使用與正式桌寵相同的 Canvas 繪圖器，不是手繪示意圖。
 * 在畫廊可見時逐張渲染 WebP；不監聽全域鍵盤、不儲存使用者輸入。
 */
const STATES = [
  { id: 'idle', name: '待機', detail: '自然呼吸與坐姿' },
  { id: 'look-up', name: '左上追視', detail: '頭部與雙眼視差' },
  { id: 'look-down', name: '右下追視', detail: '不同角度的轉頭' },
  { id: 'hunt', name: '捕獵', detail: '大圓瞳、伏身與尾巴' },
  { id: 'three-keys', name: '三鍵齊按', detail: '兩前爪與後腳協作' },
  { id: 'combo', name: '鍵鼠並用', detail: '左爪滑鼠、右爪與後腳' },
  { id: 'pet', name: '摸頭', detail: '閉眼與微光效果' },
  { id: 'sleep', name: '睡眠', detail: '閒置後閉眼與 Z' },
  { id: 'privacy', name: '密碼防窺', detail: '閉眼及鍵盤遮罩' },
] as const;

type PreviewId = (typeof STATES)[number]['id'];

export function initStateGallery(): void {
  const root = document.getElementById('state-gallery-grid');
  const toolbar = document.getElementById('state-gallery-filters');
  if (!root || !toolbar) return;

  // 固定尺寸的離屏 DOM 畫布，仍使用完整的正式繪圖流程。
  const stage = document.createElement('div');
  stage.className = 'state-render-stage';
  stage.setAttribute('aria-hidden', 'true');
  const canvas = document.createElement('canvas');
  canvas.style.width = '380px';
  canvas.style.height = '390px';
  stage.appendChild(canvas);
  document.body.appendChild(stage);

  const dialog = document.createElement('dialog');
  dialog.className = 'state-preview-dialog';
  dialog.setAttribute('aria-label', '桌寵狀態放大預覽');
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'state-dialog-close';
  close.textContent = '×';
  close.setAttribute('aria-label', '關閉預覽');
  close.addEventListener('click', () => dialog.close());
  const large = document.createElement('img');
  large.alt = '';
  const title = document.createElement('p');
  title.className = 'state-dialog-title';
  dialog.append(close, large, title);
  document.body.appendChild(dialog);

  type Task = { img: HTMLImageElement; skinId: string; stateId: PreviewId };
  const queue: Task[] = [];
  let working = false;

  const renderNext = () => {
    const job = queue.shift();
    if (!job) {
      working = false;
      // 未進入畫面的貓咪仍會稍後需要這塊 DOM 畫布；全部完成才釋放。
      if (rows.every((item) => item.started)) stage.remove();
      return;
    }
    const skin = BUILTIN_WEB_CATS.find((item) => item.id === job.skinId);
    if (!skin) {
      window.requestAnimationFrame(renderNext);
      return;
    }
    try {
      const engine = new KuroCatEngine(canvas, { embedded: true, snapshot: true });
      engine.setCatAppearance(skin.id, skin);
      engine.setKeyboardConfig('65', 'cat');
      engine.renderStatePreview(job.stateId);
      job.img.src = canvas.toDataURL('image/webp', 0.86);
      job.img.classList.add('ready');
      job.img.closest('.state-shot')?.classList.add('ready');
    } catch (error) {
      console.error('預覽渲染失敗', skin.id, job.stateId, error);
      job.img.alt += '（產生失敗）';
    }
    window.requestAnimationFrame(renderNext);
  };
  const schedule = () => {
    if (!working && queue.length > 0) {
      working = true;
      window.requestAnimationFrame(renderNext);
    }
  };

  // 全部狀態與單一狀態：前者比姿態，後者一次比較全部六款皮膚。
  const filters = [{ id: 'all', name: '全部狀態' }, ...STATES];
  filters.forEach((filter) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'state-filter' + (filter.id === 'all' ? ' active' : '');
    btn.textContent = filter.name;
    btn.dataset.filter = filter.id;
    btn.setAttribute('aria-pressed', String(filter.id === 'all'));
    btn.addEventListener('click', () => {
      toolbar.querySelectorAll<HTMLButtonElement>('.state-filter').forEach((item) => {
        const selected = item.dataset.filter === filter.id;
        item.classList.toggle('active', selected);
        item.setAttribute('aria-pressed', String(selected));
      });
      root.querySelectorAll<HTMLElement>('.state-shot').forEach((shot) => {
        shot.hidden = filter.id !== 'all' && shot.dataset.stateId !== filter.id;
      });
    });
    toolbar.appendChild(btn);
  });

  const rows: Array<{ row: HTMLElement; tasks: Task[]; started: boolean }> = [];
  BUILTIN_WEB_CATS.forEach((skin) => {
    const row = document.createElement('article');
    row.className = 'state-skin-row';
    const header = document.createElement('header');
    header.className = 'state-skin-heading';
    const heading = document.createElement('h3');
    heading.textContent = `${skin.emoji || '🐱'} ${skin.name}`;
    const meta = document.createElement('span');
    meta.textContent = '9 種預覽狀態 · 65% 鍵盤';
    header.append(heading, meta);
    const grid = document.createElement('div');
    grid.className = 'state-shot-grid';
    const tasks: Task[] = [];

    STATES.forEach((state) => {
      const shot = document.createElement('figure');
      shot.className = 'state-shot';
      shot.dataset.stateId = state.id;
      const trigger = document.createElement('button');
      trigger.type = 'button';
      trigger.className = 'state-shot-trigger';
      trigger.setAttribute('aria-label', `放大預覽：${skin.name}－${state.name}`);
      const img = document.createElement('img');
      img.alt = `${skin.name}的${state.name}狀態`;
      img.loading = 'lazy';
      img.decoding = 'async';
      img.width = 380;
      img.height = 390;
      trigger.addEventListener('click', () => {
        if (!img.src) return;
        large.src = img.src;
        large.alt = img.alt;
        title.textContent = `${skin.name} · ${state.name}｜${state.detail}`;
        dialog.showModal();
      });
      trigger.appendChild(img);
      const caption = document.createElement('figcaption');
      const stateName = document.createElement('strong');
      stateName.textContent = state.name;
      const description = document.createElement('span');
      description.textContent = state.detail;
      caption.append(stateName, description);
      shot.append(trigger, caption);
      grid.appendChild(shot);
      tasks.push({ img, skinId: skin.id, stateId: state.id });
    });

    row.append(header, grid);
    root.appendChild(row);
    rows.push({ row, tasks, started: false });
  });

  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      const target = rows.find((item) => item.row === entry.target);
      if (!target || target.started) return;
      target.started = true;
      queue.push(...target.tasks);
      observer.unobserve(target.row);
      schedule();
    });
  }, { rootMargin: '600px 0px' });
  rows.forEach(({ row }) => observer.observe(row));

  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
}
