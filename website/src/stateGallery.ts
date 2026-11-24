import { KuroCatEngine } from '../../src/catEngine';
import { BUILTIN_WEB_CATS } from './builtinCats';
import { PREVIEW_STATES } from '../../src/previewStates';

/**
 * 所有已登錄狀態共用正式桌寵 Canvas 繪圖器，不是手繪示意圖。
 * 在畫廊可見時逐張渲染 WebP；不監聽全域鍵盤、不儲存使用者輸入。
 */
const STATES = PREVIEW_STATES;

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

  type Task = { img: HTMLImageElement; trigger: HTMLButtonElement; shot: HTMLElement; skinId: string; stateId: PreviewId; queued: boolean; finished: boolean };
  const queue: Task[] = [];
  let working = false;

  const renderNext = () => {
    const job = queue.shift();
    if (!job) {
      working = false;
      // 保留離屏畫布，以便切換到尚未產生的狀態。
      return;
    }
    job.queued = false;
    if (job.finished || job.shot.hidden || job.shot.closest('.state-skin-row')?.hasAttribute('hidden')) {
      window.requestAnimationFrame(renderNext);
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
      job.shot.classList.add('ready');
      job.trigger.disabled = false;
    } catch (error) {
      console.error('預覽渲染失敗', skin.id, job.stateId, error);
      job.img.alt += '（產生失敗）';
      job.shot.classList.add('failed');
    }
    job.finished = true;
    window.requestAnimationFrame(renderNext);
  };
  const schedule = () => {
    if (!working && queue.length > 0) {
      working = true;
      window.requestAnimationFrame(renderNext);
    }
  };

  // 預設只比較八款待機外觀；需要時再切換其他狀態或完整圖鑑。
  const makeFilter = (id: string, label: string, options: readonly { id: string; name: string }[], initial: string) => {
    const field = document.createElement('label');
    field.className = 'state-gallery-field';
    const text = document.createElement('span');
    text.textContent = label;
    const select = document.createElement('select');
    select.id = id;
    options.forEach((option) => select.add(new Option(option.name, option.id)));
    select.value = initial;
    field.append(text, select);
    toolbar.appendChild(field);
    return select;
  };
  const skinFilter = makeFilter('gallery-skin-filter', '外觀', [{ id: 'all', name: '全部外觀' }, ...BUILTIN_WEB_CATS], 'all');
  const stateFilter = makeFilter('gallery-state-filter', '狀態', [{ id: 'all', name: '全部狀態' }, ...STATES], 'idle');
  const count = document.createElement('span');
  count.className = 'state-gallery-count';
  count.setAttribute('role', 'status');
  toolbar.appendChild(count);

  const rows: Array<{ row: HTMLElement; skinId: string; tasks: Task[] }> = [];
  const visibleRows = new Set<HTMLElement>();
  BUILTIN_WEB_CATS.forEach((skin) => {
    const row = document.createElement('article');
    row.className = 'state-skin-row';
    const header = document.createElement('header');
    header.className = 'state-skin-heading';
    const heading = document.createElement('h3');
    heading.textContent = `${skin.emoji || '🐱'} ${skin.name}`;
    const meta = document.createElement('span');
    meta.textContent = `${STATES.length} 種預覽狀態 · 65% 鍵盤`;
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
      trigger.disabled = true;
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
      tasks.push({ img, trigger, shot, skinId: skin.id, stateId: state.id, queued: false, finished: false });
    });

    row.append(header, grid);
    root.appendChild(row);
    rows.push({ row, skinId: skin.id, tasks });
  });

  const scheduleVisible = () => {
    rows.forEach(({ row, tasks }) => {
      if (row.hidden || !visibleRows.has(row)) return;
      tasks.forEach((task) => {
        if (task.shot.hidden || task.queued || task.finished) return;
        task.queued = true;
        queue.push(task);
      });
    });
    schedule();
  };

  const updateGallery = () => {
    // 取消還沒開始、現在也不需要的工作；已產生的圖仍可重用。
    queue.splice(0).forEach((task) => { task.queued = false; });
    const allStates = stateFilter.value === 'all';
    root.classList.toggle('show-all-states', allStates);
    let catCount = 0;
    let shotCount = 0;
    rows.forEach(({ row, skinId, tasks }) => {
      row.hidden = skinFilter.value !== 'all' && skinFilter.value !== skinId;
      if (!row.hidden) catCount++;
      tasks.forEach((task) => {
        task.shot.hidden = !allStates && task.stateId !== stateFilter.value;
        if (!row.hidden && !task.shot.hidden) shotCount++;
      });
    });
    count.textContent = `${catCount} 款外觀 · ${shotCount} 張預覽`;
    scheduleVisible();
  };
  skinFilter.addEventListener('change', updateGallery);
  stateFilter.addEventListener('change', updateGallery);
  updateGallery();

  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      const row = entry.target as HTMLElement;
      if (entry.isIntersecting) visibleRows.add(row);
      else visibleRows.delete(row);
    });
    scheduleVisible();
  }, { rootMargin: '240px 0px' });
  rows.forEach(({ row }) => observer.observe(row));

  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
}
