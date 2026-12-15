/**
 * Capacitor Android プロジェクトへ以下を自動適用:
 * 1. MainActivity.java に画面常時点灯 (FLAG_KEEP_SCREEN_ON) と WebView キャッシュ無効化を追加
 * 2. AndroidManifest.xml に usesCleartextTraffic="true"（ローカルVOICEVOX接続用）を確保
 */

const fs = require('fs');
const path = require('path');

const androidRoot = path.join(__dirname, '..', 'android');
const manifestPath = path.join(androidRoot, 'app', 'src', 'main', 'AndroidManifest.xml');
const mainActivityPath = path.join(androidRoot, 'app', 'src', 'main', 'java', 'jp', 'circuit', 'racecontrol', 'MainActivity.java');

if (fs.existsSync(manifestPath)) {
  let manifest = fs.readFileSync(manifestPath, 'utf8');
  if (!manifest.includes('android:usesCleartextTraffic')) {
    manifest = manifest.replace('<application', '<application\n        android:usesCleartextTraffic="true"');
    fs.writeFileSync(manifestPath, manifest, 'utf8');
    console.log('Patched AndroidManifest.xml: usesCleartextTraffic=true');
  }
}

if (fs.existsSync(mainActivityPath)) {
  const customActivity = `package jp.circuit.racecontrol;

import android.os.Bundle;
import android.view.WindowManager;
import android.webkit.WebSettings;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // 画面常時点灯（スリープ防止）
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }

    @Override
    public void onStart() {
        super.onStart();
        // 古いHTMLキャッシュ残りを防ぐため常に最新を取得
        if (this.bridge != null && this.bridge.getWebView() != null) {
            WebSettings settings = this.bridge.getWebView().getSettings();
            settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
            settings.setMediaPlaybackRequiresUserGesture(false);
        }
    }
}
`;
  fs.writeFileSync(mainActivityPath, customActivity, 'utf8');
  console.log('Patched MainActivity.java: FLAG_KEEP_SCREEN_ON + LOAD_NO_CACHE + autoplay');
}
