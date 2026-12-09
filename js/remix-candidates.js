(() => {
  const panel = document.getElementById('remix-candidate-panel');
  if (!panel || ['tiktok','all'].includes(new URLSearchParams(location.search).get('platform'))) return;
  const storageKey = 'brodyaga-candidate-decisions-v1';
  let decisions = {};
  try { decisions = JSON.parse(localStorage.getItem(storageKey) || '{}'); } catch {}
  const save = () => localStorage.setItem(storageKey, JSON.stringify(decisions));
  const button = (label, action) => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.onclick = action; return b;
  };
  const get = async path => {
    const r = await fetch(path, {cache: 'no-cache'});
    if (!r.ok) throw Error(path);
    return r.json();
  };
  async function refresh() {
    const {projects} = await get('./Data/remixes/projects.json');
    const rules = await get('./Data/remixes/candidate-rules.json');
    const ignored = new Set(rules.ignoredVideoIds || []);
    const excludedChannels = new Set(rules.excludedDiscoveryChannelIds || []);
    const foreign = title => (rules.foreignHandles || []).some(h => new RegExp(h.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\w.-])', 'i').test(title || ''));
    const reports = await Promise.all(projects.filter(p => !p.hidden && !p.hiddenInInterface).map(async p => {
      try { return {project: p, report: await get(`./Data/remixes/${p.id}/candidates.json`)}; }
      catch { return null; }
    }));
    const known = new Set();
    const exclusions = new Map();
    await Promise.all(projects.map(async p => {
      const [ranking, config] = await Promise.all([get(`./${p.ranking}`).catch(() => null), get(`./${p.sources}`).catch(() => null)]);
      const excluded = new Set(config?.excludeVideoIds || []);
      exclusions.set(p.id, excluded);
      for (const id of [...(config?.manualVideoIds || []), ...(ranking?.videos || []).map(v => v.id)]) if (!excluded.has(id)) known.add(id);
    }));
    const candidates = new Map();
    const times = [];
    for (const entry of reports.filter(Boolean)) {
      times.push(entry.report.updatedAt);
      for (const video of entry.report.candidates || []) {
        if (video.status !== 'review' || !/^[\w-]{11}$/.test(video.id) || known.has(video.id) || exclusions.get(entry.project.id)?.has(video.id) || excludedChannels.has(video.channelId)) continue;
        if (!candidates.has(video.id)) candidates.set(video.id, {...video, projects: []});
        candidates.get(video.id).projects.push(entry.project.title);
      }
    }
    document.getElementById('remix-candidate-summary').textContent = times.length ? `Кандидаты: ${candidates.size}` : 'Кандидаты: ожидается поиск';
    const latest = times.sort().pop();
    document.getElementById('remix-candidate-time').textContent = latest ? `Последний поиск: ${new Date(latest).toLocaleString('ru-RU', {timeZone: 'Europe/Moscow'})} МСК` : 'Ожидается первый автоматический поиск.';
    const list = document.getElementById('remix-candidate-list');
    const selected = new Map([...list.querySelectorAll('select[data-candidate-id]')].map(s => [s.dataset.candidateId, s.value]));
    list.replaceChildren();
    for (const [id, v] of candidates) if (ignored.has(id) || foreign(v.title)) candidates.delete(id);
    for (const id of Object.keys(decisions)) if (known.has(id) || ignored.has(id)) delete decisions[id];
    save();
    const pending = [...candidates.values()].filter(v => !decisions[v.id]);
    document.getElementById('remix-candidate-summary').textContent = `Кандидаты: ${pending.length} · решений: ${Object.keys(decisions).length}`;
    const controls = document.createElement('div');
    controls.className = 'candidate-toolbar';
    controls.append(button('Скачать решения', () => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify({decisions: Object.values(decisions)}, null, 2)], {type:'application/json'}));
      a.download = 'candidate-decisions.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }), ' ', button('Отменить последнее решение', () => {
      const id = Object.keys(decisions).pop(); if (id) { delete decisions[id]; save(); refresh(); }
    }));
    list.append(controls);
    const hint = document.createElement('small');
    hint.className = 'candidate-hint';
    hint.textContent = 'Решения сохраняются в браузере. После разбора скачайте JSON и примените его в проекте.';
    list.append(hint);
    for (const v of pending.sort((a,b) => String(b.publishedAt).localeCompare(String(a.publishedAt)))) {
      const card = document.createElement('article');
      card.className = 'candidate-card';
      const link = document.createElement('a');
      link.className = 'candidate-thumb';
      link.href = `https://www.youtube.com/shorts/${v.id}`;
      link.target = '_blank'; link.rel = 'noopener noreferrer';
      link.setAttribute('aria-label', `Смотреть: ${v.title || v.id}`);
      const img = document.createElement('img');
      img.src = `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`;
      img.width = 100; img.loading = 'lazy'; img.alt = '';
      link.append(img);
      const content = document.createElement('div'); content.className = 'candidate-content';
      const title = document.createElement('a'); title.className = 'candidate-title';
      title.href = link.href; title.target = '_blank'; title.rel = 'noopener noreferrer'; title.textContent = v.title || v.id;
      const meta = document.createElement('div'); meta.className = 'candidate-meta';
      meta.textContent = [v.channelTitle, v.publishedAt ? new Date(v.publishedAt).toLocaleDateString('ru-RU', {timeZone:'Europe/Moscow'}) : '', v.durationSeconds ? `${Math.round(v.durationSeconds)} сек.` : ''].filter(Boolean).join(' · ');
      content.append(title, meta);
      const select = document.createElement('select');
      select.dataset.candidateId = v.id;
      select.setAttribute('aria-label', 'Проект и категория');
      select.add(new Option('Выбрать проект…', ''));
      for (const p of projects.filter(p => !p.hidden && !p.hiddenInInterface)) {
        if (p.categories) for (const [key, name] of Object.entries(p.categories)) select.add(new Option(`${p.title}: ${name}`, `${p.id}:${key}`));
        else select.add(new Option(p.title, p.id));
      }
      const accept = button('Принять', () => {
        if (!select.value) return;
        const [projectId, category] = select.value.split(':');
        decisions[v.id] = {id:v.id, action:'accept', projectId, ...(category ? {category} : {})}; save(); refresh();
      });
      select.value = selected.get(v.id) || '';
      accept.className = 'candidate-accept';
      accept.disabled = !select.value;
      select.addEventListener('change', () => { accept.disabled = !select.value; });
      const skip = button('Пропустить навсегда', () => {
        decisions[v.id] = {id:v.id, action:'ignore'}; save(); refresh();
      });
      skip.className = 'candidate-skip';
      const actions = document.createElement('div'); actions.className = 'candidate-actions';
      actions.append(select, accept, skip);
      content.append(actions);
      card.append(link, content);
      list.append(card);
    }
    panel.hidden = false;
  }
  refresh().catch(() => {});
  setInterval(() => refresh().catch(() => {}), 60000);
})();
