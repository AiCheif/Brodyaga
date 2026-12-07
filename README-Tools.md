# Каталог инструментов Brodyaga для агентов

**Обязательное правило для yt-dlp:** во всех скриптах работы с YouTube (скачивание видео/аудио, поиск и метаданные) указывать `--cookies-from-browser firefox`. Использовать локальный `Tools/yt-dlp.exe`; не экспортировать cookies и не переключаться на другой браузер автоматически. Правило также закреплено в `AGENTS.md`.

Скачанные видео и кадры хранить в `D:\ClubnikaData\remixes\media`, вне репозитория. Для проекта `new-song` («Окаянная») использовать папку `okayanaya`.

Актуальность: 7 декабря 2026 года. Каталог описывает существующий код, а не планы разработки. Это внутренняя документация: инструменты и инструкции по их эксплуатации должны храниться локально или в приватном репозитории. Перед использованием сверяйте параметры с исходником и профильным README. Не запускайте сборщики только ради знакомства с проектом.

## 1. Контекст и первый вход

- Репозиторий: `aicheif/Brodyaga`, локально `D:\Documents\GitHub\Brodyaga`.
- Работать из корня репозитория в PowerShell 7 (`pwsh`). Для JavaScript нужен Node.js с поддержкой `fetch` (рекомендуется 22+). Для сайта — Python, для аудио — FFmpeg и yt-dlp, для Workers — Wrangler.
- Сайт: `https://aicheif.github.io/Brodyaga/`; локально `http://localhost:8001/`. `service-start.bat` поднимает Python HTTP-сервер и открывает аудиотеку; альтернативно `py -m http.server 8001 --bind 127.0.0.1`.
- Соседний проект Clubnika — источник редакционных данных о собственных роликах и таймингах эфиров (`../Clubnika/data/performances.json`). Не путать два репозитория.
- `Data/` — публичные данные сайта; `Tools/` — сборщики и обслуживание; `js/` — клиентская логика и один сервисный скрипт; `Exports/` — локальные результаты выгрузок; `Private/` — непубличные исходные данные.
- Сначала `git status --short`, реестр `Data/remixes/projects.json` и соответствующий README. Не откатывать чужие изменения и не публиковать данные автоматически.
- Все даты замеров сохраняются как фактическое время наблюдения; отображение и ежедневные события ориентированы на МСК.

## 2. Быстрый выбор инструмента

| Задача | Команда из корня | Эффект |
|---|---|---|
| Проверить план сбора ремиксов | `.\Tools\Update-Remixes.ps1 -Song new-song -Plan` | Без запросов и записи |
| Найти кандидатов и обновить ремиксы | `.\Tools\Update-Remixes.ps1 -Song new-song` | Сеть, изменение каталога/истории |
| Только замерить известные ремиксы | `.\Tools\Update-Remixes.ps1 -Song new-song -MeasureOnly` | Сеть, без поиска |
| Добавить уже проверенные ID | `.\Tools\Update-Remixes.ps1 -Song new-song -AddOnly` | Запросы только для новых ID |
| Почасовой сбор ремиксов вручную | `.\Tools\Run-RemixMeasurements.ps1` | Все проекты по правилам сборщика, журнал |
| Выгрузить данные другому ИИ | `.\Tools\Export-RemixAI.ps1 -Song new-song` | ZIP, офлайн |
| Обновить собственные YouTube Shorts | `node Tools/Update-Shorts.mjs` | Сеть, снимки, исследования |
| Импортировать собственные VK Клипы | `node Tools/Import-VkShorts.mjs <файл.json>` | Импорт готового браузерного экспорта |
| Обновить TikTok | `.\Tools\Update-Social.ps1 -Platform tiktok` | Платные запросы Apify |
| Экспортировать новости для Clubnika | `node Tools/Export-DailyNews.mjs` | Запись публичного JSON |
| Добавить аудио эфира | Download → Split → Upload → Deploy | Локальные файлы, Telegram, Cloudflare |
| Проверить UI и вычисления | `node Tools/Test-Shorts.mjs` и профильные тесты | Локальный тест |

`<файл.json>`, `<videoId>` и другие значения в угловых скобках — заполнители, не буквальные аргументы.

## 3. Ремиксы YouTube

Подробности: [README-Remixes.md](README-Remixes.md).

| ID проекта | Содержание |
|---|---|
| `new-song` | Окаянная, проект релиза и проект по умолчанию в интерфейсе |
| `paren-udaloy` | Парень удалой; `defaultUpdateProject` в реестре |
| `nika-shorts` | Ремиксы на собственные Shorts Ники, категории `translation`, `cover`, `talk`, `other` |
| `lyuli` | Люли, скрыт только в интерфейсе (`hiddenInInterface`) |
| `kazachka` | Казачка, скрытый проект (`hidden`); не смешивать с Окаянной |

### Сбор статистики — `Tools/Update-Remixes.ps1`

Требует `YOUTUBE_API_KEY` (не выводить значение), yt-dlp для обнаружения ремиксов, PowerShell 7. Сырые ответы находятся вне Git, по умолчанию `D:\ClubnikaData\remixes\<project>\raw\`. `-DataRoot` и `-YtDlp` позволяют задать пути. Обычный сбор может использовать Firefox cookies через штатный yt-dlp; не копировать и не раскрывать cookies.

| Режим | Назначение |
|---|---|
| `-Song <id>` | Один конкретный проект |
| `-All` | Все проекты; состав зависит от режима и флага `hidden` |
| `-Plan` | Предварительная оценка без сети и записи |
| `-MeasureOnly` | Только известные и вручную добавленные ролики, без поиска |
| `-AddOnly` | Только новые ручные/принятые ID, существующие замеры сохраняются |
| `-IncrementalDiscovery` | Режим регулярного инкрементального поиска |
| `-SkipDownload` | Использовать существующие выгрузки вместо повторной загрузки источников |
| `-SkipChannelScan` | Не сканировать каналы |
| `-AcceptAllCandidates` | Пакетное принятие допустимых кандидатов одного проекта; только после проверки |
| `-MatchTerm`, `-MaxChannelPages` | Настройка совпадений и глубины поиска каналов |
| `-NonInteractive` | Запуск без интерактивных запросов |

`-AddOnly` нельзя совмещать с `-MeasureOnly` или `-IncrementalDiscovery`; `-MeasureOnly` нельзя совмещать с `-AcceptAllCandidates`. Не запускать два сборщика одновременно (`.remix-update.lock`).

### Где редактировать и проверять данные

| Файл | Назначение |
|---|---|
| `Data/remixes/projects.json` | Реестр проектов, пути, категории и настройки отображения |
| `Data/remixes/<id>/sources.json` | Исходные видео, `manualVideoIds`, `excludeVideoIds`, правила совпадения |
| `Data/remixes/<id>/candidates.json` | Очередь кандидатов на проверку |
| `Data/remixes/<id>/ranking.json` | Последнее состояние роликов, авторов, счетчиков |
| `Data/remixes/<id>/history.json` | История замеров, просмотры, лайки, фактическое время |
| `Data/remixes/authors.json` | Группы авторов и каналов, исключения `excludedChannelIds`, строгие каналы `strictMatchChannelIds` |
| `Data/remixes/classifications.json` | Ручная содержательная разметка роликов |
| `Data/remixes/classification-samples.json` | Зафиксированные исследовательские выборки |
| `Data/remixes/research.json` | Опубликованные исследовательские записки |
| `Data/remixes/journal.json` | Журнал событий проекта |

Для проверенного нового видео добавляют ID в `manualVideoIds` правильного проекта и запускают `-AddOnly`. Для нерелевантного видео добавляют ID в `excludeVideoIds`; для исключения целого канала — в `excludedChannelIds` только при уверенности, что канал больше не нужен. Исторические замеры не удалять ради косметической очистки. У смешанных каналов применять строгие правила совпадения и ручной отбор.

### Прочие инструменты ремиксов

| Инструмент | Запуск и назначение | Ограничение |
|---|---|---|
| `Run-RemixMeasurements.ps1` | `.\Tools\Run-RemixMeasurements.ps1 -Song new-song` или без параметров; регулярный поиск и замеры | `-MeasureOnly` отключает обнаружение; журналы `Exports/Measurements/` |
| `Install-RemixMeasurements.ps1` | `.\Tools\Install-RemixMeasurements.ps1 -Plan`; затем без `-Plan` для установки | Windows Task Scheduler, интервал 60 минут по умолчанию; `-IntervalMinutes`, `-Replace`, `-Song`, `-MeasureOnly` |
| `Classify-ShortsRemixes.mjs` | `node Tools/Classify-ShortsRemixes.mjs cover <videoId>` | Переносит проверенные ID и просмотры в `nika-shorts`, меняет несколько проектов; проверять целостность истории, в т.ч. likes/observedAt |
| `Move-ShortsRemixes.mjs` | Историческая одноразовая миграция в `nika-shorts` | Не запускать повторно; содержит фиксированные ID |
| `New-RemixSample.mjs` | `node Tools/New-RemixSample.mjs paren-udaloy 72` | Создаёт фиксированную выборку; не заменять существующую. `--add-supplement` возможен только для исходного снимка и однократно |
| `Export-RemixAI.ps1` | `.\Tools\Export-RemixAI.ps1 -Song new-song` или `-All` | Офлайн, ZIP в `Exports/AI/`, `-Classifications <путь>` объединяет разметку без изменения исходников, `-OutputDirectory` меняет место выгрузки |
| `Export-RemixAI.mjs` | `node Tools/Export-RemixAI.mjs new-song <директория> [classifications.json]` | Нижний уровень экспорта без создания ZIP; предпочтительна PS-обёртка |
| `js/update-remix-history.js` | `node js/update-remix-history.js new-song` | Создаёт/объединяет снимок из имеющегося ranking; новые сетевые замеры не делает. Всегда указывать ID явно |

### Передача задания исследовательскому агенту

Передать ZIP `Export-RemixAI` и попросить прочитать `task.md`. Схема 6 включает `videos.csv`, `history.csv`, `checkpoints.csv`, `cohorts.csv`, `authors.csv`, `classifications.json`, `classification-samples.json`, `journal.json`, `summary.json`, `research.md`, `task.md`.

Важно: браузер и опубликованный реестр разметки используют схему 2, а экспортёр пока принимает дополнительный файл только схемы 1 и маркирует выходную разметку схемой 1. Для анализа новых полей передавайте отдельно исходную разметку схемы 2; не меняйте номер схемы вручную. Подробнее — [README-Remixes.md](README-Remixes.md).

Сравнивать ролики одинакового возраста; контрольные точки — 1, 3, 6, 12, 24, 48, 72 часа, 7, 14, 30 дней. Проверять полноту, число наблюдений и автора. Пропуски не считать нулями, отрицательную коррекцию просмотров не считать отрицательным охватом. Основную фиксированную выборку не смешивать с дополнительной; отличать текст внутри видео от заголовка публикации. Корреляции не выдавать за причинные выводы.

## 4. Собственные ролики Ники: YouTube и VK

Подробности: [README-Shorts.md](README-Shorts.md). Это отдельный набор данных, не `nika-shorts` с чужими ремиксами.

| Инструмент | Команда / назначение |
|---|---|
| `Update-Shorts.mjs` | `node Tools/Update-Shorts.mjs --plan` для проверки; обычный запуск — публичный сбор известных ID и поиск среди последних 50 Shorts канала. `--no-discovery` отключает поиск. Требует `YOUTUBE_API_KEY`, для поиска yt-dlp (переопределение `SHORTS_YTDLP`). |
| `Update-Shorts.mjs --apply-clubnika` | Дополнительно применяет подготовленный экспорт в соседнем Clubnika. Без флага экспорт в `Exports/Clubnika/`. `CLUBNIKA_REPO` задаёт путь. |
| `ShortsStudies.mjs` | JS-модуль вычисления контрольных точек и производных данных, не самостоятельный сборщик. |
| `Run-ShortsMeasurements.ps1` | Ручной запуск почасового сценария и журнала; `-ApplyClubnika` изменяет также Clubnika. |
| `Install-ShortsMeasurements.ps1` | `.\Tools\Install-ShortsMeasurements.ps1 -Plan -ApplyClubnika`; для установки убрать `-Plan`. `-IntervalMinutes`, `-Replace`. Задача `Brodyaga-ShortsMeasurements`. |
| `Import-VkShorts.mjs` | `node Tools/Import-VkShorts.mjs "D:/Downloads/vk-clips-nika-....json"`; импорт браузерного экспорта, без автоматического VK-сбора. `--allow-partial` только после проверки неполного экспорта. |
| `Update-ShortsAnalytics.mjs` | `node Tools/Update-ShortsAnalytics.mjs --plan`, затем без флага при наличии owner OAuth token. Последние 14 дней по роликам. |

Публичное хранилище: `Data/shorts/catalog.json`, `Data/shorts/history/`, `Data/shorts/studies.json`; для VK аналогично `Data/vk-shorts/`. Даты VK берутся из исходного экспорта. Сокращённые VK счетчики K/M — приблизительные, точные приращения из них не вычислять. Повторный импорт той же даты не должен создавать новый исторический замер.

Закрытая аналитика YouTube требует `YOUTUBE_ANALYTICS_ACCESS_TOKEN` со scope `yt-analytics.readonly`. Результат — `%LOCALAPPDATA%/Brodyaga/YouTubeAnalytics/daily.json`, не публичные данные. Автоматический refresh и UI для этого локального сборщика не завершены.

## 5. TikTok и Instagram (ремиксы)

Подробности: [README-Social.md](README-Social.md). Сбор через Apify, проект `new-song`. Instagram отключён в конфигурации, исторические данные сохранены. Не считать пустой ответ доказательством отсутствия роликов.

| Команда | Назначение |
|---|---|
| `.\Tools\Update-Social.ps1 -Plan` | План без запросов к Apify |
| `.\Tools\Update-Social.ps1 -Balance` | Запрос расходов/остатка лимита, не запуск сбора |
| `.\Tools\Update-Social.ps1 -Platform tiktok` | Сбор TikTok, расходует бюджет |
| `.\Tools\Update-Social.ps1 -Force` | Игнорировать ограничение частоты (обычно не чаще раза в сутки) |
| `.\Tools\Update-Social.ps1 -NoMedia` | Не скачивать изображения |
| `.\Tools\Update-Social.ps1 -ExportOnly` | Пересчитать экспорт без нового сбора |

Обёртка вызывает `Tools/social/collect.js`. Конфигурация источников/лимитов — `Tools/social/config.json`; адаптеры — `adapters/tiktok.js`, `adapters/instagram.js`; служебные модули — `lib/apify.js`, `lib/media.js`, `lib/store.js`. `social/import-legacy.cjs` — одноразовый перенос из `D:/sound-tracker`, отказывается перезаписывать существующие данные.

Данные: `Data/social/tracks/new-song.json`, `Data/social/history/new-song.json`, `Data/social/summary.json`, `img/social/media/`. Сырые ответы — `Private/social/raw/`. Авторизация из `APIFY_TOKEN` или приватного `.env` (штатный fallback `D:\sound-tracker\.env`); не читать или печатать секреты для диагностики.

## 6. Аудиотека и Telegram

Подробности: [README-Audio.md](README-Audio.md). Источник начала/окончания песен — `../Clubnika/data/performances.json`, поля `seconds`, `endSeconds`. `audio-boundaries.json` больше не используется. По умолчанию аудио находится вне Git, в `D:\ClubnikaData\Performances`; файлы песен — под `Songs/`.

| Инструмент | Назначение |
|---|---|
| `Download-Audio.ps1 -VideoId <id>` | Скачать запись указанного эфира, `-Preview` для предварительной проверки |
| `Split-Audio.ps1 -VideoId <id>` | Нарезать конкретный эфир FFmpeg; `-Preview`, `-ExportCatalog` — дополнительные режимы. Без VideoId может обработать множество эфиров. |
| `Upload-Audio.ps1 -VideoId <id> -Preview` | Проверить список отправляемых треков |
| `Upload-Audio.ps1 -VideoId <id>` | Реальная отправка в Telegram, сохраняет ID; есть `-Channel`, `-Catalog`, `-DelaySeconds`, `-Limit` |
| `Export-AudioWorker.ps1` | Генерирует JS Worker из `Songs/telegram-audio-linked.json` и webhook-кода. `-OutputPath`, `-NoClipboard`, `-SkipExport`. Не публиковать сгенерированный Worker в Git. |
| `Deploy-AudioWorker.ps1 -CheckOnly` | Проверка сгенерированного Worker без публикации |
| `Deploy-AudioWorker.ps1 -DryRun` | Пробный запуск Wrangler |
| `Deploy-AudioWorker.ps1` | Деплой Cloudflare Worker с сохранением переменных |
| `Register-AudioWebhook.ps1 -CheckOnly` | Проверить webhook бота |
| `Register-AudioWebhook.ps1` | Первичная регистрация; `-ReplaceExisting` только для согласованной замены |

Перед нарезкой проверить наличие корректных таймингов именно нужного эфира. `-PerformancesPath` позволяет указать другое расположение исходника. При штатном добавлении аудио повторная регистрация webhook не нужна. Не сбрасывать существующий Telegram-каталог или повторно выгружать всю библиотеку.

Worker: `Tools/audio-webhook.mjs`, `Tools/audio-worker/wrangler.toml`. API: `https://clubnika-audio.aicheif.workers.dev/catalog.json`, `/audio/{message_id}`, `/webhook`. Публичные клиенты: `audio.html`, `tg-audio.html`, `js/audio-player.js`, `js/tg-audio-ext.js`. Telegram токен, webhook secret и Telegram file ID не включать в публичный Git. Деплой, отправка и смена webhook — операции с внешним эффектом.

## 7. Закрытое подключение аналитики сторонних авторов

Новый сервис `Tools/analytics-worker/`, статус развёртывания проверять отдельно. Подробный порядок настройки — [Tools/analytics-worker/README.md](Tools/analytics-worker/README.md).

- `worker.mjs` — OAuth-сервис, приглашения, получение отчётов и отключение автора; `schema.sql` — структура D1; `wrangler.example.toml` — шаблон конфигурации; `test.mjs` — локальные тесты с подменёнными сервисами.
- Предусмотренный адрес — `https://brodyaga-analytics.aicheif.workers.dev`; callback `/oauth/callback`. Google OAuth Web client `Brodyaga Web`, scopes `youtube.readonly` и `yt-analytics.readonly`.
- Для установки нужны Cloudflare D1, Wrangler, Google OAuth client. Конфигурация `wrangler.toml` и секреты локальные; использовать интерактивный `wrangler secret put`, значения не печатать.
- `/admin/invite` создаёт одноразовое приглашение на конкретный согласованный канал; `/admin/connections` — состояние подключений; `/admin/report` — закрытый отчёт по видео и датам; `/admin/disconnect` — отключение. Для запросов использовать штатную админ-авторизацию, подтверждать канал и согласие автора.
- Частные отчёты и токены не переносить в публичные JSON, ZIP или журналы. Публичный сбор YouTube Data API от этого Worker не зависит. Тест: `node Tools/analytics-worker/test.mjs`.

## 8. Новости и интерфейс

`node Tools/Export-DailyNews.mjs` (или дата `2026-12-06`) формирует `Data/daily-news.json` для Clubnika: статистику релиза и достигнутые пороги Shorts. Обычно формируется после первого успешного сбора после 12:00 МСК; скрипт не выполняет commit/push. См. [README-DailyNews.md](README-DailyNews.md).

| Компонент | Ответственность |
|---|---|
| `remixes.html`, `js/remixes.js` | Основной интерфейс исследовательских проектов |
| `js/remix-candidates.js`, `remix-catalog.js`, `remix-classify.js` | Кандидаты, каталог, ручная разметка |
| `js/remix-analysis.js`, `remix-analysis-layout.js`, `remix-metrics.js`, `remix-studies.js`, `remix-sample.js` | Расчёты, когорты, исследования и выборки |
| `js/remix-events.js`, `remix-journal.js`, `remix-ux.js` | События, журнал, поведение интерфейса |
| `js/remix-social.js`, `remix-social-metrics.js` | TikTok/Instagram и сравнение платформ |
| `shorts.html`, `js/shorts.js`, `shorts-labels.js`, `vk-shorts.js` | Собственные YouTube/VK ролики |
| `js/analytics.js`, `site-settings.js` | Аналитика использования сайта и настройки; это не аналитика видео |
| `js/site-live-player.js`, `site-video-player.js` | Клиентские видеоплееры |
| `js/app-install.js`, `sw.js`, `manifest.webmanifest` | Установка PWA и кэширование |

## 9. Проверка изменений

Профильные тесты, запускать из корня. Перед запуском нового неизвестного теста проверить исходник и отсутствие внешних эффектов.

| Команда | Проверяемая область |
|---|---|
| `pwsh -File Tools/Test-RemixMeasurements.ps1` | Сбор и контрольные замеры на фикстурах |
| `node Tools/Test-RemixUX.mjs` | Поведение интерфейса |
| `node Tools/Test-RemixEvents.mjs` | События и сигналы |
| `node Tools/Test-RemixStudies.mjs` | Исследовательские вычисления |
| `node Tools/Test-RemixSample.mjs` | Выборка |
| `node Tools/Test-RemixJournal.mjs` | Журнал |
| `node Tools/Test-RemixAnalysisLayout.mjs` | Структура аналитики |
| `node Tools/Test-RemixCatalog.mjs` | Каталог и фильтры |
| `node Tools/Test-Shorts.mjs` | Собственные Shorts |
| `node Tools/Test-Social.cjs` | Социальные платформы, без API |
| `node Tools/Test-DailyNews.mjs` | Экспорт новостей |
| `node Tools/analytics-worker/test.mjs` | OAuth Worker, мокированные сеть и БД |

## 10. Передача репозитория другому агенту: известные ограничения

На дату каталога эти файлы есть локально, но не отслеживаются Git (проверено `git ls-files Tools`): `Update-Remixes.ps1`, `Run-RemixMeasurements.ps1`, `Install-RemixMeasurements.ps1`, `Test-RemixMeasurements.ps1`, `Classify-ShortsRemixes.mjs`, `Move-ShortsRemixes.mjs`. Это соответствует решению не размещать внутренние инструменты в открытом GitHub. Для работы на другом ПК передавайте исходники через согласованное приватное хранилище; каталог сам по себе их не переносит. `yt-dlp.exe` также локальный, устанавливается отдельно.

Часть других файлов `Tools/` уже отслеживается публичным Git, а новые файлы `analytics-worker/` пока не закоммичены. Не добавляйте их в публичный Git. Перенос уже отслеживаемых исходников и документации в приватный репозиторий — отдельная задача; не выполнять автоматически и не считать уже завершённой. Удаление файла из текущей версии Git само по себе не удаляет его из истории.

Планировщики Windows привязаны к текущей вошедшей учётной записи, не гарантируют сбор при выключенном ПК. Наличие установленных задач проверять через `Get-ScheduledTask`, а не по факту наличия установочного скрипта. Результаты сборов не публикуются автоматически установщиками.

Перед реальным запуском проверять наличие соответствующих команд и необходимых JSON, не извлекая значения секретов. Если агент имеет только ZIP для исследования, этого достаточно для анализа, но не для обновления данных или деплоя. Для сборов, Telegram, Apify и OAuth передавать только необходимые права, не частные ключи через чат.
