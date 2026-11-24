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
    if (root.hidden || job.finished || job.shot.hidden || job.shot.closest('.state-skin-row')?.hasAttribute('hidden')) {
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
      engine.setKeyboardConfig('laptop', 'cat');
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
  const modeFilter = makeFilter('gallery-mode-filter', '模式', [{ id: '2d', name: '2.5D 手繪' }, { id: '3d', name: '3D 立體' }], '2d');
  const skinFilter = makeFilter('gallery-skin-filter', '外觀', [{ id: 'all', name: '全部外觀' }, ...BUILTIN_WEB_CATS], 'all');
  const stateFilter = makeFilter('gallery-state-filter', '狀態', [{ id: 'all', name: '全部狀態' }, ...STATES], 'idle');
  const count = document.createElement('span');
  count.className = 'state-gallery-count';
  count.setAttribute('role', 'status');
  toolbar.appendChild(count);

  // 3D 外觀與原本 2.5D 全狀態共用圖鑑位置，不再另展開八大列。
  const grid3d = document.createElement('div');
  grid3d.id = 'gallery-3d-grid';
  grid3d.className = 'state-gallery-grid';
  grid3d.setAttribute('aria-label', '3D 立體貓咪外觀');
  grid3d.hidden = true;
  root.after(grid3d);
  const cards3d = BUILTIN_WEB_CATS.map(skin => {
    const card = document.createElement('article');
    card.className = 'appearance3d-card';
    const heading = document.createElement('h3');
    heading.textContent = skin.name;
    const button = document.createElement('button');
    button.type = 'button'; button.disabled = true;
    button.textContent = '預覽產生中';
    button.setAttribute('aria-label', '放大 3D 預覽：' + skin.name);
    card.append(heading, button); grid3d.append(card);
    return { skin, card, button, source: '' };
  });
  let renderer3d: import('../../src/catEngine3d').KuroCatEngine3D | null = null;
  let running3d = false;
  const generate3d = async () => {
    if (running3d || modeFilter.value !== '3d') return;
    running3d = true;
    try {
      if (!renderer3d) {
        const { KuroCatEngine3D } = await import('../../src/catEngine3d');
        const stage3d = document.createElement('div');
        stage3d.className = 'state-render-stage';
        stage3d.setAttribute('aria-hidden', 'true');
        const canvas3d = document.createElement('canvas');
        canvas3d.style.width = '380px'; canvas3d.style.height = '390px';
        stage3d.append(canvas3d); document.body.append(stage3d);
        renderer3d = new KuroCatEngine3D(canvas3d, { embedded: true });
      }
      for (const item of cards3d) {
        if (modeFilter.value !== '3d') break;
        if (item.card.hidden || item.source) continue;
        await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
        if (modeFilter.value !== '3d' || item.card.hidden) continue;
        const source = renderer3d.captureAppearancePreview(item.skin);
        item.source = source;
        const img = document.createElement('img');
        img.alt = item.skin.name + '的 3D 立體外觀'; img.src = source;
        item.button.replaceChildren(img); item.button.disabled = false;
        item.button.addEventListener('click', () => {
          large.src = source; large.alt = img.alt;
          title.textContent = item.skin.name + ' · 3D 立體';
          dialog.showModal();
        });
      }
    } catch (error) {
      console.warn('3D 外觀預覽無法產生', error);
      cards3d.forEach(item => { if (!item.source) item.button.textContent = '此裝置無法產生 3D 預覽'; });
    } finally {
      running3d = false;
    }
  };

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
    meta.textContent = `${STATES.length} 種預覽狀態 · 筆電鍵盤`;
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
    if (root.hidden) return;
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
    const is3d = modeFilter.value === '3d';
    root.hidden = is3d; grid3d.hidden = !is3d;
    stateFilter.disabled = is3d;
    stateFilter.closest('label')?.toggleAttribute('hidden', is3d);
    if (is3d) {
      cards3d.forEach(item => { item.card.hidden = skinFilter.value !== 'all' && skinFilter.value !== item.skin.id; });
      count.textContent = cards3d.filter(item => !item.card.hidden).length + ' 款 3D 外觀 · 待機預覽';
      void generate3d();
      return;
    }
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
  modeFilter.addEventListener('change', updateGallery);
  document.getElementById('preview-3d-link')?.addEventListener('click', () => {
    modeFilter.value = '3d';
    updateGallery();
  });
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
