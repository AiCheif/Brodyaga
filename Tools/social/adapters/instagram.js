function extractSoundId(value) {
  const clean = String(value || '').split('?')[0];
  const match = clean.match(/(\d{6,})\/?$/);
  if (!match) throw new Error(`Cannot extract Instagram audio ID from: ${value}`);
  return match[1];
}

function buildInput(soundValue, limit) {
  const soundId = extractSoundId(soundValue);
  return {
    soundId,
    input: {
      includeTranscript: false,
      maxReels: limit,
      monitor: false,
      reelUrls: [`https://www.instagram.com/reels/audio/${soundId}/`],
      skipPinned: false,
    },
  };
}

function normalize(rawItems) {
  const items = [];

  for (const r of rawItems) {
    if (!r || r.error || !(r.code || r.pk || r.id)) continue;

    const owner = r.owner || {};
    const video = r.video || {};
    const image = r.image || {};
    const likesHidden = Boolean(r.isLikeAndViewCountsDisabled);

    items.push({
      id: String(r.code || r.pk || r.id),
      platform: 'instagram',
      url: r.url || (r.code ? `https://www.instagram.com/reel/${r.code}/` : null),
      caption: r.caption || '',
      createdAt: r.createdAt || null,
      cover: null,
      _coverUrl: image.url || null,
      _avatarUrl: owner.profilePicUrl || null,
      author: {
        id: String(owner.id || owner.username || 'unknown'),
        username: owner.username || null,
        name: owner.fullName || owner.username || null,
        url: owner.username ? `https://www.instagram.com/${owner.username}/` : null,
        followers: owner.followerCount ?? null,
        avatar: null,
      },
      metrics: {
        views: video.playCount ?? null,
        likes: likesHidden ? null : (r.likeCount ?? null),
        comments: r.commentCount ?? null,
        shares: null,
        saves: null,
      },
      extra: {
        pk: r.pk || null,
        durationSec: video.duration ?? null,
        likesHidden,
        isPaidPartnership: Boolean(r.isPaidPartnership),
        engagementRate: r.engagementRate ?? null,
      },
    });
  }

  return { items, soundTotalCount: null };
}

module.exports = { extractSoundId, buildInput, normalize };