const fs = require('fs');
const path = require('path');

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function readJson(filePath, fallback) {
  if (!fs.existsSync(filePath)) return fallback;
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function writeJson(filePath, data) {
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
}

function getLocalDateStr(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function daysBetween(dateA, dateB) {
  if (!dateA || !dateB) return Infinity;
  return Math.floor((Date.parse(dateB) - Date.parse(dateA)) / 86400000);
}

function upsertByDate(arr, entry) {
  const idx = arr.findIndex((x) => x.date === entry.date);
  if (idx >= 0) arr[idx] = entry;
  else arr.push(entry);
  arr.sort((a, b) => a.date.localeCompare(b.date));
}

function getPrevSnapshot(arr, today) {
  for (let i = arr.length - 1; i >= 0; i--) {
    if (arr[i].date < today) return arr[i];
  }
  return null;
}

function diffNum(cur, prev) {
  if (cur === null || cur === undefined || prev === null || prev === undefined) return null;
  return cur - prev;
}

function createEmptyTrack(trackCfg) {
  return {
    meta: {
      id: trackCfg.id,
      title: trackCfg.title,
      updatedAt: null,
      sources: {},
    },
    dailyTotals: [],
    videos: {},
  };
}

function mergePlatformBatch({ trackData, historyData, platform, soundId, normalizedItems, soundTotalCount, originalAuthor, today, markMissing = true }) {
  const nowIso = new Date().toISOString();
  const existingForPlatform = Object.values(trackData.videos).filter((v) => v.platform === platform);

  // Защита от пустого сбоя Apify: не затираем статистику, если раньше видео уже были
  if (normalizedItems.length === 0) {
    trackData.meta.sources[platform] = {
      ...(trackData.meta.sources[platform] || {}),
      soundId,
      lastAttemptAt: nowIso,
      lastRunStatus: 'empty_warning',
    };
    return { status: 'empty_warning', collected: 0, added: 0 };
  }

  const seenKeys = new Set();
  const origLower = originalAuthor ? originalAuthor.toLowerCase().replace(/^@/, '') : null;
  let added = 0;

  for (const item of normalizedItems) {
    const key = `${platform}:${item.id}`;
    seenKeys.add(key);

    const prev = trackData.videos[key];
    const isNew = !prev;
    if (isNew) added++;

    if (!historyData.videos[key]) historyData.videos[key] = [];
    const prevSnap = historyData.videos[key].at(-1) || null;

    historyData.videos[key].push({
      date: today,
      measuredAt: nowIso,
      ...item.metrics,
    });

    const isOriginalAuthor = Boolean(
      origLower && item.author?.username && item.author.username.toLowerCase() === origLower
    );

    trackData.videos[key] = {
      id: item.id,
      platform,
      url: item.url,
      caption: item.caption,
      createdAt: item.createdAt,
      firstSeenAt: prev?.firstSeenAt || today,
      lastSeenAt: today,
      status: 'active',
      isOriginalAuthor,
      cover: item.cover || prev?.cover || null,
      author: {
        id: item.author.id,
        username: item.author.username,
        name: item.author.name,
        url: item.author.url,
        followers: item.author.followers,
        avatar: item.author.avatar || prev?.author?.avatar || null,
      },
      current: item.metrics,
      delta: prevSnap
        ? {
            views: diffNum(item.metrics.views, prevSnap.views),
            likes: diffNum(item.metrics.likes, prevSnap.likes),
            comments: diffNum(item.metrics.comments, prevSnap.comments),
          }
        : null,
      extra: item.extra,
    };
  }

  // Пропавшие из выдачи видео помечаем missing, но сохраняем их последние цифры
  for (const existing of existingForPlatform) {
    const key = `${platform}:${existing.id}`;
    if (markMissing && !seenKeys.has(key)) {
      existing.status = 'missing';
    }
  }

  trackData.meta.updatedAt = nowIso;
  trackData.meta.sources[platform] = {
    soundId,
    lastSuccessDate: today,
    lastSuccessAt: nowIso,
    lastAttemptAt: nowIso,
    lastRunStatus: 'ok',
    soundTotalCount: soundTotalCount ?? trackData.meta.sources[platform]?.soundTotalCount ?? null,
    lastBatchCount: normalizedItems.length,
  };

  return { status: 'ok', collected: normalizedItems.length, added };
}

function sumBucket(videos, today) {
  const bucket = {
    videos: videos.length,
    activeVideos: 0,
    newVideos: 0,
    views: 0,
    likes: 0,
    comments: 0,
    ugcVideos: 0,
    ugcViews: 0,
    ugcLikes: 0,
  };

  for (const v of videos) {
    if (v.status === 'active') bucket.activeVideos++;
    if (v.firstSeenAt === today) bucket.newVideos++;

    const views = v.current?.views || 0;
    const likes = v.current?.likes || 0;
    const comments = v.current?.comments || 0;

    bucket.views += views;
    bucket.likes += likes;
    bucket.comments += comments;

    if (!v.isOriginalAuthor) {
      bucket.ugcVideos++;
      bucket.ugcViews += views;
      bucket.ugcLikes += likes;
    }
  }
  return bucket;
}

function updateDailyTotals(trackData, today) {
  const all = Object.values(trackData.videos);
  const tiktok = sumBucket(all.filter((v) => v.platform === 'tiktok'), today);
  const instagram = sumBucket(all.filter((v) => v.platform === 'instagram'), today);
  const combined = sumBucket(all, today);

  upsertByDate(trackData.dailyTotals, {
    date: today,
    tiktok,
    instagram,
    combined,
  });
}

function buildSummary(allTracks) {
  return {
    updatedAt: new Date().toISOString(),
    tracks: allTracks.map((t) => {
      const latest = t.dailyTotals[t.dailyTotals.length - 1] || null;
      return {
        id: t.meta.id,
        title: t.meta.title,
        updatedAt: t.meta.updatedAt,
        sources: t.meta.sources,
        latest,
      };
    }),
  };
}

module.exports = {
  readJson,
  writeJson,
  getLocalDateStr,
  daysBetween,
  createEmptyTrack,
  mergePlatformBatch,
  updateDailyTotals,
  buildSummary,
};
