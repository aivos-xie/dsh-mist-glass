(() => {
  const walls = [
    {id:'sea', name:'深海', file:'wall/sea.webp', ink:'light'},
    {id:'dune', name:'流沙', file:'wall/dune.webp', ink:'light'},
    {id:'0', name:'晴川', file:'wall/0.webp', ink:'dark'},
    {id:'2', name:'青岚', file:'wall/2.webp', ink:'dark'},
    {id:'3', name:'冰绡', file:'wall/3.webp', ink:'light'},
    {id:'4', name:'绯缎', file:'wall/4.webp', ink:'light'},
    {id:'1', name:'暮霞', file:'wall/1.webp', ink:'dark'},
    {id:'5', name:'潮汐', file:'wall/5.webp', ink:'light'},
  ];
  const hues = {auto:'随壁纸自动配色', sky:'晴蓝', aqua:'湖青', gold:'琥珀', rose:'蔷薇', iris:'藤紫'};
  const types = {normal:'标准', clear:'醒目', bold:'加粗'};
  const params = new URLSearchParams(location.search);
  const state = {
    wall: walls.find(w => w.id === params.get('wall'))?.id || 'sea',
    hue: hues[params.get('hue')] ? params.get('hue') : 'auto',
    type: types[params.get('type')] ? params.get('type') : 'clear',
    settings: params.get('settings') === '1',
    compare: params.get('compare') === 'old' ? 'old' : 'new',
    fullscreen: false,
  };
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const stage = $('#stage-shell');
  const drawer = $('#settings-drawer');
  const settingsToggle = $('#settings-toggle');
  const compareToggle = $('#compare-toggle');
  const fullscreenToggle = $('#fullscreen-toggle');
  const blurRange = $('#blur-range'), fogRange = $('#fog-range'), whiteRange = $('#white-range'), satRange = $('#sat-range');

  function wallById(id) { return walls.find(w => w.id === id) || walls[0]; }

  function makeWallButtons(container, compact = false) {
    container.innerHTML = '';
    for (const wall of walls) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'wall-chip';
      button.dataset.wall = wall.id;
      button.title = wall.name;
      button.setAttribute('aria-label', wall.name);
      button.style.backgroundImage = `url("${wall.file}")`;
      container.append(button);
    }
  }

  function makeHueButtons(container) {
    container.innerHTML = '';
    for (const [id, label] of Object.entries(hues)) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.hue = id;
      button.textContent = label;
      button.setAttribute('aria-pressed', String(id === state.hue));
      container.append(button);
    }
  }

  makeWallButtons($('#toolbar-walls'));
  makeWallButtons($('#drawer-walls'), true);
  makeHueButtons($('#drawer-hues'));

  function setPressed(selector, attribute, value) {
    $$(selector).forEach(button => button.setAttribute('aria-pressed', String(button.dataset[attribute] === value)));
  }

  function applyWallpaper(id, options = {}) {
    const wall = wallById(id);
    state.wall = wall.id;
    const ink = wall.ink;
    document.body.dataset.ink = ink;
    stage.style.setProperty('--preview-wall', `url("${wall.file}")`);
    setPressed('[data-wall]', 'wall', wall.id);
    if (!options.keepHue) {
      // Choosing a new wallpaper returns to automatic ink for predictable preview.
      state.hue = params.get('hue') || state.hue || 'auto';
    }
    renderLabels();
  }

  function setHue(id) {
    if (!hues[id]) return;
    state.hue = id;
    document.body.dataset.hue = id;
    setPressed('[data-hue]', 'hue', id);
    renderLabels();
  }

  function setType(type) {
    if (!types[type]) return;
    state.type = type;
    document.body.dataset.type = type;
    setPressed('[data-type]', 'type', type);
  }

  function renderLabels() {
    const wall = wallById(state.wall);
    const inkLabel = wall.ink === 'light' ? '浅色字' : '深色字';
    const hueLabel = state.hue === 'auto' ? `随壁纸自动配色 · ${inkLabel}` : `${hues[state.hue]} · ${inkLabel}`;
    $('#current-wall-name').textContent = wall.name;
    $('#current-ink-name').textContent = hueLabel;
    $('#drawer-status').textContent = hueLabel;
  }

  function renderSettings(open = state.settings) {
    state.settings = open;
    drawer.hidden = !open;
    settingsToggle.setAttribute('aria-pressed', String(open));
    settingsToggle.classList.toggle('active', open);
  }

  function renderCompare() {
    stage.dataset.compare = state.compare;
    compareToggle.setAttribute('aria-pressed', String(state.compare === 'old'));
    compareToggle.textContent = state.compare === 'old' ? '退出原版对比' : '原版对比';
  }

  function renderFullscreen() {
    stage.classList.toggle('fullscreen', state.fullscreen);
    fullscreenToggle.setAttribute('aria-pressed', String(state.fullscreen));
    fullscreenToggle.classList.toggle('active', state.fullscreen);
  }

  function syncSliders() {
    const blur = Number(blurRange.value), fog = Number(fogRange.value), white = Number(whiteRange.value), sat = Number(satRange.value);
    document.body.style.setProperty('--preview-blur', `${blur}px`);
    document.body.style.setProperty('--preview-fog', String(fog / 100));
    document.body.style.setProperty('--preview-white', String(white / 100));
    document.body.style.setProperty('--preview-sat', `${sat}%`);
    $('#blur-out').textContent = `${blur} px`;
    $('#fog-out').textContent = `${fog}%`;
    $('#white-out').textContent = `${white}%`;
    $('#sat-out').textContent = `${sat}%`;
  }

  document.addEventListener('click', event => {
    const wallButton = event.target.closest('button[data-wall]');
    if (wallButton) { applyWallpaper(wallButton.dataset.wall, {keepHue: true}); return; }
    const hueButton = event.target.closest('button[data-hue]');
    if (hueButton) { setHue(hueButton.dataset.hue); return; }
    const typeButton = event.target.closest('button[data-type]');
    if (typeButton) { setType(typeButton.dataset.type); return; }
  });

  settingsToggle.addEventListener('click', () => renderSettings(!state.settings));
  $('#settings-close').addEventListener('click', () => renderSettings(false));
  compareToggle.addEventListener('click', () => { state.compare = state.compare === 'old' ? 'new' : 'old'; renderCompare(); });
  fullscreenToggle.addEventListener('click', async () => {
    state.fullscreen = !state.fullscreen;
    renderFullscreen();
    if (state.fullscreen && stage.requestFullscreen && !document.fullscreenElement) {
      try { await stage.requestFullscreen(); } catch {}
    } else if (!state.fullscreen && document.fullscreenElement) {
      try { await document.exitFullscreen(); } catch {}
    }
  });
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && state.fullscreen) { state.fullscreen = false; renderFullscreen(); }
  });
  [blurRange, fogRange, whiteRange, satRange].forEach(input => input.addEventListener('input', syncSliders));
  $('#copy-install').addEventListener('click', async event => {
    const text = $('.code-card pre').innerText;
    try { await navigator.clipboard.writeText(text); event.currentTarget.textContent = '已复制'; setTimeout(() => event.currentTarget.textContent = '复制', 1400); }
    catch { event.currentTarget.textContent = '请手动复制'; setTimeout(() => event.currentTarget.textContent = '复制', 1400); }
  });

  // Seed state from URL so screenshots and shared preview links are deterministic.
  document.body.dataset.hue = state.hue;
  document.body.dataset.type = state.type;
  if (params.get('fog')) fogRange.value = params.get('fog');
  if (params.get('blur')) blurRange.value = params.get('blur');
  if (params.get('white')) whiteRange.value = params.get('white');
  if (params.get('sat')) satRange.value = params.get('sat');
  applyWallpaper(state.wall, {keepHue: true});
  setHue(state.hue);
  setType(state.type);
  syncSliders();
  renderSettings(state.settings);
  renderCompare();
  renderFullscreen();

  window.previewApp = {
    state,
    setWallpaper(id) { applyWallpaper(id, {keepHue: true}); },
    setHue,
    setType,
    setSettings: renderSettings,
    setCompare(mode) { state.compare = mode === 'old' ? 'old' : 'new'; renderCompare(); },
    setFullscreen(on) { state.fullscreen = !!on; renderFullscreen(); },
    setFog(value) { fogRange.value = String(value); syncSliders(); },
  };
})();
