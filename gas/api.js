/**
 * サーキット受付・管制 統合システム v2 - Web App API (doGet / doPost)
 */

function doGet(e) {
  const mode = (e && e.parameter && e.parameter.mode) ? String(e.parameter.mode).trim() : 'normal';
  const sinceRev = (e && e.parameter && e.parameter.sinceRev) ? String(e.parameter.sinceRev).trim() : '';
  const noCache = Boolean(e && e.parameter && e.parameter.nocache === '1');

  try {
    if (mode === 'normal' && !noCache) {
      const cached = readNormalCache_();
      if (cached) {
        if (sinceRev && cached.rev && sinceRev === cached.rev) {
          return createGasResponse_(e, { ok: true, unchanged: true, rev: cached.rev });
        }
        return createGasRawResponse_(e, cached.raw);
      }
    }

    if (mode === 'event' && !noCache) {
      const evCached = readEventCache_();
      if (evCached) return createGasRawResponse_(e, evCached);
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();

    if (mode === 'presets') {
      return createGasResponse_(e, { ok: true, version: 2, presets: readPresets_(ss) });
    }

    if (mode === 'event') {
      const evObj = buildEventResponse_(ss);
      writeEventCache_(evObj);
      return createGasResponse_(e, evObj);
    }

    // 一般営業モード（キャッシュミス時・強制同期時は「総合」手動編集も突き合わせてから最新状態を返す）
    let rec = { changed: false, forceKartChanged: false };
    const readLock = LockService.getScriptLock();
    const gotLock = readLock.tryLock(3000);
    try {
      rec = reconcileSummaryManualEdits_(ss);
    } finally {
      if (gotLock) readLock.releaseLock();
    }
    const state = computeNormalState_(ss);
    if (rec.forceKartChanged) {
      syncSummarySheet_(ss, state);
      SpreadsheetApp.flush();
    }
    writeNormalCache_(state);
    return createGasResponse_(e, {
      ok: true,
      version: 2,
      mode: 'normal',
      rev: state.rev,
      updatedAt: state.updatedAt,
      passCodeRequired: Boolean(getStaffPasscode_()),
      geminiConfigured: Boolean(getGeminiApiKey_()),
      slots: state.slots,
      entries: state.entries,
      passKarts: state.passKarts,
      stats: state.stats
    });
  } catch (err) {
    console.error(err);
    return createGasResponse_(e, { ok: false, error: String(err && err.message ? err.message : err) });
  }
}

function doPost(e) {
  let body = {};
  try {
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    body = JSON.parse(raw);
  } catch (err) {
    return createJsonOutput_({ ok: false, error: 'リクエストJSONの解析に失敗しました' });
  }

  const action = String(body.action || '').trim();
  if (!action) return createJsonOutput_({ ok: false, error: 'action が指定されていません' });

  // ご意見・ご要望（PIN不要・通知なし・日時と内容の2列のみ保存）
  if (action === 'submitFeedback') {
    return createJsonOutput_(handleSubmitFeedback_(body.message));
  }

  // パスコード認証チェック
  const configuredPin = getStaffPasscode_();
  if (!configuredPin) {
    return createJsonOutput_({
      ok: false,
      code: 'PIN_NOT_CONFIGURED',
      error: 'スプレッドシート側でスタッフパスコードが未設定です。メニュー「🏁 管制システム → ③ スタッフ用パスコードを設定」から設定してください。'
    });
  }
  const providedPin = toHalfWidth_(body.pin || '');
  if (providedPin !== configuredPin) {
    return createJsonOutput_({ ok: false, code: 'INVALID_PIN', error: 'パスコードが正しくありません' });
  }

  if (action === 'verifyPin') {
    return createJsonOutput_({ ok: true, verified: true });
  }

  // Gemini 画像解析はシートロックを取らずに並列実行（他端末の受付操作をブロックしない）
  if (action === 'parseEventImage') {
    return createJsonOutput_(parseEventImagesWithGemini_(body.images || []));
  }

  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
  } catch (err) {
    return createJsonOutput_({ ok: false, error: '他の端末が書き込み中です。数秒後にもう一度お試しください。' });
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let result = { ok: true };

    if (action === 'addEntry') {
      result = handleAddEntry_(ss, body.payload || {});
    } else if (action === 'updateEntry') {
      result = handleUpdateEntry_(ss, body.payload || {});
    } else if (action === 'cancelEntry') {
      result = handleCancelEntry_(ss, body.id);
    } else if (action === 'toggleCenterCheck') {
      result = handleToggleStatus_(ss, body.slotNo, 'checked', body.value);
    } else if (action === 'toggleForceKart') {
      result = handleToggleStatus_(ss, body.slotNo, 'forceKart', body.value);
    } else if (action === 'updatePassKart') {
      result = handleUpdatePassKart_(ss, body.payload || {});
    } else if (action === 'applyEventPreset') {
      const applied = applyPresetToEventSheet_(ss, String(body.presetName || ''));
      const evData = buildEventResponse_(ss);
      writeEventCache_(evData);
      result = { ok: true, applied: applied, eventData: evData };
    } else if (action === 'saveEventSchedule') {
      const saved = saveEventScheduleToSheet_(ss, body.payload || {});
      const evData = buildEventResponse_(ss);
      writeEventCache_(evData);
      result = { ok: true, saved: saved, eventData: evData };
    } else if (action === 'resetDaily') {
      result = resetData({ skipUi: true });
    } else {
      result = { ok: false, error: '未対応の action です: ' + action };
    }

    SpreadsheetApp.flush();
    return createJsonOutput_(result);
  } catch (err) {
    console.error(err);
    return createJsonOutput_({ ok: false, error: String(err && err.message ? err.message : err) });
  } finally {
    lock.releaseLock();
  }
}

// ===== 書き込みハンドラ =====

function handleAddEntry_(ss, p) {
  const def = getSlotDefByNo_(p.slotNo);
  if (!def) throw new Error('有効な走行枠を選択してください');

  const category = String(p.category || '').trim();
  if (VALID_CATEGORIES.indexOf(category) === -1) throw new Error('無効な枠種別です: ' + category);

  let logSh = ss.getSheetByName(SH_LOG);
  if (!logSh) {
    setupSheetsV2();
    logSh = ss.getSheetByName(SH_LOG);
  }

  // 先に「総合」シート側の手動チェックを取り込み、他枠の👍を失わないようにする
  reconcileSummaryManualEdits_(ss, def.no, 'checked');

  // 1回だけ読み込み、メモリ上で新エントリーを追加して再読み込みを省略
  const existingEntries = readEntries_(ss, false);
  const statusMap = readSlotStatuses_(ss);
  const prevState = computeNormalState_(ss, existingEntries, statusMap);
  const prevSlot = prevState.slots.find(s => s.no === def.no);

  const nowStr = formatNow_(ss, 'yyyy/MM/dd HH:mm:ss');
  const nowHHMM = formatNow_(ss, 'HH:mm');
  const id = 'E' + Utilities.formatDate(new Date(), getTz_(ss), 'HHmmss') + '_' + Math.floor(Math.random() * 9000 + 1000);

  const rk1 = category === 'レンタルカート' ? Math.max(0, toSafeInt_(p.rk1, 0)) : 0;
  const rk2 = category === 'レンタルカート' ? Math.max(0, toSafeInt_(p.rk2, 0)) : 0;
  if (category === 'レンタルカート' && rk1 === 0 && rk2 === 0) {
    throw new Error('レンタルカートは前半または後半の人数を1名以上入力してください');
  }

  const count = category === 'レンタルカート' ? (rk1 + rk2) : Math.max(1, toSafeInt_(p.count, 1));
  const extraCount = Math.max(0, toSafeInt_(p.extraCount, 0));
  const transponderNo = toHalfWidth_(p.transponderNo || '');
  let transponderCount = Math.max(0, toSafeInt_(p.transponderCount, 0));
  if (transponderCount === 0 && transponderNo) transponderCount = 1;
  const newCount = Math.max(0, toSafeInt_(p.newCount, 0));
  const bibNo = toHalfWidth_(p.bibNo || '');
  const carInfo = String(p.carInfo || '').trim();
  const passPlan = category === '持込カート' ? String(p.passPlan || '').trim() : '';
  const endSlotNo = category === '持込カート' ? toSafeInt_(p.endSlotNo, 0) : 0;

  const row = [
    id, nowStr, nowStr, def.no, def.label, category,
    count, extraCount, transponderCount, transponderNo, newCount,
    bibNo, carInfo, rk1, rk2, passPlan, endSlotNo || '', '有効'
  ];
  logSh.appendRow(row);

  // 新規受付が入ったら該当枠のセンター確認を未確認に戻す
  if (statusMap[def.no] && statusMap[def.no].checked) {
    setSlotStatusField_(ss, def.no, 'checked', false);
    statusMap[def.no].checked = false;
    statusMap[def.no].checkedAt = '';
  }

  const createdEntry = {
    id: id, createdAt: nowHHMM, updatedAt: nowHHMM,
    slotNo: def.no, timeLabel: def.label, category: category,
    count: count, extraCount: extraCount, transponderCount: transponderCount,
    transponderNo: transponderNo, newCount: newCount, bibNo: bibNo,
    carInfo: carInfo, rk1: rk1, rk2: rk2, passPlan: passPlan,
    endSlotNo: endSlotNo, status: '有効'
  };
  existingEntries.push(createdEntry);

  const nextState = computeNormalState_(ss, existingEntries, statusMap);
  syncSummarySheet_(ss, nextState);
  writeNormalCache_(nextState);

  const nextSlot = nextState.slots.find(s => s.no === def.no);
  try {
    notifyFirstEntryV2_(ss, createdEntry, prevSlot, nextSlot);
  } catch (err) {
    console.error('Discord通知エラー:', err);
  }

  return { ok: true, id: id, state: nextState };
}

function handleUpdateEntry_(ss, p) {
  const id = String(p.id || '').trim();
  if (!id) throw new Error('更新対象のIDがありません');

  const logSh = ss.getSheetByName(SH_LOG);
  if (!logSh) throw new Error('受付ログシートが見つかりません');

  const allEntries = readEntries_(ss, true);
  const target = allEntries.find(e => e.id === id);
  if (!target) throw new Error('対象のエントリーが見つかりません');

  const def = getSlotDefByNo_(p.slotNo || target.slotNo) || getSlotDefByNo_(target.slotNo);
  const category = VALID_CATEGORIES.indexOf(p.category) !== -1 ? p.category : target.category;
  const rk1 = category === 'レンタルカート' ? Math.max(0, toSafeInt_(p.rk1, 0)) : 0;
  const rk2 = category === 'レンタルカート' ? Math.max(0, toSafeInt_(p.rk2, 0)) : 0;
  const count = category === 'レンタルカート' ? (rk1 + rk2) : Math.max(1, toSafeInt_(p.count, target.count || 1));
  const extraCount = p.extraCount !== undefined ? Math.max(0, toSafeInt_(p.extraCount, 0)) : target.extraCount;
  const transponderNo = p.transponderNo !== undefined ? toHalfWidth_(p.transponderNo) : target.transponderNo;
  let transponderCount = p.transponderCount !== undefined ? Math.max(0, toSafeInt_(p.transponderCount, 0)) : target.transponderCount;
  if (transponderCount === 0 && transponderNo) transponderCount = 1;
  const newCount = p.newCount !== undefined ? Math.max(0, toSafeInt_(p.newCount, 0)) : target.newCount;
  const bibNo = p.bibNo !== undefined ? toHalfWidth_(p.bibNo) : target.bibNo;
  const carInfo = p.carInfo !== undefined ? String(p.carInfo).trim() : target.carInfo;
  const passPlan = category === '持込カート' ? (p.passPlan !== undefined ? String(p.passPlan).trim() : target.passPlan) : '';
  const endSlotNo = category === '持込カート' ? (p.endSlotNo !== undefined ? toSafeInt_(p.endSlotNo, 0) : target.endSlotNo) : 0;

  const updatedRow = [
    target.id,
    logSh.getRange(target.rowIndex, 2).getValue(),
    formatNow_(ss, 'yyyy/MM/dd HH:mm:ss'),
    def.no, def.label, category,
    count, extraCount, transponderCount, transponderNo, newCount,
    bibNo, carInfo, rk1, rk2, passPlan, endSlotNo || '', '有効'
  ];
  logSh.getRange(target.rowIndex, 1, 1, LOG_HEADERS.length).setValues([updatedRow]);

  // メモリ上で差し替えてシート再読込を省略
  Object.assign(target, {
    slotNo: def.no, timeLabel: def.label, category: category,
    count: count, extraCount: extraCount, transponderCount: transponderCount,
    transponderNo: transponderNo, newCount: newCount, bibNo: bibNo,
    carInfo: carInfo, rk1: rk1, rk2: rk2, passPlan: passPlan,
    endSlotNo: endSlotNo, status: '有効'
  });
  reconcileSummaryManualEdits_(ss);
  const activeEntries = allEntries.filter(e => e.status === '有効');
  const nextState = computeNormalState_(ss, activeEntries, readSlotStatuses_(ss));
  syncSummarySheet_(ss, nextState);
  writeNormalCache_(nextState);
  return { ok: true, id: id, state: nextState };
}

function handleCancelEntry_(ss, id) {
  const targetId = String(id || '').trim();
  if (!targetId) throw new Error('キャンセル対象のIDがありません');

  const logSh = ss.getSheetByName(SH_LOG);
  if (!logSh) throw new Error('受付ログシートが見つかりません');

  const entries = readEntries_(ss, false);
  const target = entries.find(e => e.id === targetId);
  if (!target) throw new Error('有効なエントリーが見つかりません');

  logSh.getRange(target.rowIndex, 3).setValue(formatNow_(ss, 'yyyy/MM/dd HH:mm:ss'));
  logSh.getRange(target.rowIndex, 18).setValue('キャンセル');

  reconcileSummaryManualEdits_(ss);
  const remaining = entries.filter(e => e.id !== targetId);
  const nextState = computeNormalState_(ss, remaining, readSlotStatuses_(ss));
  syncSummarySheet_(ss, nextState);
  writeNormalCache_(nextState);

  const nextSlot = nextState.slots.find(s => s.no === target.slotNo);
  try {
    notifySlotBecameEmpty_(ss, target, nextSlot);
  } catch (err) {
    console.error('Discordキャンセル通知エラー:', err);
  }

  return { ok: true, id: targetId, state: nextState };
}

function handleUpdatePassKart_(ss, p) {
  return handleUpdateEntry_(ss, {
    id: p.id,
    extraCount: p.extraCount,
    endSlotNo: p.endSlotNo,
    bibNo: p.bibNo,
    transponderNo: p.transponderNo
  });
}

function handleToggleStatus_(ss, slotNo, field, value) {
  const no = toSafeInt_(slotNo, 0);
  if (no < 1 || no > 16) throw new Error('枠Noが不正です');

  // 他枠の「総合」シート手動入力を先に保全してから対象枠のみ更新
  const rec = reconcileSummaryManualEdits_(ss, no, field);

  const boolVal = Boolean(value);
  const nowHHMM = boolVal ? formatNow_(ss, 'HH:mm') : '';
  setSlotStatusField_(ss, no, field, boolVal, nowHHMM);
  SpreadsheetApp.flush();

  const statusMap = readSlotStatuses_(ss);
  if (statusMap[no]) {
    if (field === 'checked') { statusMap[no].checked = boolVal; statusMap[no].checkedAt = nowHHMM; }
    else if (field === 'forceKart') { statusMap[no].forceKart = boolVal; }
  }
  const nextState = computeNormalState_(ss, readEntries_(ss, false), statusMap);
  if (field === 'checked' && !rec.forceKartChanged) {
    syncSummaryCheckCellOnly_(ss, no, boolVal); // 1セルだけ超高速更新
  } else {
    syncSummarySheet_(ss, nextState);
  }
  writeNormalCache_(nextState);
  return { ok: true, slotNo: no, field: field, value: boolVal, state: nextState };
}

function setSlotStatusField_(ss, slotNo, field, boolVal, nowHHMM) {
  let stSh = ss.getSheetByName(SH_STATUS);
  if (!stSh || stSh.getLastRow() < SLOT_DEFS.length + 1) {
    setupSheetsV2();
    stSh = ss.getSheetByName(SH_STATUS);
  }
  const row = slotNo + 1;
  if (field === 'checked') {
    const curForce = stSh.getRange(row, 5).getValue();
    stSh.getRange(row, 4, 1, 3).setValues([[boolVal, curForce, boolVal ? (nowHHMM || formatNow_(ss, 'HH:mm')) : '']]);
  } else if (field === 'forceKart') {
    stSh.getRange(row, 5).setValue(boolVal);
  }
}

// ===== 走行会シート読み取り（既存互換＋プリセット一覧付き） =====

function buildEventResponse_(ss) {
  let sheet = ss.getSheetByName(SH_EVENT) || ss.getSheets().find(s => s.getName().includes('走行会') && s.getName() !== SH_PRESETS);
  const presets = readPresets_(ss);
  if (!sheet) {
    return { ok: false, version: 2, mode: 'event', error: '「走行会」シートが見つかりません', slots: [], presets: presets };
  }

  const rows = sheet.getDataRange().getDisplayValues();
  const slots = [];
  const groupCounts = {};
  const timeRe = /(\d{1,2}:\d{2})/;
  let eventName = '';

  for (let i = 0; i < Math.min(rows.length, 5); i++) {
    const c0 = String(rows[i][0] || '').trim(), c1 = String(rows[i][1] || '').trim();
    if (/^(イベント名|大会名|走行会名|タイトル|主催|名称)$/.test(c0) && c1) { eventName = c1; break; }
  }
  if (!eventName && rows.length > 0) {
    const b1 = String(rows[0][1] || '').trim(), a1 = String(rows[0][0] || '').trim();
    if (b1 && b1 !== '本数' && !b1.includes(':')) eventName = b1;
    else if (a1 && a1 !== 'イベント名' && a1 !== 'グループ名' && !a1.includes(':')) eventName = a1;
  }
  if (!eventName) eventName = sheet.getName().replace(/^走行会[\s_＿\-－:：]*/, '').trim() || '走行会';

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i].map(c => String(c || '').trim());
    if (!r.some(Boolean)) continue;
    const joined = r.join(' ');
    if (joined.includes('イベント名') || (joined.includes('グループ名') && joined.includes('開始時刻'))) continue;
    if (r[0] === eventName && r.filter(Boolean).length === 1) continue;

    const times = [];
    r.forEach((cell, idx) => {
      const m = cell.replace(/：/g, ':').match(timeRe);
      if (m) times.push({ col: idx, val: m[1].padStart(5, '0') });
    });
    if (times.length >= 2) {
      const start = times.length >= 4 ? times[2].val : times[0].val;
      const end   = times.length >= 4 ? times[3].val : times[1].val;
      const texts = r.filter(v => v !== '' && !timeRe.test(v) && !v.includes('〜') && !v.includes('-'));
      const group = texts[0] || 'A';
      let session = texts[1] || '';
      if (!session) { groupCounts[group] = (groupCounts[group] || 0) + 1; session = groupCounts[group] + '本目'; }
      else if (/^\d+$/.test(session)) session = session + '本目';
      slots.push({ group: group, name: group, session: session, type: session, start: start, end: end });
    }
  }

  return { ok: true, version: 2, mode: 'event', eventName: eventName, geminiConfigured: Boolean(getGeminiApiKey_()), slots: slots, presets: presets };
}

function createGasResponse_(e, obj) {
  return createGasRawResponse_(e, JSON.stringify(obj));
}

function createGasRawResponse_(e, jsonStr) {
  if (e && e.parameter && e.parameter.callback) {
    return ContentService.createTextOutput(e.parameter.callback + '(' + jsonStr + ')').setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(jsonStr).setMimeType(ContentService.MimeType.JSON);
}

function handleSubmitFeedback_(rawMessage) {
  const message = String(rawMessage === null || rawMessage === undefined ? '' : rawMessage).trim();
  if (!message) {
    return { ok: false, error: 'ご意見・ご要望の内容を入力してください' };
  }
  const trimmed = message.length > 2000 ? message.slice(0, 2000) : message;

  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
  } catch (err) {
    return { ok: false, error: '混み合っています。数秒後にもう一度送信してください。' };
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let sh = ss.getSheetByName(SH_FEEDBACK);
    if (!sh) {
      sh = ss.insertSheet(SH_FEEDBACK);
    }
    if (sh.getLastRow() === 0) {
      sh.getRange(1, 1, 1, FEEDBACK_HEADERS.length).setValues([FEEDBACK_HEADERS]);
      styleHeaderRow_(sh, FEEDBACK_HEADERS.length, '#1e293b', '#ffffff');
      sh.setFrozenRows(1);
      sh.setColumnWidth(1, 160);
      sh.setColumnWidth(2, 640);
    }
    const savedAt = formatNow_(ss, 'yyyy/MM/dd HH:mm');
    const nextRow = Math.max(2, sh.getLastRow() + 1);
    sh.getRange(nextRow, 1, 1, 2).setValues([[savedAt, trimmed]]);
    sh.getRange(nextRow, 1).setNumberFormat('@').setVerticalAlignment('top');
    sh.getRange(nextRow, 2).setWrap(true).setVerticalAlignment('top');
    SpreadsheetApp.flush();
    return { ok: true, action: 'submitFeedback', savedAt: savedAt };
  } catch (err) {
    console.error(err);
    return { ok: false, error: String(err && err.message ? err.message : err) };
  } finally {
    lock.releaseLock();
  }
}

function createJsonOutput_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
