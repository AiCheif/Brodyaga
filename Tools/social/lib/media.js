const fs = require('fs');
const path = require('path');

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function safeName(value) {
  return String(value).replace(/[^a-zA-Z0-9_-]/g, '_');
}

async function downloadFile(url, destPath, { force = false } = {}) {
  if (!url) return false;
  if (!force && fs.existsSync(destPath)) return true;

  ensureDir(path.dirname(destPath));

  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      },
      signal: AbortSignal.timeout(15000),
    });

    if (!res.ok) {
      console.warn(`  [media] HTTP ${res.status} for ${path.basename(destPath)}`);
      return fs.existsSync(destPath);
    }

    const buffer = Buffer.from(await res.arrayBuffer());
    if (buffer.length === 0) return fs.existsSync(destPath);

    fs.writeFileSync(destPath, buffer);
    return true;
  } catch (err) {
    console.warn(`  [media] Failed ${path.basename(destPath)}: ${err.message}`);
    return fs.existsSync(destPath);
  }
}

async function syncVideoMedia(videos, dataDir, options) {
  const { downloadCovers, downloadAvatars, refreshAvatars } = options;
  const seenAvatars = new Set();

  for (const v of videos) {
    if (downloadCovers && v._coverUrl) {
      const rel = `media/covers/${v.platform}/${safeName(v.id)}.jpg`;
      const ok = await downloadFile(v._coverUrl, path.join(dataDir, rel));
      if (ok) v.cover = rel;
    }

    if (downloadAvatars && v._avatarUrl && v.author?.id) {
      const avatarKey = `${v.platform}:${v.author.id}`;
      const rel = `media/avatars/${v.platform}/${safeName(v.author.id)}.jpg`;
      const abs = path.join(dataDir, rel);

      if (seenAvatars.has(avatarKey)) {
        if (fs.existsSync(abs)) v.author.avatar = rel;
      } else {
        seenAvatars.add(avatarKey);
        const ok = await downloadFile(v._avatarUrl, abs, { force: refreshAvatars });
        if (ok) v.author.avatar = rel;
      }
    }
  }
}

module.exports = { syncVideoMedia };