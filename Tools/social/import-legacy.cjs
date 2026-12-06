const fs = require('node:fs');
const path = require('node:path');
const store = require('./lib/store');
const root = path.resolve(__dirname, '../..');
const source = path.resolve(process.argv[2] || 'D:/sound-tracker');
const dest = path.join(root, 'Data/social');
const trackPath = path.join(dest, 'tracks/new-song.json');
const historyPath = path.join(dest, 'history/new-song.json');
if (fs.existsSync(trackPath) || fs.existsSync(historyPath)) throw new Error('Already imported; refusing to overwrite existing measurements');
const track = store.readJson(path.join(source, 'data/tracks/track_01.json'));
const history = store.readJson(path.join(source, 'data/history/track_01.json'));
track.meta.id = 'new-song';
track.meta.title = 'Окаянная';
history.trackId = 'new-song';
for (const [platform, state] of Object.entries(track.meta.sources)) {
  if (state.lastBatchCount === 0) {
    state.lastRunStatus = 'empty_warning';
    delete state.lastSuccessDate;
  } else if (state.lastSuccessDate && state.lastAttemptAt) {
    state.lastSuccessAt = state.lastAttemptAt;
  }
}
store.writeJson(trackPath, track);
store.writeJson(historyPath, history);
store.writeJson(path.join(dest, 'summary.json'), store.buildSummary([track]));
console.log(`Imported ${Object.keys(track.videos).length} videos with original historical dates`);
