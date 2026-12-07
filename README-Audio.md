# Аудиотека Brodyaga

Актуально на 07.12.2026. Общий каталог — [README-Tools.md](README-Tools.md). Скрипты обслуживания предназначены для локального или приватного хранения.

Инструменты обработки аудио находятся в `Tools/` проекта Brodyaga. Исходные файлы эфиров, MP3 и Telegram-каталоги остаются в `D:\ClubnikaData\Performances`, поэтому перенос скриптов не требует повторной загрузки или публикации аудио.

Источником таймингов остаётся `../Clubnika/data/performances.json`. Скрипты читают его напрямую; при необходимости можно указать другой файл через `-PerformancesPath`. Отдельный файл `audio-boundaries.json` больше не нужен.

Начало песни хранится в `seconds`, конец — в `endSeconds`. Перед нарезкой проверьте границы выбранного эфира. При добавлении одного эфира всегда задавайте `-VideoId`: запуск без него может затронуть всю библиотеку.

## Новый эфир

Сначала добавьте эфир и тайминги начала/окончания песен в Clubnika. Затем в PowerShell 7 из корня Brodyaga:

```powershell
$id = 'uZdOlPCiZy0' # ID нового эфира
.\Tools\Download-Audio.ps1 -VideoId $id
.\Tools\Split-Audio.ps1 -VideoId $id
.\Tools\Upload-Audio.ps1 -VideoId $id -Preview
.\Tools\Upload-Audio.ps1 -VideoId $id
.\Tools\Deploy-AudioWorker.ps1
```

Для скачивания используется `Tools/yt-dlp.exe` (или установленный `yt-dlp`), для нарезки — FFmpeg. `Upload-Audio.ps1` использует существующий каталог с уже отправленными треками и сохранённым ID канала; не пересоздавайте его. Токен берётся из `TELEGRAM_BOT_TOKEN` или запрашивается защищённым вводом.

## Cloudflare Worker

`Export-AudioWorker.ps1` генерирует Worker с данными аудиотеки и обработчиком `Tools/audio-webhook.mjs`. `Deploy-AudioWorker.ps1` проверяет синтаксис и публикует его через Wrangler с сохранением существующих переменных. Для проверки без публикации:

```powershell
.\Tools\Deploy-AudioWorker.ps1 -CheckOnly
```

После первой публикации Worker с маршрутом `/webhook` зарегистрируйте его:

```powershell
.\Tools\Deploy-AudioWorker.ps1
.\Tools\Register-AudioWebhook.ps1
```

Вводится токен общего бота (`TELEGRAM_BOT_TOKEN`), если он ещё не задан в переменных среды. Скрипт создаёт секрет в Cloudflare, регистрирует его в Telegram и проверяет состояние webhook. Повторно регистрировать webhook при обычном обновлении аудиотеки не требуется. Для проверки без изменений:

```powershell
.\Tools\Register-AudioWebhook.ps1 -CheckOnly
```

Worker использует секреты `TELEGRAM_BOT_TOKEN` (один бот для аудио, Mini App и реакций) и `WEBHOOK_SECRET`. ID канала берётся из существующего каталога Telegram. `WEBAPP_URL` можно задать отдельно. Для включения реакций Telegram webhook должен быть зарегистрирован на `/webhook` с тем же `secret_token`, что в `WEBHOOK_SECRET`.

Не публикуйте сгенерированный Worker, каталоги с Telegram file ID и токены в GitHub. Исходники генератора, обработчик и конфигурация без секретов должны храниться локально или в приватном репозитории. Публичный репозиторий не предназначен для распространения инструментов.

## Клиенты и API

- `audio.html` — веб-аудиотека и плеер; `tg-audio.html` — Telegram Mini App.
- `js/audio-player.js` — основной плеер; `js/tg-audio-ext.js` — Telegram-интеграция.
- `https://clubnika-audio.aicheif.workers.dev/catalog.json` — каталог песен/исполнений; `/audio/{message_id}` — аудио соответствующего сообщения.
- Источник каталога — `D:\ClubnikaData\Performances\Songs\telegram-audio-linked.json`. При штатном обновлении сохраняйте существующие привязки; повторно отправлять всю библиотеку не требуется.
- События использования веб-плеера и Mini App относятся к аналитике сайта (GA4), а не к статистике просмотров YouTube. В текущем коде `js/analytics.js` обычный веб-интерфейс использует настройку согласия, Telegram Mini App включает аналитику отдельно. На localhost отправка отключена без `?analyticsDebug=1`.
