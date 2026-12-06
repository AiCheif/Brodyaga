(() => {
  'use strict';
  const tg = window.Telegram?.WebApp;
  const cloud = tg?.CloudStorage;
  const api = () => window.ClubnikaAudio;
  const event = (name, params) => window.BrodyagaAnalytics?.event(name, params);

  if (tg) {
    document.body.classList.add('is-tg');
    tg.ready();
    tg.expand();
    tg.disableVerticalSwipes?.();
    tg.setHeaderColor?.('#15080a');
    tg.setBackgroundColor?.('#15080a');
  }
  const haptic = (type = 'light') => tg?.HapticFeedback?.impactOccurred(type);

  // Хранилище: Telegram CloudStorage (с откатом на localStorage для браузера)
  const kv = {
    get: key => new Promise(res => {
      if (cloud && tg.isVersionAtLeast('6.9')) {
        cloud.getItem(key, (err, val) => res(!err && val ? val : null));
      } else {
        res(localStorage.getItem('tg-audio-' + key));
      }
    }),
    set: (key, val) => new Promise((res, rej) => {
      const str = String(val);
      if (cloud && tg.isVersionAtLeast('6.9')) {
        cloud.setItem(key, str, (err, ok) => (err ? rej(err) : res(ok)));
      } else {
        localStorage.setItem('tg-audio-' + key, str);
        res(true);
      }
    }),
    remove: key => new Promise(res => {
      if (cloud && tg.isVersionAtLeast('6.9')) {
        cloud.removeItem(key, () => res());
      } else {
        localStorage.removeItem('tg-audio-' + key);
        res();
      }
    })
  };

  const store = {
    index: [],
    tracks: new Map(),
    async load() {
      try { this.index = JSON.parse((await kv.get('pl_index')) || '[]'); }
      catch { this.index = []; }
      await Promise.all(this.index.map(async pl => {
        try { this.tracks.set(pl.id, JSON.parse((await kv.get('pl_' + pl.id)) || '[]')); }
        catch { this.tracks.set(pl.id, []); }
      }));
    },
    async create(name) {
      const clean = name.trim().slice(0, 40);
      if (!clean) return null;
      const id = Date.now().toString(36);
      this.index.unshift({ id, name: clean });
      this.tracks.set(id, []);
      await kv.set('pl_index', JSON.stringify(this.index));
      await kv.set('pl_' + id, '[]');
      event('tg_playlist_create');
      return id;
    },
    async remove(id) {
      this.index = this.index.filter(p => p.id !== id);
      this.tracks.delete(id);
      await kv.set('pl_index', JSON.stringify(this.index));
      await kv.remove('pl_' + id);
      event('tg_playlist_delete');
    },
    async toggle(plId, trackId) {
      const cur = this.tracks.get(plId) || [];
      const has = cur.includes(trackId);
      const next = has ? cur.filter(id => id !== trackId) : [...cur, trackId];
      const json = JSON.stringify(next);
      if (json.length > 4000) throw new Error('Лимит треков в плейлисте (~450)');
      this.tracks.set(plId, next);
      await kv.set('pl_' + plId, json);
      event(has ? 'tg_playlist_track_remove' : 'tg_playlist_track_add', {track_id: trackId});
      return !has;
    }
  };

  // Элементы DOM
  const $id = id => document.getElementById(id);
  const tabSongs = $id('audio-mode-songs');
  const tabStreams = $id('audio-mode-streams');
  const tabPlaylists = $id('audio-mode-playlists');
  const catalogControls = $id('audio-catalog-controls');
  const playlistsView = $id('tg-playlists-view');
  const playlistsIndex = $id('tg-playlists-index');
  const playlistsList = $id('tg-playlists-list');
  const playlistDetail = $id('tg-playlist-detail');
  const picker = $id('tg-playlist-picker');

  let activePlId = null;
  let pickerTrackId = null;

  function resolveTracks(ids) {
    const byId = new Map((api()?.getTracks() || []).map(t => [t.id, t]));
    return ids.map(id => byId.get(id)).filter(Boolean);
  }

  // Переключение на вкладку «Плейлисты»
  function showPlaylistsTab(open) {
    tabPlaylists.setAttribute('aria-pressed', String(open));
    catalogControls.hidden = open;
    playlistsView.hidden = !open;
    if (open) {
      tabSongs.setAttribute('aria-pressed', 'false');
      tabStreams.setAttribute('aria-pressed', 'false');
      renderPlaylists();
    }
    syncBackButton();
  }

  tabPlaylists.onclick = () => { event('audio_mode', {mode: 'playlists'}); showPlaylistsTab(true); };
  tabSongs.addEventListener('click', () => showPlaylistsTab(false), true);
  tabStreams.addEventListener('click', () => showPlaylistsTab(false), true);

  function renderPlaylists() {
    if (activePlId) { renderPlaylistDetail(); return; }
    playlistsIndex.hidden = false;
    playlistDetail.hidden = true;
    playlistsList.replaceChildren();

    if (!store.index.length) {
      const empty = document.createElement('p');
      empty.className = 'tg-empty';
      empty.textContent = 'Пока нет плейлистов. Создайте первый выше или добавьте песню через меню «⋯».';
      playlistsList.append(empty);
      return;
    }

    for (const pl of store.index) {
      const count = (store.tracks.get(pl.id) || []).length;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'tg-playlist-card';
      card.innerHTML = `<strong></strong><small></small>`;
      card.querySelector('strong').textContent = pl.name;
      card.querySelector('small').textContent = `${count} трек(ов)`;
      card.onclick = () => { activePlId = pl.id; renderPlaylistDetail(); syncBackButton(); };
      playlistsList.append(card);
    }
  }

  function renderPlaylistDetail() {
    const pl = store.index.find(p => p.id === activePlId);
    if (!pl) { activePlId = null; renderPlaylists(); return; }
    playlistsIndex.hidden = true;
    playlistDetail.hidden = false;

    const list = resolveTracks(store.tracks.get(pl.id) || []);
    $id('tg-pl-title').textContent = pl.name;
    $id('tg-pl-meta').textContent = `${list.length} трек(ов)`;
    $id('tg-pl-play').disabled = $id('tg-pl-shuffle').disabled = $id('tg-pl-send').disabled = !list.length;

    const box = $id('tg-pl-tracks');
    box.replaceChildren();
    if (!list.length) {
      const p = document.createElement('p');
      p.className = 'tg-empty';
      p.textContent = 'В плейлисте пока пусто. Откройте «Песни» и нажмите «⋯» → «Добавить в плейлист».';
      box.append(p);
      return;
    }

    list.forEach((t, idx) => {
      const row = api().rowFor(t);
      // По клику на трек внутри плейлиста запускаем именно очередь этого плейлиста
      row.addEventListener('click', e => {
        if (e.target.closest('button:not(.audio-row-play):not(.audio-track-play),a')) return;
        e.stopImmediatePropagation();
        event('tg_playlist_play', {track_count: list.length, shuffle: 0});
        api().playList(list, false, idx);
      }, true);
      box.append(row);
    });
  }

  $id('tg-pl-back').onclick = () => { activePlId = null; renderPlaylists(); syncBackButton(); };
  $id('tg-pl-play').onclick = () => {
    const list = resolveTracks(store.tracks.get(activePlId) || []);
    event('tg_playlist_play', {track_count: list.length, shuffle: 0});
    haptic('medium');
    api().playList(list, false, 0);
  };
  $id('tg-pl-shuffle').onclick = () => {
    const list = resolveTracks(store.tracks.get(activePlId) || []);
    event('tg_playlist_play', {track_count: list.length, shuffle: 1});
    haptic('medium');
    api().playList(list, true, 0);
  };
  $id('tg-pl-delete').onclick = async () => {
    if (!activePlId) return;
    await store.remove(activePlId);
    activePlId = null;
    haptic('light');
    renderPlaylists();
    syncBackButton();
  };

  // Создание плейлиста
  $id('tg-playlist-create').onsubmit = async e => {
    e.preventDefault();
    const input = $id('tg-playlist-name');
    const id = await store.create(input.value);
    if (id) { input.value = ''; haptic('light'); renderPlaylists(); }
  };

  // Диалог «Добавить в плейлист» из меню трека
  function renderPicker() {
    const list = $id('tg-picker-list');
    list.replaceChildren();
    if (!store.index.length) {
      const p = document.createElement('p');
      p.className = 'tg-empty';
      p.textContent = 'Создайте первый плейлист ниже';
      list.append(p);
      return;
    }
    for (const pl of store.index) {
      const has = (store.tracks.get(pl.id) || []).includes(pickerTrackId);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tg-picker-item';
      btn.textContent = `${has ? '✓ ' : '+ '}${pl.name}`;
      btn.onclick = async () => {
        try {
          const added = await store.toggle(pl.id, pickerTrackId);
          haptic('light');
          api().notify(added ? `Добавлено в «${pl.name}»` : `Удалено из «${pl.name}»`);
          renderPicker();
          if (!playlistsView.hidden) renderPlaylists();
        } catch (err) {
          api().notify(err.message);
        }
      };
      list.append(btn);
    }
  }

  $id('audio-menu-playlist').onclick = () => {
    const t = api()?.getMenuTrack();
    if (!t) return;
    pickerTrackId = t.id;
    $id('tg-picker-title').textContent = t.title;
    api().closeMenu();
    renderPicker();
    picker.showModal();
    syncBackButton();
  };

  $id('tg-picker-create').onsubmit = async e => {
    e.preventDefault();
    const input = $id('tg-picker-new-name');
    const id = await store.create(input.value);
    if (!id) return;
    input.value = '';
    if (pickerTrackId) await store.toggle(id, pickerTrackId);
    haptic('light');
    renderPicker();
    if (!playlistsView.hidden) renderPlaylists();
  };
  $id('tg-picker-close').onclick = () => { picker.close(); syncBackButton(); };

  // Отправка треков в чат Telegram через Worker
  async function sendToChat(ids) {
    if (!tg?.initData) {
      api().notify('Откройте плеер внутри Telegram, чтобы получать треки в чат');
      return;
    }
    api().notify(ids.length > 1 ? `Отправляем ${ids.length} трек(ов) в чат…` : 'Отправляем трек в чат…');
    event('tg_send_attempt', {track_count: ids.length});
    try {
      const res = await fetch(api().base + '/send-to-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ initData: tg.initData, ids })
      });
      let data = {};
      try { data = await res.json(); } catch {}

      if (!res.ok || !data.ok) {
        event('tg_send_error', {track_count: ids.length});
        if (res.status === 401) {
          api().notify('Не удалось подтвердить сессию Telegram. Закройте и заново откройте плеер из чата бота.');
          return;
        }
        if (data.sent > 0) {
          api().notify(`Отправлено ${data.sent} из ${ids.length}. Остальные треки отправьте отдельно.`);
          return;
        }
        if (data.code === 'BOT_BLOCKED') {
          const botUser = tg?.initDataUnsafe?.receiver?.username || 'ClubnikaAudioBot';
          api().notify('Сначала нажмите /start в чате с ботом');
          tg?.openTelegramLink?.(`https://t.me/${botUser}?start=1`);
          return;
        }
        if (res.status === 503 || res.status === 404 || data.error === 'Service unavailable') {
          api().notify('Отправка в чат ещё не настроена на сервере');
          return;
        }
        api().notify(data.error || 'Не удалось отправить трек в чат');
        return;
      }

      haptic('medium');
      if (Number(data.sent) < ids.length) {
        event('tg_send_error', {track_count: ids.length, sent_count: Number(data.sent) || 0});
        api().notify(`Отправлено ${data.sent} из ${ids.length}. Остальные треки отправьте отдельно.`);
        return;
      }
      event('tg_send_success', {track_count: ids.length, sent_count: Number(data.sent) || 0});
      api().notify(`Отправлено в чат с ботом: ${data.sent}`);
    } catch {
      event('tg_send_error', {track_count: ids.length});
      api().notify('Ошибка сети при отправке в чат');
    }
  }

  $id('audio-menu-send').onclick = () => {
    const t = api()?.getMenuTrack();
    api().closeMenu();
    if (t) sendToChat([t.id]);
  };

  $id('tg-pl-send').onclick = () => {
    const ids = (store.tracks.get(activePlId) || []).slice(0, 10);
    if (ids.length) sendToChat(ids);
  };

  // Нативная кнопка «Назад» в шапке Telegram
  const backMarker = 'brodyagaAudioOverlay';
  let removingBackMarker = false;
  function needsBack() {
    return !!topDialog() || (!$id('audio-queue-list').hidden) ||
      $id('audio-dock').classList.contains('is-expanded') || (!playlistsView.hidden && !!activePlId);
  }

  function syncBackButton() {
    const needBack = needsBack();
    if (tg?.BackButton) needBack ? tg.BackButton.show() : tg.BackButton.hide();
    if (needBack) tg?.enableClosingConfirmation?.();
    else tg?.disableClosingConfirmation?.();

    // Some Android WebViews route an OS back gesture through browser history.
    // Keep exactly one same-page entry while an overlay is open.
    if (!removingBackMarker) {
      if (needBack && !window.history.state?.[backMarker]) {
        window.history.pushState({ ...window.history.state, [backMarker]: true }, '');
      } else if (!needBack && window.history.state?.[backMarker]) {
        removingBackMarker = true;
        window.history.back();
      }
    }

  }

  const dialogs = [picker, $id('audio-track-menu'), $id('audio-versions-panel')];
  function topDialog() {
    // The track menu can be opened above the versions dialog.
    return dialogs.find(dialog => dialog.open);
  }

  function goBack() {
    const dialog = topDialog();
    if (dialog) dialog.close();
    else if (!api()?.closeOverlays() && !playlistsView.hidden && activePlId) {
      activePlId = null;
      renderPlaylists();
    }
    syncBackButton();
  }

  window.addEventListener('popstate', () => {
    if (removingBackMarker) {
      removingBackMarker = false;
      syncBackButton();
      return;
    }
    if (!window.history.state?.[backMarker] && needsBack()) goBack();
    else syncBackButton();
  });

  // Keep the native Telegram Back button in sync with all modal entry points.
  const backObserver = new MutationObserver(syncBackButton);
  for (const dialog of dialogs) {
    backObserver.observe(dialog, { attributes: true, attributeFilter: ['open'] });
    dialog.addEventListener('close', syncBackButton);
  }
  backObserver.observe($id('audio-queue-list'), { attributes: true, attributeFilter: ['hidden'] });
  backObserver.observe($id('audio-dock'), { attributes: true, attributeFilter: ['class'] });
  // The player explicitly notifies us immediately after opening or closing a view.
  window.addEventListener('clubnika:navigation-changed', syncBackButton);
  tg?.onEvent?.('activated', () => {
    if (needsBack()) tg?.BackButton?.hide();
    syncBackButton();
  });

  let lastEdgeBack = -Infinity;
  tg?.BackButton?.onClick(() => {
    // Avoid closing a second overlay if the same edge gesture also raised a native event.
    if (performance.now() - lastEdgeBack > 350) goBack();
  });

  // Dismiss bottom sheets by tapping their backdrop, without swallowing taps inside.
  for (const dialog of [picker, $id('audio-track-menu')]) {
    dialog.addEventListener('click', e => {
      if (e.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) goBack();
    });
  }

  // Fallback for WebViews that deliver the edge swipe to the web page instead of Telegram.
  let edgeTouch = null;
  document.addEventListener('touchstart', e => {
    edgeTouch = null;
    if (!needsBack() || e.touches.length !== 1) return;
    const dialog = topDialog();
    const touch = e.touches[0];
    const width = document.documentElement.clientWidth;
    const side = touch.clientX <= 24 ? 1 : touch.clientX >= width - 24 ? -1 : 0;
    if (side) edgeTouch = { dialog, side, x: touch.clientX, y: touch.clientY };
  }, { capture: true, passive: true });
  document.addEventListener('touchcancel', () => { edgeTouch = null; }, { capture: true, passive: true });
  document.addEventListener('touchend', e => {
    const start = edgeTouch;
    edgeTouch = null;
    if (!start || !needsBack() || topDialog() !== start.dialog || !e.changedTouches.length) return;
    const touch = e.changedTouches[0];
    const dx = (touch.clientX - start.x) * start.side;
    const dy = Math.abs(touch.clientY - start.y);
    if (dx < 65 || dx < dy * 1.5) return;
    if (e.cancelable) e.preventDefault();
    e.stopPropagation();
    lastEdgeBack = performance.now();
    goBack();
  }, { capture: true, passive: false });

  document.addEventListener('keydown', e => {
    if ((e.key === 'Escape' || e.key === 'BrowserBack') && topDialog()) {
      e.preventDefault();
      e.stopImmediatePropagation();
      goBack();
    }
  }, true);
  syncBackButton();

  // Открытие ссылок на YouTube во внешнем браузере, чтобы не ломать WebView
  document.addEventListener('click', e => {
    const link = e.target.closest('a[href^="https://www.youtube.com/"]');
    if (!link || !tg?.openLink) return;
    e.preventDefault();
    tg.openLink(link.href);
  });

  // Инициализация
  store.load().then(() => { if (!playlistsView.hidden) renderPlaylists(); });
  window.addEventListener('clubnika:catalog-ready', () => {
    if (!playlistsView.hidden) renderPlaylists();
  });
})();
