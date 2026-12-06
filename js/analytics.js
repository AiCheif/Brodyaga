(() => {
  'use strict';
  const id = 'G-BCEL40JP3T';
  const telegram = document.body.classList.contains('tg-app');
  const key = telegram ? 'brodyaga-tg-analytics-consent-v1' : 'brodyaga-site-analytics-consent-v1';
  const context = telegram ? {app_surface: 'telegram', page_location: location.origin + location.pathname, page_referrer: ''} : {app_surface: 'web'};
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  const debug = local && new URLSearchParams(location.search).get('analyticsDebug') === '1';
  const supported = !local || debug;
  const panel = document.getElementById('analytics-preference');
  const settings = document.getElementById('analytics-settings');
  const audio = document.getElementById('audio-element');
  let enabled = false, initialized = false, track = null, started = false, listened = 0, previousTime = null;
  function send(name, params = {}) {
    if (enabled) window.gtag('event', name, { ...params, ...context, ...(debug ? {debug_mode: true} : {}) });
  }
  function metadata() {
    return track ? {track_id: track.id, song_title: track.title, song_artist: track.artist, stream_date: track.date} : {};
  }
  function flush() {
    const seconds = Math.floor(listened);
    if (seconds > 0 && track) send('audio_listen_time', {...metadata(), listen_seconds: seconds});
    listened = 0;
  }
  window.BrodyagaAnalytics = {
    event: send,
    isEnabled: () => enabled,
    track(value) { flush(); track = value; started = false; previousTime = null; }
  };
  function enable() {
    if (!supported) return;
    enabled = true;
    window['ga-disable-' + id] = false;
    if (initialized) return;
    initialized = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', id, {allow_google_signals: false, allow_ad_personalization_signals: false, ...context, ...(debug ? {debug_mode: true} : {})});
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + id;
    document.head.append(script);
    if (telegram) send('tg_app_open');
    if (matchMedia('(display-mode: standalone)').matches || navigator.standalone === true) send('pwa_open');
  }
  function choice(value) {
    try { localStorage.setItem(key, value); } catch {}
    applyChoice(value);
  }
  function applyChoice(value) {
    if (value === 'yes') enable();
    else { enabled = false; listened = 0; started = false; previousTime = null; window['ga-disable-' + id] = true; }
    panel.hidden = value === 'yes' || value === 'no';
    settings.hidden = false;
    window.dispatchEvent(new CustomEvent('brodyaga:analytics-consent', {detail: {enabled}}));
  }
  if (supported) {
    let saved;
    try {
      saved = localStorage.getItem(key);
      if(!telegram&&saved!=='yes'&&saved!=='no'){
        const audioChoice=localStorage.getItem('brodyaga-analytics-consent'),remixChoice=localStorage.getItem('brodyaga-remix-analytics-consent');
        // Never extend a consent given to just one page to the other page.
        saved=audioChoice==='no'||remixChoice==='no'?'no':audioChoice==='yes'&&remixChoice==='yes'?'yes':null;
        if(saved)localStorage.setItem(key,saved);
      }
    } catch {}
    applyChoice(saved);
    settings.onclick = () => { panel.hidden = !panel.hidden; if(!panel.hidden)document.getElementById('analytics-allow')?.focus(); };
    document.getElementById('analytics-allow').onclick = () => choice('yes');
    document.getElementById('analytics-deny').onclick = () => choice('no');
    window.addEventListener('storage',event=>{if(event.key===key||event.key===null)applyChoice(event.key===key?event.newValue:null);});
    const dock=document.getElementById('audio-dock');
    if(dock){
      const measure=()=>{const rect=dock.getBoundingClientRect();const offset=!dock.hidden&&!dock.classList.contains('is-expanded')?Math.max(0,innerHeight-rect.top+8):0;document.documentElement.style.setProperty('--brodyaga-consent-dock-offset',`${offset}px`);};
      if(typeof ResizeObserver==='function')new ResizeObserver(measure).observe(dock);
      window.addEventListener('resize',measure);measure();
    }
  }
  audio?.addEventListener('playing', () => {
    previousTime = audio.currentTime;
    if (enabled && track && !started) { started = true; send('audio_play', metadata()); }
  });
  audio?.addEventListener('timeupdate', () => {
    const current = audio.currentTime;
    const delta = current - previousTime;
    if (enabled && !audio.paused && !audio.seeking && previousTime !== null && delta > 0 && delta < 2) listened += delta;
    previousTime = current;
    if (listened >= 30) flush();
  });
  audio?.addEventListener('seeking', () => { previousTime = null; });
  audio?.addEventListener('pause', flush);
  audio?.addEventListener('ended', () => { flush(); if (track) send('audio_complete', metadata()); });
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
  window.addEventListener('appinstalled', () => send('pwa_install'));
  document.getElementById('app-install')?.addEventListener('click', () => send('pwa_install_click'));
  document.getElementById('theme-picker')?.addEventListener('change', event => send('theme_change', {theme: event.target.value}));
  document.getElementById('audio-mode-songs')?.addEventListener('click', () => send('audio_mode', {mode:'songs'}));
  document.getElementById('audio-mode-streams')?.addEventListener('click', () => send('audio_mode', {mode:'streams'}));
  document.addEventListener('click', event => {
    if (event.target.closest('a[data-video-player="always"]')) send('stream_video_open');
  });
  let searchTimer;
  document.getElementById('audio-search')?.addEventListener('input', event => {
    clearTimeout(searchTimer);
    if (event.target.value.trim()) searchTimer = setTimeout(() => send('audio_search'), 700);
  });
})();
