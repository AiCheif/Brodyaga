function extractSoundId(value) {
  const clean = String(value || '').split('?')[0];
  if (/^https?:\/\//i.test(clean) && !/\/music\//i.test(clean)) throw new Error('Expected TikTok music URL, not a video URL: ' + clean);
  const match = clean.match(/(\d{6,})\/?$/);
  if (!match) throw new Error(`Cannot extract TikTok sound ID from: ${value}`);
  return match[1];
}

function buildMusicUrl(soundValue, soundId) {
  const clean = String(soundValue || '').split('?')[0].trim();
  if (clean.startsWith('http://') || clean.startsWith('https://')) {
    return clean;
  }
  return `https://www.tiktok.com/music/original-sound-${soundId}`;
}

function buildInput(soundValue, limit, options = {}) {
  const sounds = Array.isArray(soundValue) ? soundValue : [soundValue];
  const soundIds = sounds.map(extractSoundId);
  const soundId = soundIds.join(',');

  const input = {
    musics: sounds.map((value, i) => buildMusicUrl(value, soundIds[i])),
    resultsPerPage: limit,
    shouldDownloadVideos: false,
    shouldDownloadCovers: false,
    shouldDownloadSubtitles: false,
    shouldDownloadSlideshowImages: false,
  };

  if (options.proxyCountryCode) {
    input.proxyCountryCode = options.proxyCountryCode;
  }

  if (Array.isArray(options.extraVideoUrls)) {
    const cleanUrls = options.extraVideoUrls
      .map((u) => String(u || '').split('?')[0].trim())
      .filter(Boolean);

    if (cleanUrls.length > 0) {
      input.postURLs = cleanUrls;
    }
  }

  return { soundId, soundIds, input };
}

function normalize(rawItems) {
  let soundTotalCount = null;
  const items = [];
  const seenIds = new Set();

  for (const r of rawItems) {
    if (!r || r.errorCode || !r.id) {
      const target = r?.submittedVideoUrl || r?.webVideoUrl || r?.id || 'неизвестно';
      console.warn(
        `  [tiktok] пропущена запись (${target}): errorCode=${r?.errorCode || 'нет'}${r?.error ? `, error=${r.error}` : ''}`
      );
      continue;
    }

    if (soundTotalCount === null && r.searchMusic?.videos != null) {
      const parsed = Number(r.searchMusic.videos);
      if (!Number.isNaN(parsed)) soundTotalCount = parsed;
    }

    const id = String(r.id);
    if (seenIds.has(id)) continue;
    seenIds.add(id);

    const author = r.authorMeta || {};
    const video = r.videoMeta || {};

    items.push({
      id,
      platform: 'tiktok',
      url: r.webVideoUrl || r.submittedVideoUrl || null,
      caption: r.text || '',
      createdAt: r.createTimeISO || null,
      cover: null,
      _coverUrl: video.coverUrl || video.originalCoverUrl || null,
      _avatarUrl: author.avatar || author.originalAvatarUrl || null,
      author: {
        id: String(author.id || author.name || 'unknown'),
        username: author.name || null,
        name: author.nickName || author.name || null,
        url: author.profileUrl || (author.name ? `https://www.tiktok.com/@${author.name}` : null),
        followers: author.fans ?? null,
        avatar: null,
      },
      metrics: {
        views: r.playCount ?? null,
        likes: r.diggCount ?? null,
        comments: r.commentCount ?? null,
        shares: r.shareCount ?? null,
        saves: r.collectCount ?? null,
      },
      extra: {
        soundId: r.musicMeta?.musicId ?? null,
        durationSec: video.duration ?? null,
        repostCount: r.repostCount ?? null,
        likesHidden: false,
        isAd: Boolean(r.isAd || r.isSponsored),
      },
    });
  }

  return { items, soundTotalCount };
}

module.exports = { extractSoundId, buildInput, normalize };
