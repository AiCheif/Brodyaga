const fs = require('fs');
const path = require('path');
const { runActor, getUsageLimit } = require('./lib/apify');
const { syncVideoMedia } = require('./lib/media');
const store = require('./lib/store');
const adapters = {
  tiktok: require('./adapters/tiktok'),
  instagram: require('./adapters/instagram'),
};

const ROOT = __dirname;
const PROJECT_ROOT = path.resolve(ROOT, '../..');
const DATA_DIR = path.join(PROJECT_ROOT, 'Data', 'social');
const MEDIA_DIR = path.join(PROJECT_ROOT, 'img', 'social');
const RAW_DIR = path.join(PROJECT_ROOT, 'Private', 'social', 'raw');

function loadEnv() {
  const envPath = process.env.BRODYAGA_SOCIAL_ENV || path.join(PROJECT_ROOT, 'Private', 'social', '.env');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '');
    if (!process.env[key]) process.env[key] = val;
  }
}

function parseArgs(argv) {
  const flags = {
    force: false,
    dryRun: false,
    exportOnly: false,
    balanceOnly: false,
    noMedia: false,
    refreshAvatars: false,
    track: null,
    platform: null,
  };
  for (const arg of argv.slice(2)) {
    if (arg === '--force') flags.force = true;
    else if (arg === '--dry-run') flags.dryRun = true;
    else if (arg === '--export-only') flags.exportOnly = true;
    else if (arg === '--balance-only') flags.balanceOnly = true;
    else if (arg === '--no-media') flags.noMedia = true;
    else if (arg === '--refresh-avatars') flags.refreshAvatars = true;
    else if (arg.startsWith('--track=')) flags.track = arg.split('=')[1];
    else if (arg.startsWith('--platform=')) flags.platform = arg.split('=')[1];
  }
  return flags;
}

function buildSiteSocialExport(trackData) {
  const latest = trackData.dailyTotals[trackData.dailyTotals.length - 1];
  const tiktok = latest?.tiktok || { ugcVideos: 0, ugcViews: 0 };
  const instagram = latest?.instagram || { ugcVideos: 0, ugcViews: 0 };

  const platforms = {};
  if (trackData.meta.sources?.tiktok?.lastSuccessDate) {
    platforms.tiktok = {
      videoCount: tiktok.ugcVideos || 0,
      views: tiktok.ugcViews || 0,
    };
  }
  if (trackData.meta.sources?.instagram?.lastSuccessDate) {
    platforms.instagram = {
      videoCount: instagram.ugcVideos || 0,
      views: instagram.ugcViews || 0,
    };
  }

  return {
    trackId: trackData.meta.id,
    updatedAt: trackData.meta.updatedAt,
    ugcOnly: true,
    stats: {
      videoCount: (platforms.tiktok?.videoCount || 0) + (platforms.instagram?.videoCount || 0),
      views: (platforms.tiktok?.views || 0) + (platforms.instagram?.views || 0),
    },
    platforms,
  };
}

function shouldSkipByInterval(trackCfg, srcMeta, today) {
  if (trackCfg.intervalHours != null) {
    if (trackCfg.intervalHours <= 0) return null;
    const lastTs =
      srcMeta?.lastSuccessAt ||
      (srcMeta?.lastRunStatus === 'ok' ? srcMeta?.lastAttemptAt : null);
    const hoursPassed = lastTs ? (Date.now() - Date.parse(lastTs)) / 3600000 : Infinity;
    if (hoursPassed < trackCfg.intervalHours) {
      return `прошло ${hoursPassed.toFixed(1)} ч из ${trackCfg.intervalHours} ч`;
    }
    return null;
  }

  const intervalDays = trackCfg.intervalDays ?? 1;
  if (intervalDays <= 0) return null;
  const lastDate = srcMeta?.lastSuccessDate;
  if (store.daysBetween(lastDate, today) < intervalDays) {
    return `уже обновлён ${lastDate}`;
  }
  return null;
}

async function printBalance(token, label) {
  try {
    const b = await getUsageLimit(token);
    const money = n => `$${n.toFixed(2)}`;
    console.log(`[Apify ${label}] Осталось: ${money(b.remaining)} | Потрачено: ${money(b.used)} из ${money(b.limit)}`);
    if (b.endAt && Number.isFinite(Date.parse(b.endAt))) console.log(`  Лимит действует до: ${new Date(b.endAt).toLocaleString('ru-RU', { timeZone: 'Europe/Moscow' })} МСК`);
    if (b.limit > 0 && b.used / b.limit >= 0.8) console.warn('  Внимание: использовано не менее 80% месячного лимита Apify.');
    return b;
  } catch (err) {
    console.warn(`[Apify ${label}] Не удалось получить остаток лимита: ${err.message}`);
    return null;
  }
}

async function main() {
  loadEnv();
  const flags = parseArgs(process.argv);
  const token = process.env.APIFY_TOKEN;

  if (!flags.dryRun && !flags.exportOnly && (!token || token.includes('СЮДА_ВСТАВИТЬ'))) {
    console.error('Ошибка: укажи действующий APIFY_TOKEN в файле .env');
    process.exit(1);
  }

  if (flags.balanceOnly) {
    if (!token || !await printBalance(token, 'баланс')) process.exitCode = 1;
    return;
  }
  if (!flags.dryRun && !flags.exportOnly) await printBalance(token, 'до сбора');

  const config = store.readJson(path.join(ROOT, 'config.json'), null);
  if (!config) {
    console.error('Ошибка: файл config.json не найден');
    process.exit(1);
  }

  const today = store.getLocalDateStr();
  const maxPerPlatform = config.limits?.maxVideosPerPlatformPerRun ?? 500;
  const defaultMaxPerSound = config.limits?.defaultMaxPerSound ?? 150;
  const usedBudget = { tiktok: 0, instagram: 0 };

  const modeLabel = flags.dryRun ? ' [DRY-RUN]' : flags.exportOnly ? ' [EXPORT-ONLY]' : '';
  console.log(`=== Запуск сбора за ${today}${modeLabel} ===`);

  const allTracksForSummary = [];
  let hadFailure = false;

  for (const trackCfg of config.tracks) {
    const trackPath = path.join(DATA_DIR, 'tracks', `${trackCfg.id}.json`);
    const historyPath = path.join(DATA_DIR, 'history', `${trackCfg.id}.json`);

    const trackData = store.readJson(trackPath, store.createEmptyTrack(trackCfg));
    const historyData = store.readJson(historyPath, { trackId: trackCfg.id, videos: {} });
    trackData.meta.title = trackCfg.title;

    if (!trackCfg.enabled || (flags.track && flags.track !== trackCfg.id)) {
      allTracksForSummary.push(trackData);
      continue;
    }

    console.log(`\nТрек: ${trackCfg.id} (${trackCfg.title})`);
    let trackTouched = false;
    let measured = false;

    for (const platform of ['tiktok', 'instagram']) {
      if (flags.exportOnly) break;
      if (flags.platform && flags.platform !== platform) continue;

      const srcCfg = trackCfg[platform];
      if (!srcCfg || !srcCfg.sound || srcCfg.enabled === false) continue;

      if (!flags.force) {
        const skipReason = shouldSkipByInterval(
          trackCfg,
          trackData.meta.sources?.[platform],
          today
        );
        if (skipReason) {
          console.log(`  [${platform}] пропущен (${skipReason})`);
          continue;
        }
      }

      const remaining = maxPerPlatform - usedBudget[platform];
      if (remaining <= 0) {
        console.log(`  [${platform}] достигнут дневной лимит (${maxPerPlatform}), пропуск`);
        continue;
      }

      const desiredLimit = srcCfg.maxVideos ?? defaultMaxPerSound;
      const soundCount = Array.isArray(srcCfg.sound) ? srcCfg.sound.length : 1;
      const effectiveLimit = Math.min(desiredLimit, Math.floor(remaining / soundCount));
      if (effectiveLimit < 1) continue;
      const adapter = adapters[platform];
      const { soundId, input } = adapter.buildInput(srcCfg.sound, effectiveLimit, srcCfg);
      const actorName = config.actors[platform];

      if (flags.dryRun) {
        console.log(`  [${platform}] DRY-RUN -> ${actorName}, soundId=${soundId}, limit=${effectiveLimit}`);
        usedBudget[platform] += effectiveLimit * soundCount;
        continue;
      }

      try {
        console.log(`  [${platform}] запуск ${actorName} (soundId=${soundId}, limit=${effectiveLimit})...`);
        const { runId, items: rawItems } = await runActor(actorName, input, token);
        console.log(
          `  [${platform}] Apify run: https://console.apify.com/actors/runs/${runId} (сырых записей: ${rawItems.length})`
        );

        const rawPath = path.join(RAW_DIR, today, `${trackCfg.id}_${platform}-${Date.now()}.json`);
        store.writeJson(rawPath, rawItems);

        const { items: normalized, soundTotalCount } = adapter.normalize(rawItems);
        usedBudget[platform] += normalized.length;

        if (!flags.noMedia && normalized.length > 0) {
          await syncVideoMedia(normalized, MEDIA_DIR, {
            downloadCovers: Boolean(config.media?.downloadCovers),
            downloadAvatars: Boolean(config.media?.downloadAvatars),
            refreshAvatars: flags.refreshAvatars,
          });
        }

        const result = store.mergePlatformBatch({
          trackData,
          historyData,
          platform,
          soundId,
          normalizedItems: normalized,
          soundTotalCount: soundCount === 1 ? soundTotalCount : null,
          markMissing: soundCount === 1,
          originalAuthor: trackCfg.originalAuthors?.[platform],
          today,
        });

        trackTouched = true;
        measured ||= result.status === 'ok';
        hadFailure ||= result.status !== 'ok';
        console.log(
          `  [${platform}] готово: статус=${result.status}, собрано=${result.collected}, новых=${result.added}, расход=${usedBudget[platform]}/${maxPerPlatform}`
        );
      } catch (err) {
        hadFailure = true;
        console.error(`  [${platform}] ОШИБКА: ${err.message}`);
        trackData.meta.sources[platform] = {
          ...(trackData.meta.sources[platform] || {}),
          soundId,
          lastAttemptAt: new Date().toISOString(),
          lastRunStatus: 'error',
          lastError: err.message,
        };
        trackTouched = true;
      }
    }

    if (trackTouched && !flags.dryRun) {
      if (measured) store.updateDailyTotals(trackData, today);
      store.writeJson(trackPath, trackData);
      store.writeJson(historyPath, historyData);
    }

    if (!flags.dryRun && trackCfg.siteExportPath && trackData.dailyTotals.length > 0) {
      store.writeJson(trackCfg.siteExportPath, buildSiteSocialExport(trackData));
      console.log(`  [site] экспортировано -> ${trackCfg.siteExportPath}`);
    }

    allTracksForSummary.push(trackData);
  }

  if (!flags.dryRun) {
    store.writeJson(path.join(DATA_DIR, 'summary.json'), store.buildSummary(allTracksForSummary));
  }

  console.log(`\n=== Завершено. Использовано за запуск: TikTok=${usedBudget.tiktok}, Instagram=${usedBudget.instagram} ===`);
  if (!flags.dryRun && !flags.exportOnly) await printBalance(token, 'после сбора');
  if (hadFailure) process.exitCode = 1;
}

main().catch((err) => {
  console.error('Критическая ошибка:', err);
  process.exit(1);
});
