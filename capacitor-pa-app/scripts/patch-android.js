/**
 * Android PA専用アプリ向けパッチ:
 * 1. AndroidManifest.xml に WAKE_LOCK 権限を追加
 * 2. MainActivity.java に 画面常時点灯 (FLAG_KEEP_SCREEN_ON) + PARTIAL_WAKE_LOCK
 *    + 自動音声再生許可 (setMediaPlaybackRequiresUserGesture(false)) + メディア音量固定を追加
 */
const fs = require('fs');
const path = require('path');

const androidRoot = path.join(__dirname, '..', 'android');
const manifestPath = path.join(androidRoot, 'app', 'src', 'main', 'AndroidManifest.xml');
const mainActivityPath = path.join(androidRoot, 'app', 'src', 'main', 'java', 'jp', 'circuit', 'paannounce', 'MainActivity.java');

if (fs.existsSync(manifestPath)) {
  let manifest = fs.readFileSync(manifestPath, 'utf8');
  if (!manifest.includes('android.permission.WAKE_LOCK')) {
    manifest = manifest.replace(
      '<application',
      '    <uses-permission android:name="android.permission.WAKE_LOCK" />\n    <application'
    );
  }
  if (!manifest.includes('android:usesCleartextTraffic')) {
    manifest = manifest.replace('<application', '<application\n        android:usesCleartextTraffic="true"');
  }
  fs.writeFileSync(manifestPath, manifest, 'utf8');
  console.log('Patched AndroidManifest.xml with WAKE_LOCK');
}

if (fs.existsSync(mainActivityPath)) {
  const customActivity = `package jp.circuit.paannounce;

import android.content.Context;
import android.media.AudioManager;
import android.os.Bundle;
import android.os.PowerManager;
import android.view.WindowManager;
import android.webkit.WebSettings;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private PowerManager.WakeLock cpuWakeLock;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // 画面常時点灯 ＆ ボリュームキーを常にメディア音量（3.5mm出力）に固定
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        setVolumeControlStream(AudioManager.STREAM_MUSIC);

        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        if (pm != null) {
            cpuWakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "CircuitPA::AnnounceWakeLock");
            cpuWakeLock.acquire();
        }
    }

    @Override
    public void onStart() {
        super.onStart();
        if (this.bridge != null && this.bridge.getWebView() != null) {
            WebSettings settings = this.bridge.getWebView().getSettings();
            settings.setMediaPlaybackRequiresUserGesture(false);
        }
    }

    @Override
    public void onDestroy() {
        if (cpuWakeLock != null && cpuWakeLock.isHeld()) {
            cpuWakeLock.release();
        }
        super.onDestroy();
    }
}
`;
  fs.writeFileSync(mainActivityPath, customActivity, 'utf8');
  console.log('Patched MainActivity.java: FLAG_KEEP_SCREEN_ON + PARTIAL_WAKE_LOCK + STREAM_MUSIC + autoplay');
}
