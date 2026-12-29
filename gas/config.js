/**
 * サーキット受付・管制 統合システム v2 - 定数 ＆ 初期セットアップ
 */

const SH_LOG     = '受付ログ';
const SH_STATUS  = '枠ステータス';
const SH_SUMMARY = '総合';
const SH_EVENT   = '走行会';
const SH_PRESETS  = '走行会プリセット';
const SH_ARCHIVE  = '月別実績ログ';
const SH_FEEDBACK = 'ご意見・要望';

const PROP_PASSCODE   = 'STAFF_PASSCODE';
const PROP_WEBHOOK    = 'DISCORD_WEBHOOK_URL';
const PROP_GEMINI_KEY = 'GEMINI_API_KEY';

const VALID_CATEGORIES = ['4輪', 'MOSKIN', 'なんでも', '持込カート', 'レンタルカート', '貸切'];

/** 1日16枠のマスター定義（切替時刻含む） */
const SLOT_DEFS = [
  { no: 1,  period: '午前', num: '①', group: '午前①', start: '09:00', end: '09:20', label: '9:00〜9:20',   switchMin: 8 * 60 + 30 },
  { no: 2,  period: '午前', num: '②', group: '午前②', start: '09:25', end: '09:45', label: '9:25〜9:45',   switchMin: 9 * 60 + 25 },
  { no: 3,  period: '午前', num: '③', group: '午前③', start: '09:50', end: '10:10', label: '9:50〜10:10',  switchMin: 9 * 60 + 50 },
  { no: 4,  period: '午前', num: '④', group: '午前④', start: '10:15', end: '10:35', label: '10:15〜10:35', switchMin: 10 * 60 + 15 },
  { no: 5,  period: '午前', num: '⑤', group: '午前⑤', start: '10:40', end: '11:00', label: '10:40〜11:00', switchMin: 10 * 60 + 40 },
  { no: 6,  period: '午前', num: '⑥', group: '午前⑥', start: '11:05', end: '11:25', label: '11:05〜11:25', switchMin: 11 * 60 + 5 },
  { no: 7,  period: '午前', num: '⑦', group: '午前⑦', start: '11:30', end: '11:50', label: '11:30〜11:50', switchMin: 11 * 60 + 30 },
  { no: 8,  period: '午後', num: '①', group: '午後①', start: '13:00', end: '13:20', label: '13:00〜13:20', switchMin: 13 * 60 + 0 },
  { no: 9,  period: '午後', num: '②', group: '午後②', start: '13:25', end: '13:45', label: '13:25〜13:45', switchMin: 13 * 60 + 25 },
  { no: 10, period: '午後', num: '③', group: '午後③', start: '13:50', end: '14:10', label: '13:50〜14:10', switchMin: 13 * 60 + 50 },
  { no: 11, period: '午後', num: '④', group: '午後④', start: '14:15', end: '14:35', label: '14:15〜14:35', switchMin: 14 * 60 + 15 },
  { no: 12, period: '午後', num: '⑤', group: '午後⑤', start: '14:40', end: '15:00', label: '14:40〜15:00', switchMin: 14 * 60 + 40 },
  { no: 13, period: '午後', num: '⑥', group: '午後⑥', start: '15:05', end: '15:25', label: '15:05〜15:25', switchMin: 15 * 60 + 5 },
  { no: 14, period: '午後', num: '⑦', group: '午後⑦', start: '15:30', end: '15:50', label: '15:30〜15:50', switchMin: 15 * 60 + 30 },
  { no: 15, period: '午後', num: '⑧', group: '午後⑧', start: '15:55', end: '16:15', label: '15:55〜16:15', switchMin: 15 * 60 + 55 },
  { no: 16, period: '午後', num: '⑨', group: '午後⑨', start: '16:20', end: '16:40', label: '16:20〜16:40', switchMin: 16 * 60 + 20 }
];

const LOG_HEADERS = [
  'ID', '登録時刻', '更新時刻', '枠No', '時間枠', '枠種別',
  '台数_人数', '追加人数', '計測器数', '計測器番号', '新規人数',
  'ゼッケン', '車種_備考', 'RK前半', 'RK後半', '通しプラン',
  '終了枠No', '状態'
];

const STATUS_HEADERS = [
  '枠No', '枠名', '時間枠', 'センター確認', 'カート枠化', '確認時刻'
];

const PRESET_HEADERS = [
  'プリセット名', 'イベント名', 'グループ名', '本数', '開始時刻', '終了時刻'
];

const ARCHIVE_HEADERS = [
  '日付', '曜日', '総エントリー数', '4輪台数', 'MOSKIN台数', 'なんでも台数',
  '貸切人数', '持込カート人数', 'RK前半延べ', 'RK後半延べ', '新規合計', '計測器延べ'
];

const FEEDBACK_HEADERS = ['日時', '内容'];

function getSlotDefByNo_(no) {
  const n = Number(no);
  return SLOT_DEFS.find(s => s.no === n) || null;
}

function getSlotDefByLabel_(label) {
  const norm = normalizeTime_(label);
  return SLOT_DEFS.find(s => normalizeTime_(s.label) === norm || s.group === String(label || '').trim()) || null;
}

function normalizeTime_(v) {
  if (v === null || v === undefined) return '';
  return String(v)
    .replace(/[\s\u3000]/g, '')
    .replace(/[~\uFF5E\u301C\u2053\-－ー]/g, '〜')
    .replace(/：/g, ':')
    .trim();
}

function toHalfWidth_(str) {
  return String(str === null || str === undefined ? '' : str)
    .replace(/[０-９]/g, s => String.fromCharCode(s.charCodeAt(0) - 0xFEE0))
    .replace(/[，、]/g, ',')
    .trim();
}

function toSafeInt_(v, defVal) {
  const s = toHalfWidth_(v).replace(/[^\d-]/g, '');
  const n = parseInt(s, 10);
  return isNaN(n) ? (defVal || 0) : n;
}

function getTz_(ss) {
  return (ss && ss.getSpreadsheetTimeZone()) || 'Asia/Tokyo';
}

function formatNow_(ss, fmt) {
  return Utilities.formatDate(new Date(), getTz_(ss), fmt || 'yyyy/MM/dd HH:mm:ss');
}

function getStaffPasscode_() {
  return String(PropertiesService.getScriptProperties().getProperty(PROP_PASSCODE) || '').trim();
}

function getGeminiApiKey_() {
  return String(PropertiesService.getScriptProperties().getProperty(PROP_GEMINI_KEY) || '').trim();
}

/**
 * スプレッドシートを開いた時にカスタムメニューを追加
 */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('🏁 管制システム')
    .addItem('① 新シート構造を一括セットアップ (v2)', 'setupSheetsV2')
    .addItem('② 「総合」シートを再集計・更新', 'manualRebuildSummary')
    .addSeparator()
    .addItem('③ スタッフ用パスコードを設定', 'setStaffPasscodePrompt')
    .addItem('④ Gemini APIキーを設定（スクショ読込用）', 'setGeminiApiKeyPrompt')
    .addItem('⑤ Discord テスト通知を送信', 'testDiscord')
    .addItem('⑥ 受付表リアルタイム編集トリガーを登録', 'installEditTrigger')
    .addSeparator()
    .addItem('⑦ 当日データリセット（実績アーカイブ付き）', 'resetData')
    .addToUi();
}

/**
 * メニューから Gemini API キーを安全に設定
 */
function setGeminiApiKeyPrompt() {
  const ui = SpreadsheetApp.getUi();
  const current = getGeminiApiKey_();
  const res = ui.prompt(
    'Gemini APIキー設定（走行会スクショ読込用）',
    'Google AI Studio (https://aistudio.google.com/apikey) で発行した APIキー（AIza...）を貼り付けてください。' +
      (current ? '\n（現在設定済み）' : '\n（現在未設定）'),
    ui.ButtonSet.OK_CANCEL
  );
  if (res.getSelectedButton() !== ui.Button.OK) return;
  const val = String(res.getResponseText() || '').trim();
  if (!val) {
    ui.alert('APIキーが空のため変更しませんでした。');
    return;
  }
  PropertiesService.getScriptProperties().setProperty(PROP_GEMINI_KEY, val);
  ui.alert('完了', 'Gemini APIキーを保存しました。統合アプリの走行会モードからスクショ読込が利用できます。', ui.ButtonSet.OK);
}

/**
 * メニューからスタッフ用パスコードを安全に設定
 */
function setStaffPasscodePrompt() {
  const ui = SpreadsheetApp.getUi();
  const current = getStaffPasscode_();
  const res = ui.prompt(
    'スタッフ用パスコード設定',
    '統合Webアプリの受付・確認操作に使うパスコード（例: 4桁数字）を入力してください。' +
      (current ? '\n（現在設定済み）' : '\n（現在未設定）'),
    ui.ButtonSet.OK_CANCEL
  );
  if (res.getSelectedButton() !== ui.Button.OK) return;
  const val = toHalfWidth_(res.getResponseText());
  if (!val) {
    ui.alert('パスコードが空のため変更しませんでした。');
    return;
  }
  PropertiesService.getScriptProperties().setProperty(PROP_PASSCODE, val);
  ui.alert('完了', 'スタッフ用パスコードを保存しました。', ui.ButtonSet.OK);
}

/**
 * 新シート構造を一括作成（冪等：既存データは消さずに不足分だけ作成・整形）
 */
function setupSheetsV2() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  // 1. 受付ログ
  let logSh = ss.getSheetByName(SH_LOG);
  if (!logSh) {
    logSh = ss.insertSheet(SH_LOG);
  }
  if (logSh.getLastRow() === 0) {
    logSh.getRange(1, 1, 1, LOG_HEADERS.length).setValues([LOG_HEADERS]);
    styleHeaderRow_(logSh, LOG_HEADERS.length, '#0f172a', '#ffffff');
    logSh.setFrozenRows(1);
  }

  // 2. 枠ステータス（16枠固定）
  let stSh = ss.getSheetByName(SH_STATUS);
  if (!stSh) {
    stSh = ss.insertSheet(SH_STATUS);
  }
  if (stSh.getLastRow() < SLOT_DEFS.length + 1) {
    stSh.clearContents();
    stSh.getRange(1, 1, 1, STATUS_HEADERS.length).setValues([STATUS_HEADERS]);
    styleHeaderRow_(stSh, STATUS_HEADERS.length, '#0f172a', '#ffffff');
    const rows = SLOT_DEFS.map(d => [d.no, d.group, d.label, false, false, '']);
    stSh.getRange(2, 1, rows.length, STATUS_HEADERS.length).setValues(rows);
    stSh.getRange(2, 4, rows.length, 2).insertCheckboxes();
    stSh.setFrozenRows(1);
  }

  // 3. 走行会プリセット
  let prSh = ss.getSheetByName(SH_PRESETS);
  if (!prSh) {
    prSh = ss.insertSheet(SH_PRESETS);
  }
  if (prSh.getLastRow() === 0) {
    prSh.getRange(1, 1, 1, PRESET_HEADERS.length).setValues([PRESET_HEADERS]);
    styleHeaderRow_(prSh, PRESET_HEADERS.length, '#1e3a8a', '#ffffff');
    // サンプルプリセット（編集して利用可能）
    const sample = [
      ['標準4グループ走行会', '〇〇走行会', 'A', '1本目', '09:00', '09:15'],
      ['標準4グループ走行会', '〇〇走行会', 'B', '1本目', '09:15', '09:30'],
      ['標準4グループ走行会', '〇〇走行会', 'C', '1本目', '09:30', '09:45'],
      ['標準4グループ走行会', '〇〇走行会', 'D', '1本目', '09:45', '10:00']
    ];
    prSh.getRange(2, 1, sample.length, PRESET_HEADERS.length).setValues(sample);
    prSh.setFrozenRows(1);
  }

  // 4. 月別実績ログ
  let arSh = ss.getSheetByName(SH_ARCHIVE);
  if (!arSh) {
    arSh = ss.insertSheet(SH_ARCHIVE);
  }
  if (arSh.getLastRow() === 0) {
    arSh.getRange(1, 1, 1, ARCHIVE_HEADERS.length).setValues([ARCHIVE_HEADERS]);
    styleHeaderRow_(arSh, ARCHIVE_HEADERS.length, '#065f46', '#ffffff');
    arSh.setFrozenRows(1);
  }

  // 5. 総合シートを値ベースで再生成
  const state = computeNormalState_(ss);
  syncSummarySheet_(ss, state);
  ensureInstallableEditTrigger_(ss);

  try {
    SpreadsheetApp.getUi().alert(
      'セットアップ完了',
      '新シート構造（受付ログ / 枠ステータス / 走行会プリセット / 月別実績ログ）の作成と「総合」シートの軽量化が完了しました。',
      SpreadsheetApp.getUi().ButtonSet.OK
    );
  } catch (e) {
    console.log('setupSheetsV2 completed (no UI)');
  }
}

function styleHeaderRow_(sheet, numCols, bg, fg) {
  sheet.getRange(1, 1, 1, numCols)
    .setBackground(bg)
    .setFontColor(fg)
    .setFontWeight('bold')
    .setHorizontalAlignment('center');
}

function manualRebuildSummary() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const state = computeNormalState_(ss);
  syncSummarySheet_(ss, state);
  writeNormalCache_(state);
  try {
    SpreadsheetApp.getUi().alert('完了', '「総合」シートを最新データで再集計しました。', SpreadsheetApp.getUi().ButtonSet.OK);
  } catch (e) {}
}

/**
 * インストール型 onEdit トリガーを登録（他アカウント編集でも AuthMode.FULL で即時同期）
 */
function ensureInstallableEditTrigger_(ss) {
  try {
    if (typeof ScriptApp === 'undefined') return false;
    const triggers = ScriptApp.getProjectTriggers();
    const exists = triggers.some(t => t.getHandlerFunction() === 'onSpreadsheetEdit');
    if (!exists) {
      ScriptApp.newTrigger('onSpreadsheetEdit').forSpreadsheet(ss || SpreadsheetApp.getActiveSpreadsheet()).onEdit().create();
    }
    return true;
  } catch (e) {
    return false;
  }
}

function installEditTrigger() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const ok = ensureInstallableEditTrigger_(ss);
  try {
    SpreadsheetApp.getUi().alert(
      ok ? '完了' : '注意',
      ok ? '受付表の手動編集リアルタイム同期トリガーを登録しました。' : 'トリガー登録に失敗しました。スクリプト権限を確認してください。',
      SpreadsheetApp.getUi().ButtonSet.OK
    );
  } catch (e) {}
}

/**
 * スプレッドシートを手動編集した際の同期 ＆ 高速キャッシュ更新
 * - 簡易トリガー onEdit / インストール型トリガー onSpreadsheetEdit の双方に対応（冪等・排他制御付き）
 */
function onSpreadsheetEdit(e) {
  handleSpreadsheetEditEvent_(e);
}

function onEdit(e) {
  handleSpreadsheetEditEvent_(e);
}

function handleSpreadsheetEditEvent_(e) {
  try {
    if (e && e.range) {
      const sh = e.range.getSheet();
      const name = sh.getName();
      if (name === SH_SUMMARY) {
        syncManualSummaryEditToStatus_(sh.getParent(), sh, e.range);
        return;
      }
    }
    invalidateAllCaches_();
  } catch (err) {
    console.warn('onEdit sync warning:', err);
    try { invalidateAllCaches_(); } catch (e2) {}
  }
}

function isCheckedText_(val) {
  if (val === true) return true;
  const s = String(val === null || val === undefined ? '' : val).trim();
  return s === '👍' || s === '確認済み' || s === '確認済' || s === 'TRUE' || s === 'true'
    || s === '○' || s === '〇' || s === '済' || s === '✓' || s === '✔' || s === 'レ'
    || s.toUpperCase() === 'OK';
}

function summaryRowToSlotNo_(row) {
  if (row >= 3 && row <= 9) return row - 2;    // 午前①〜⑦ (1..7)
  if (row >= 12 && row <= 20) return row - 4;  // 午後①〜⑨ (8..16)
  return 0;
}

function syncManualSummaryEditToStatus_(ss, summarySh, range) {
  const r1 = range.getRow();
  const r2 = range.getLastRow();
  const c1 = range.getColumn();
  const c2 = range.getLastColumn();

  const hitsCheck = (c1 <= 10 && c2 >= 10);
  const hitsForce = (c1 <= 11 && c2 >= 11);
  if (!hitsCheck && !hitsForce) {
    invalidateAllCaches_();
    return;
  }

  const lock = LockService.getScriptLock();
  const hasLock = lock.tryLock(5000);
  try {
    let stSh = ss.getSheetByName(SH_STATUS);
    if (!stSh || stSh.getLastRow() < SLOT_DEFS.length + 1) {
      invalidateAllCaches_();
      return;
    }

    const nowHHMM = formatNow_(ss, 'HH:mm');
    let changedForceKart = false;
    let updatedAny = false;

    for (let row = r1; row <= r2; row++) {
      const slotNo = summaryRowToSlotNo_(row);
      if (!slotNo) continue;
      const stRow = slotNo + 1;

      if (hitsCheck) {
        const rawVal = summarySh.getRange(row, 10).getValue();
        const checked = isCheckedText_(rawVal);
        const stRowVals = stSh.getRange(stRow, 4, 1, 3).getValues()[0];
        const curChecked = stRowVals[0] === true || stRowVals[0] === 'TRUE' || stRowVals[0] === '👍' || stRowVals[0] === '確認済み';
        const curForce = stRowVals[1];
        if (curChecked !== checked) {
          stSh.getRange(stRow, 4, 1, 3).setValues([[checked, curForce, checked ? nowHHMM : '']]);
          updatedAny = true;
        }
        const normalized = checked ? '👍' : '未確認';
        if (String(rawVal === null || rawVal === undefined ? '' : rawVal).trim() !== normalized) {
          summarySh.getRange(row, 10).setValue(normalized);
        }
      }
      if (hitsForce) {
        const rawForce = summarySh.getRange(row, 11).getValue();
        const forceBool = rawForce === true || String(rawForce).toUpperCase() === 'TRUE';
        const curForceVal = stSh.getRange(stRow, 5).getValue();
        const curForceBool = curForceVal === true || String(curForceVal).toUpperCase() === 'TRUE';
        if (curForceBool !== forceBool) {
          stSh.getRange(stRow, 5).setValue(forceBool);
          changedForceKart = true;
          updatedAny = true;
        }
      }
    }

    if (updatedAny) {
      SpreadsheetApp.flush();
      invalidateAllCaches_();
      const nextState = computeNormalState_(ss);
      if (changedForceKart) {
        syncSummarySheet_(ss, nextState);
        SpreadsheetApp.flush();
      }
      writeNormalCache_(nextState);
    }
  } finally {
    if (hasLock) lock.releaseLock();
  }
}
