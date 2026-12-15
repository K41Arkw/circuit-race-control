/**
 * サーキット受付・管制 統合システム v2 - Discord Webhook 通知
 *
 * 改善点:
 * - 4輪の「車種・備考」「台数」「新規人数」を正しく表示（旧列ズレ不具合を修正）
 * - エントリーキャンセルで枠が空（受付なし）に戻った際も通知＆通知済みフラグを解除
 */

function notifyFirstEntryV2_(ss, entry, prevSlot, nextSlot) {
  if (!entry || !nextSlot) return;

  // すでにこの枠が受付済みだった場合は初回ではない
  if (prevSlot && prevSlot.session !== '受付なし') return;

  const tz = getTz_(ss);
  const day = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
  const props = PropertiesService.getScriptProperties();
  const key = 'notified|' + day + '|' + nextSlot.no;

  if (props.getProperty(key)) return;
  props.setProperty(key, '1');

  const lines = [
    '🏁 **' + nextSlot.group + ' (' + nextSlot.label + ')** に最初のエントリーが入りました',
    '枠種別：' + entry.category
  ];

  if (entry.category === 'レンタルカート') {
    const parts = [];
    if (entry.rk1 > 0) parts.push('前半 ' + entry.rk1 + '名');
    if (entry.rk2 > 0) parts.push('後半 ' + entry.rk2 + '名');
    if (parts.length) lines.push('人数：' + parts.join(' / '));
  } else if (entry.category === '持込カート') {
    const qty = Math.max(1, entry.count) + Math.max(0, entry.extraCount);
    lines.push('台数／人数：1台（' + qty + '名）');
  } else {
    const qty = Math.max(1, entry.count) + Math.max(0, entry.extraCount);
    const unit = (entry.category === '4輪' || entry.category === 'MOSKIN' || entry.category === 'なんでも') ? '台' : '名';
    lines.push('台数／人数：' + qty + unit);
  }

  if (entry.passPlan) lines.push('走行プラン：' + entry.passPlan);
  if (entry.newCount > 0) lines.push('新規：' + entry.newCount + '名');
  if (entry.carInfo) lines.push('車種・備考：' + entry.carInfo);
  if (entry.bibNo) lines.push('ゼッケン：' + entry.bibNo);
  if (entry.transponderCount > 0 || entry.transponderNo) {
    const tText = entry.transponderNo
      ? (entry.transponderCount > 0 ? entry.transponderCount + '台 (' + entry.transponderNo + ')' : entry.transponderNo)
      : (entry.transponderCount + '台');
    lines.push('計測器：' + tText);
  }
  lines.push('受付時刻：' + (entry.createdAt || formatNow_(ss, 'HH:mm')));

  const ok = sendDiscord_(lines.join('\n'));
  if (!ok) {
    props.deleteProperty(key);
  }
}

function notifySlotBecameEmpty_(ss, cancelledEntry, nextSlot) {
  if (!nextSlot || nextSlot.session !== '受付なし') return;

  const tz = getTz_(ss);
  const day = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
  const props = PropertiesService.getScriptProperties();
  props.deleteProperty('notified|' + day + '|' + nextSlot.no);

  const lines = [
    '⚠️ **' + nextSlot.group + ' (' + nextSlot.label + ')** はキャンセルにより「受付なし」に戻りました',
    '取消種別：' + cancelledEntry.category + (cancelledEntry.carInfo ? '（' + cancelledEntry.carInfo + '）' : '')
  ];
  sendDiscord_(lines.join('\n'));
}

function sendDiscord_(content) {
  const url = PropertiesService.getScriptProperties().getProperty(PROP_WEBHOOK);
  if (!url) {
    console.warn('DISCORD_WEBHOOK_URL が未設定です');
    return false;
  }
  try {
    const res = UrlFetchApp.fetch(url.trim(), {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify({ content: content }),
      muteHttpExceptions: true
    });
    const code = res.getResponseCode();
    if (code < 200 || code >= 300) {
      console.error('Discord送信失敗: ' + code + ' ' + res.getContentText());
      return false;
    }
    return true;
  } catch (err) {
    console.error('Discord送信エラー: ' + err);
    return false;
  }
}

function testDiscord() {
  const ok = sendDiscord_('✅ テスト通知：統合管制システム v2 から送信できました');
  try {
    SpreadsheetApp.getUi().alert(ok ? '成功' : '失敗', ok ? 'Discordへテスト通知を送信しました。' : 'Webhook URL を確認してください。', SpreadsheetApp.getUi().ButtonSet.OK);
  } catch (e) {}
}

function clearNotifiedFlags() {
  const props = PropertiesService.getScriptProperties();
  Object.keys(props.getProperties())
    .filter(k => k.indexOf('notified|') === 0)
    .forEach(k => props.deleteProperty(k));
}
