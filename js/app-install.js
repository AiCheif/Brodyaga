(() => {
  'use strict';
  const button = document.getElementById('app-install');
  const help = document.getElementById('app-install-help');
  const display = matchMedia('(display-mode: standalone)');
  let promptEvent;
  const installed = () => display.matches || navigator.standalone === true;
  const hide = () => { button.hidden = true; help.hidden = true; };
  if (installed()) hide();
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    promptEvent = event;
    if (!installed()) button.hidden = false;
  });
  window.addEventListener('appinstalled', () => { promptEvent = null; hide(); });
  display.addEventListener?.('change', () => { if (installed()) hide(); });
  button.addEventListener('click', async () => {
    if (promptEvent) {
      const event = promptEvent;
      promptEvent = null;
      try {
        await event.prompt();
        if ((await event.userChoice).outcome === 'accepted') hide();
        return;
      } catch (error) { console.warn('App installation:', error); }
    }
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    help.textContent = ios
      ? 'В Safari нажмите «Поделиться» → «На экран Домой» → «Добавить».'
      : 'Откройте меню браузера и выберите «Установить приложение» или «Добавить на главный экран».';
    help.hidden = !help.hidden;
  });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(error => console.warn('Service worker:', error));
})();
