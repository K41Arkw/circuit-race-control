/**
 * pa.html / pa-app.js / pa-audio/*.mp3 を capacitor-pa-app/www へバンドル
 * → APK単体で全音声ファイル内蔵（オフライン完全再生対応）
 */
const fs = require('fs');
const path = require('path');

const repoRoot = path.resolve(__dirname, '..', '..');
const wwwDir = path.resolve(__dirname, '..', 'www');
const audioDst = path.join(wwwDir, 'pa-audio');

fs.rmSync(wwwDir, { recursive: true, force: true });
fs.mkdirSync(audioDst, { recursive: true });

fs.copyFileSync(path.join(repoRoot, 'pa.html'), path.join(wwwDir, 'index.html'));
fs.copyFileSync(path.join(repoRoot, 'pa-app.js'), path.join(wwwDir, 'pa-app.js'));
fs.copyFileSync(path.join(repoRoot, 'pa-manifest.json'), path.join(wwwDir, 'pa-manifest.json'));
if (fs.existsSync(path.join(repoRoot, 'icon-192.png'))) {
  fs.copyFileSync(path.join(repoRoot, 'icon-192.png'), path.join(wwwDir, 'icon-192.png'));
}

const audioSrc = path.join(repoRoot, 'pa-audio');
let count = 0;
for (const file of fs.readdirSync(audioSrc)) {
  if (file.endsWith('.mp3') || file === 'manifest.json') {
    fs.copyFileSync(path.join(audioSrc, file), path.join(audioDst, file));
    count++;
  }
}
console.log(`Prepared capacitor-pa-app/www with ${count} audio assets.`);
