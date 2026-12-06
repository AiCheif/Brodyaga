(() => {
  const panel = document.getElementById('remix-candidate-panel');
  if (!panel) return;
  const get = async path => {
    const r = await fetch(path, {cache: 'no-cache'});
    if (!r.ok) throw Error(path);
    return r.json();
  };
  async function refresh() {
    const {projects} = await get('./Data/remixes/projects.json');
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
        if (video.status !== 'review' || !/^[\w-]{11}$/.test(video.id) || known.has(video.id) || exclusions.get(entry.project.id)?.has(video.id)) continue;
        if (!candidates.has(video.id)) candidates.set(video.id, {...video, projects: []});
        candidates.get(video.id).projects.push(entry.project.title);
      }
    }
    document.getElementById('remix-candidate-summary').textContent = times.length ? `Кандидаты: ${candidates.size}` : 'Кандидаты: ожидается поиск';
    const latest = times.sort().pop();
    document.getElementById('remix-candidate-time').textContent = latest ? `Последний поиск: ${new Date(latest).toLocaleString('ru-RU', {timeZone: 'Europe/Moscow'})} МСК` : 'Ожидается первый автоматический поиск.';
    const list = document.getElementById('remix-candidate-list');
    list.replaceChildren();
    for (const v of [...candidates.values()].sort((a,b) => String(b.publishedAt).localeCompare(String(a.publishedAt)))) {
      const card = document.createElement('p');
      const link = document.createElement('a');
      link.href = `https://www.youtube.com/shorts/${v.id}`;
      link.target = '_blank'; link.rel = 'noopener noreferrer';
      const img = document.createElement('img');
      img.src = `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`;
      img.width = 100; img.loading = 'lazy'; img.alt = '';
      link.append(img, document.createTextNode(` ${v.title || v.id}`));
      card.append(link, document.createTextNode(` — ${v.channelTitle || ''} · ${v.projects.join(', ')}`));
      list.append(card);
    }
    panel.hidden = false;
  }
  refresh().catch(() => {});
  setInterval(() => refresh().catch(() => {}), 60000);
})();
