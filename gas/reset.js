/**
 * サーキット受付・管制 統合システム v2 - 日次アーカイブ ＆ 一括リセット
 */

/**
 * 当日の集計を「月別実績ログ」へ自動アーカイブ（同日データがあれば上書き更新）
 */
function archiveTodayToMonthlyLog_(ss, state, targetDate) {
  const s = (state && state.stats) ? state.stats : computeNormalState_(ss).stats;
  if (!s || s.totalEntries === 0) return false;

  let sh = ss.getSheetByName(SH_ARCHIVE);
  if (!sh) {
    sh = ss.insertSheet(SH_ARCHIVE);
    sh.getRange(1, 1, 1, ARCHIVE_HEADERS.length).setValues([ARCHIVE_HEADERS]);
    styleHeaderRow_(sh, ARCHIVE_HEADERS.length, '#065f46', '#ffffff');
    sh.setFrozenRows(1);
  }

  const tz = getTz_(ss);
  const d = targetDate || new Date();
  const weekdays = ['日', '月', '火', '水', '木', '金', '土'];
  const dateStr = Utilities.formatDate(d, tz, 'yyyy/MM/dd');
  const dow = weekdays[d.getDay()];

  const rowData = [
    dateStr,
    dow,
    s.totalEntries,
    s.fourWheel,
    s.moskin,
    s.nandemo,
    s.kashikiri,
    s.passKart,
    s.rk1,
    s.rk2,
    s.newEntry,
    s.transponder
  ];

  // 同日レコードが既にあれば更新、なければ追記
  const lastRow = sh.getLastRow();
  if (lastRow >= 2) {
    const dates = sh.getRange(2, 1, lastRow - 1, 1).getDisplayValues();
    for (let i = 0; i < dates.length; i++) {
      if (String(dates[i][0]).trim() === dateStr) {
        sh.getRange(i + 2, 1, 1, rowData.length).setValues([rowData]);
        return true;
      }
    }
  }
  sh.appendRow(rowData);
  return true;
}

/**
 * 日次データ一括リセット
 * - スプレッドシートUI手動実行 / 毎日0時トリガー / WebアプリPOST のすべてに対応
 * - 0時自動トリガー時は前日日付で「月別実績ログ」へ自動退避してからクリア
 */
function resetData(options) {
  const skipUi = Boolean(options && options.skipUi);
  let ui = null;
  let isScheduledTrigger = false;

  if (!skipUi) {
    try {
      ui = SpreadsheetApp.getUi();
      const response = ui.alert(
        'データリセットの確認',
        '本日の集計を「月別実績ログ」へ保存したあと、「受付ログ」「枠ステータス」「総合」を初期化しますか？\n※この操作は元に戻せません。',
        ui.ButtonSet.YES_NO
      );
      if (response !== ui.Button.YES) return { ok: false, cancelled: true };
    } catch (e) {
      isScheduledTrigger = true;
      console.log('自動トリガーによる日次アーカイブ＆リセットを開始します');
    }
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const state = computeNormalState_(ss);

  // 1. リセット前の自動アーカイブ（0時〜5時の自動実行時は前日営業分として記録）
  let archiveDate = new Date();
  if (isScheduledTrigger && archiveDate.getHours() < 6) {
    archiveDate = new Date(archiveDate.getTime() - 12 * 60 * 60 * 1000);
  }
  const archived = archiveTodayToMonthlyLog_(ss, state, archiveDate);

  // 2. Discord 通知済みフラグをクリア
  clearNotifiedFlags();

  // 3. 受付ログの2行目以降を削除
  const logSh = ss.getSheetByName(SH_LOG);
  if (logSh) {
    const lastRow = logSh.getLastRow();
    if (lastRow >= 2) {
      if (logSh.getFrozenRows() < 1) logSh.setFrozenRows(1);
      if (lastRow === logSh.getMaxRows()) logSh.insertRowAfter(lastRow);
      logSh.deleteRows(2, lastRow - 1);
    }
  }

  // 4. 枠ステータス（確認・カート枠化・確認時刻）を初期化
  const stSh = ss.getSheetByName(SH_STATUS);
  if (stSh && stSh.getLastRow() >= 2) {
    const rows = SLOT_DEFS.map(d => [d.no, d.group, d.label, false, false, '']);
    stSh.getRange(2, 1, rows.length, STATUS_HEADERS.length).setValues(rows);
  }

  // 5. 総合シートを空き状態へ再生成 ＆ キャッシュ更新
  const freshState = computeNormalState_(ss);
  syncSummarySheet_(ss, freshState);
  writeNormalCache_(freshState);
  SpreadsheetApp.flush();

  if (ui) {
    ui.alert(
      '完了',
      (archived ? '本日の実績を「月別実績ログ」へ保存し、' : '') + 'データのリセットが完了しました。',
      ui.ButtonSet.OK
    );
  }
  return { ok: true, archived: archived, state: freshState };
}

// ===== 旧トリガー互換シム（移行中のエラーメール防止） =====
function scheduledSync() {
  // v2 ではWebアプリ側がリアルタイム同期するため不要
}
function onFormSubmitTrigger() {
  // v2 ではWeb受付API経由のため不要
}
