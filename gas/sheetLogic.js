/**
 * サーキット受付・管制 統合システム v2 - 集計ロジック ＆ 総合シート書き出し ＆ 高速キャッシュ
 */

const CACHE_KEY_NORMAL = 'rc_v2_normal_payload';
const CACHE_KEY_EVENT  = 'rc_v2_event_payload';
const CACHE_KEY_REV    = 'rc_v2_normal_rev';
const CACHE_TTL_SEC    = 20;  // 20秒（書き込み時に即更新＋シート直接編集も最大20秒で自動追従）

function getScriptCacheSafe_() {
  try { return CacheService.getScriptCache(); } catch (e) { return null; }
}

function invalidateAllCaches_() {
  const cache = getScriptCacheSafe_();
  if (!cache) return;
  try { cache.removeAll([CACHE_KEY_NORMAL, CACHE_KEY_EVENT, CACHE_KEY_REV]); } catch (e) {}
}

function writeNormalCache_(state) {
  const cache = getScriptCacheSafe_();
  if (!cache || !state) return;
  try {
    const rev = state.rev || String(Date.now());
    state.rev = rev;
    let passReq = true;
    let gemCfg = false;
    try { passReq = Boolean(getStaffPasscode_()); } catch (e1) {}
    try { gemCfg = Boolean(getGeminiApiKey_()); } catch (e2) {}
    const payload = JSON.stringify({
      ok: true,
      version: 2,
      mode: 'normal',
      rev: rev,
      updatedAt: state.updatedAt,
      passCodeRequired: passReq,
      geminiConfigured: gemCfg,
      slots: state.slots,
      entries: state.entries,
      passKarts: state.passKarts,
      stats: state.stats
    });
    // CacheService 1エントリ上限100KB未満なら高速キャッシュに保存
    if (payload.length < 95000) {
      cache.put(CACHE_KEY_NORMAL, payload, CACHE_TTL_SEC);
      cache.put(CACHE_KEY_REV, rev, CACHE_TTL_SEC);
    } else {
      cache.removeAll([CACHE_KEY_NORMAL, CACHE_KEY_REV]);
    }
  } catch (e) {
    invalidateAllCaches_();
  }
}

function readNormalCache_() {
  const cache = getScriptCacheSafe_();
  if (!cache) return null;
  try {
    const raw = cache.get(CACHE_KEY_NORMAL);
    const rev = cache.get(CACHE_KEY_REV);
    if (raw) return { raw: raw, rev: rev || '' };
  } catch (e) {}
  return null;
}

function writeEventCache_(eventObj) {
  const cache = getScriptCacheSafe_();
  if (!cache || !eventObj) return;
  try {
    const payload = JSON.stringify(eventObj);
    if (payload.length < 95000) cache.put(CACHE_KEY_EVENT, payload, CACHE_TTL_SEC);
  } catch (e) {}
}

function readEventCache_() {
  const cache = getScriptCacheSafe_();
  if (!cache) return null;
  try { return cache.get(CACHE_KEY_EVENT); } catch (e) { return null; }
}

/**
 * 受付ログから有効エントリー一覧を取得
 */
function readEntries_(ss, includeCancelled) {
  const sh = ss.getSheetByName(SH_LOG);
  if (!sh || sh.getLastRow() < 2) return [];

  const values = sh.getRange(2, 1, sh.getLastRow() - 1, LOG_HEADERS.length).getValues();
  const list = [];
  for (let i = 0; i < values.length; i++) {
    const r = values[i];
    const id = String(r[0] || '').trim();
    if (!id) continue;
    const status = String(r[17] || '有効').trim();
    if (!includeCancelled && status !== '有効') continue;

    const slotNo = toSafeInt_(r[3], 0);
    const def = getSlotDefByNo_(slotNo) || getSlotDefByLabel_(r[4]);
    list.push({
      rowIndex: i + 2,
      id: id,
      createdAt: formatCellTime_(r[1], ss),
      updatedAt: formatCellTime_(r[2], ss),
      slotNo: def ? def.no : slotNo,
      timeLabel: def ? def.label : String(r[4] || ''),
      category: String(r[5] || '').trim(),
      count: toSafeInt_(r[6], 0),
      extraCount: toSafeInt_(r[7], 0),
      transponderCount: toSafeInt_(r[8], 0),
      transponderNo: String(r[9] || '').trim(),
      newCount: toSafeInt_(r[10], 0),
      bibNo: String(r[11] || '').trim(),
      carInfo: String(r[12] || '').trim(),
      rk1: toSafeInt_(r[13], 0),
      rk2: toSafeInt_(r[14], 0),
      passPlan: String(r[15] || '').trim(),
      endSlotNo: toSafeInt_(r[16], 0),
      status: status
    });
  }
  return list;
}

function formatCellTime_(v, ss) {
  if (v instanceof Date) {
    return Utilities.formatDate(v, getTz_(ss), 'HH:mm');
  }
  const s = String(v || '').trim();
  const m = s.match(/(\d{1,2}:\d{2})/);
  return m ? m[1] : s;
}

/**
 * 「総合」シートの J列（センターチェック）/ K列（カート枠化）と「枠ステータス」を突き合わせ、
 * スプレッドシート直接編集（onEdit未発火やAPI編集含む）を取りこぼさず同期する
 * @return {{ changed: boolean, forceKartChanged: boolean }}
 */
function reconcileSummaryManualEdits_(ss, excludeSlotNo, excludeField) {
  const sumSh = ss.getSheetByName(SH_SUMMARY);
  const stSh = ss.getSheetByName(SH_STATUS);
  if (!sumSh || !stSh || sumSh.getLastRow() < 20 || stSh.getLastRow() < SLOT_DEFS.length + 1) {
    return { changed: false, forceKartChanged: false };
  }

  // 1回の読み込みで J3:K20 (18行x2列) と 枠ステータス D2:F17 (16行x3列) を比較
  const sumVals = sumSh.getRange(3, 10, 18, 2).getValues();
  const stVals = stSh.getRange(2, 4, SLOT_DEFS.length, 3).getValues();
  const nowHHMM = formatNow_(ss, 'HH:mm');

  let changed = false;
  let forceKartChanged = false;
  const normSummaryUpdates = []; // [{ row, val }]

  for (let i = 0; i < SLOT_DEFS.length; i++) {
    const slotNo = i + 1;
    const sumOffset = slotNo <= 7 ? (slotNo - 1) : (slotNo + 1); // 午前:0..6(行3..9), 午後:9..17(行12..20)
    const rawCheck = sumVals[sumOffset][0];
    const rawForce = sumVals[sumOffset][1];

    const stChecked = stVals[i][0] === true || stVals[i][0] === 'TRUE' || stVals[i][0] === '👍' || stVals[i][0] === '確認済み';
    const stForce = stVals[i][1] === true || stVals[i][1] === 'TRUE';

    const skipCheck = (excludeSlotNo === slotNo && (!excludeField || excludeField === 'checked'));
    const skipForce = (excludeSlotNo === slotNo && (!excludeField || excludeField === 'forceKart'));

    if (!skipCheck) {
      const sumChecked = isCheckedText_(rawCheck);
      if (sumChecked !== stChecked) {
        stVals[i][0] = sumChecked;
        stVals[i][2] = sumChecked ? nowHHMM : '';
        changed = true;
        const normalized = sumChecked ? '👍' : '未確認';
        if (String(rawCheck === null || rawCheck === undefined ? '' : rawCheck).trim() !== normalized) {
          normSummaryUpdates.push({ row: slotNo <= 7 ? (slotNo + 2) : (slotNo + 4), val: normalized });
        }
      }
    }

    if (!skipForce) {
      const sumForce = rawForce === true || String(rawForce).toUpperCase() === 'TRUE';
      if (sumForce !== stForce) {
        stVals[i][1] = sumForce;
        changed = true;
        forceKartChanged = true;
      }
    }
  }

  if (changed) {
    stSh.getRange(2, 4, SLOT_DEFS.length, 3).setValues(stVals);
    normSummaryUpdates.forEach(u => sumSh.getRange(u.row, 10).setValue(u.val));
    SpreadsheetApp.flush();
  }
  return { changed: changed, forceKartChanged: forceKartChanged };
}

/**
 * 枠ステータスシートから確認・カート枠化状態を取得
 */
function readSlotStatuses_(ss) {
  const map = {};
  SLOT_DEFS.forEach(d => {
    map[d.no] = { checked: false, forceKart: false, checkedAt: '' };
  });
  const sh = ss.getSheetByName(SH_STATUS);
  if (!sh || sh.getLastRow() < 2) return map;

  const rows = sh.getRange(2, 1, Math.min(SLOT_DEFS.length, sh.getLastRow() - 1), STATUS_HEADERS.length).getValues();
  rows.forEach(r => {
    const no = toSafeInt_(r[0], 0);
    if (map[no]) {
      map[no] = {
        checked: r[3] === true || r[3] === 'TRUE' || r[3] === '👍' || r[3] === '確認済み',
        forceKart: r[4] === true || r[4] === 'TRUE',
        checkedAt: formatCellTime_(r[5], ss)
      };
    }
  });
  return map;
}

/**
 * 持込カート通し走行の対象枠範囲を算出（隔枠ルール: 1枠おき）
 */
function resolvePassKartRange_(entry) {
  const plan = String(entry.passPlan || '').trim();
  const startSlot = entry.slotNo > 0 ? entry.slotNo : (plan === '午後' ? 8 : 1);
  let endSlot = entry.endSlotNo > 0 ? entry.endSlotNo : 0;
  if (!endSlot) {
    if (plan === '午前') endSlot = 7;
    else if (plan === '午後' || plan === '1日') endSlot = 16;
    else endSlot = startSlot; // 単発
  }
  return { startSlot: startSlot, endSlot: Math.max(startSlot, Math.min(16, endSlot)), isPass: Boolean(plan) };
}

function isPassKartActiveAtSlot_(entry, slotNo) {
  const range = resolvePassKartRange_(entry);
  if (slotNo < range.startSlot || slotNo > range.endSlot) return false;
  if (!range.isPass) return slotNo === range.startSlot;
  return ((slotNo - range.startSlot) % 2) === 0;
}

/**
 * 現在の一般営業状態を一括算出（メモリ上の entries / statusMap を渡せば再読み込みを省略可能）
 */
function computeNormalState_(ss, preloadedEntries, preloadedStatusMap) {
  const entries = Array.isArray(preloadedEntries) ? preloadedEntries : readEntries_(ss, false);
  const statusMap = preloadedStatusMap || readSlotStatuses_(ss);

  const passEntries = entries.filter(e => e.category === '持込カート');
  const passKarts = passEntries.map(e => {
    const range = resolvePassKartRange_(e);
    const startDef = getSlotDefByNo_(range.startSlot);
    const endDef = getSlotDefByNo_(range.endSlot);
    const totalCount = Math.max(1, e.count) + Math.max(0, e.extraCount);
    return {
      id: e.id,
      slotNo: range.startSlot,
      startLabel: startDef ? startDef.label : e.timeLabel,
      startGroup: startDef ? startDef.group : '',
      passPlan: e.passPlan || '単発',
      planDisplay: e.passPlan ? (e.passPlan + ' (' + (startDef ? startDef.label : '') + ')') : (startDef ? startDef.label : ''),
      endSlotNo: e.endSlotNo || 0,
      effectiveEndSlotNo: range.endSlot,
      endGroup: e.endSlotNo && endDef ? endDef.group : '',
      count: Math.max(1, e.count),
      extraCount: Math.max(0, e.extraCount),
      totalCount: totalCount,
      bibNo: e.bibNo || '',
      transponderCount: e.transponderCount,
      transponderNo: e.transponderNo || '',
      carInfo: e.carInfo || '',
      createdAt: e.createdAt
    };
  });

  const slots = SLOT_DEFS.map(def => {
    const st = statusMap[def.no] || { checked: false, forceKart: false, checkedAt: '' };
    const directAll = entries.filter(e => e.slotNo === def.no && e.category !== '持込カート');
    const activePass = passEntries.filter(e => isPassKartActiveAtSlot_(e, def.no));

    const hasKashikiri = directAll.some(e => e.category === '貸切');
    const hasNandemo   = directAll.some(e => e.category === 'なんでも');
    const has4Wheel    = directAll.some(e => e.category === '4輪');
    const hasMoskin    = directAll.some(e => e.category === 'MOSKIN');
    const hasPassKart  = activePass.length > 0;
    const rkEntries    = directAll.filter(e => e.category === 'レンタルカート');
    const rk1 = rkEntries.reduce((s, e) => s + e.rk1, 0);
    const rk2 = rkEntries.reduce((s, e) => s + e.rk2, 0);
    const hasRK = rk1 > 0 || rk2 > 0 || rkEntries.length > 0;

    // 枠種別の決定（既存優先順位を完全踏襲）
    let sessionType = '受付なし';
    if (st.forceKart) {
      sessionType = hasPassKart ? '持込カート' : 'カート';
    } else if (hasKashikiri) {
      sessionType = '貸切';
    } else if (hasNandemo) {
      sessionType = 'なんでも';
    } else if (has4Wheel) {
      sessionType = '4輪';
    } else if (hasMoskin) {
      sessionType = 'MOSKIN';
    } else if (hasPassKart) {
      sessionType = '持込カート';
    } else if (hasRK) {
      sessionType = 'レンタルカート';
    }

    const isKartSlot = (sessionType === 'カート' || sessionType === '持込カート' || sessionType === 'レンタルカート');

    const directNonRk = directAll.filter(e => e.category !== 'レンタルカート');
    const directCount = directNonRk.reduce((s, e) => s + Math.max(1, e.count) + Math.max(0, e.extraCount), 0);
    // 持込カートは1台に複数人乗る場合があるため、1エントリー=1台固定でカウント
    const passCount = isKartSlot ? activePass.length : 0;
    const totalCount = directCount + passCount;

    const directTransponder = directNonRk.reduce((s, e) => s + (e.transponderCount > 0 ? e.transponderCount : (e.transponderNo ? 1 : 0)), 0);
    const passTransponder = isKartSlot
      ? activePass.reduce((s, e) => s + ((e.transponderNo || e.transponderCount > 0) ? 1 : 0), 0)
      : 0;
    const totalTransponder = directTransponder + passTransponder;

    const moskinCount = directAll
      .filter(e => e.category === 'MOSKIN')
      .reduce((s, e) => s + Math.max(1, e.count), 0);

    const newEntry = directAll.reduce((s, e) => s + Math.max(0, e.newCount), 0);

    // この枠に紐づくエントリー詳細（直接登録＋当日通し持込カートで対象枠のもの）
    const slotEntries = directAll.concat(activePass).map(e => ({
      id: e.id,
      slotNo: e.slotNo,
      category: e.category,
      vehicles: e.category === '持込カート' ? 1 : (e.category === 'レンタルカート' ? 0 : Math.max(1, e.count)),
      count: e.category === 'レンタルカート' ? (e.rk1 + e.rk2) : (Math.max(1, e.count) + Math.max(0, e.extraCount)),
      baseCount: e.count,
      extraCount: e.extraCount,
      transponderCount: e.transponderCount,
      transponderNo: e.transponderNo,
      newCount: e.newCount,
      bibNo: e.bibNo,
      carInfo: e.carInfo,
      rk1: e.rk1,
      rk2: e.rk2,
      passPlan: e.passPlan,
      endSlotNo: e.endSlotNo,
      createdAt: e.createdAt,
      isPassInherited: (e.category === '持込カート' && e.slotNo !== def.no)
    }));

    return {
      no: def.no,
      period: def.period,
      num: def.num,
      group: def.group,
      name: def.num,
      label: def.label,
      start: def.start,
      end: def.end,
      switchMin: def.switchMin,
      session: sessionType,
      type: sessionType,
      count: totalCount,
      transponder: totalTransponder,
      moskin: moskinCount,
      newEntry: newEntry,
      rk1: rk1,
      rk2: rk2,
      checked: st.checked,
      checkedAt: st.checkedAt,
      forceKart: st.forceKart,
      entries: slotEntries
    };
  });

  // 当日統計（月別実績アーカイブ・管理画面表示用）
  const stats = computeDailyStats_(entries);

  return {
    rev: String(Date.now()),
    updatedAt: formatNow_(ss, 'yyyy/MM/dd HH:mm:ss'),
    slots: slots,
    entries: entries,
    passKarts: passKarts,
    stats: stats
  };
}

/**
 * 「総合」シートのセンターチェック（J列）1セルだけ超高速更新
 */
function syncSummaryCheckCellOnly_(ss, slotNo, isChecked) {
  const sh = ss.getSheetByName(SH_SUMMARY);
  if (!sh) return;
  const row = slotNo <= 7 ? (slotNo + 2) : (slotNo + 4);
  sh.getRange(row, 10).setValue(isChecked ? '👍' : '未確認');
}

function computeDailyStats_(entries) {
  const s = {
    totalEntries: entries.length,
    fourWheel: 0,
    moskin: 0,
    nandemo: 0,
    kashikiri: 0,
    passKart: 0,
    rk1: 0,
    rk2: 0,
    newEntry: 0,
    transponder: 0
  };
  entries.forEach(e => {
    const qty = Math.max(1, e.count) + Math.max(0, e.extraCount);
    if (e.category === '4輪') s.fourWheel += qty;
    else if (e.category === 'MOSKIN') s.moskin += qty;
    else if (e.category === 'なんでも') s.nandemo += qty;
    else if (e.category === '貸切') s.kashikiri += qty;
    else if (e.category === '持込カート') s.passKart += qty;
    else if (e.category === 'レンタルカート') {
      s.rk1 += Math.max(0, e.rk1);
      s.rk2 += Math.max(0, e.rk2);
    }
    s.newEntry += Math.max(0, e.newCount);
    s.transponder += e.transponderCount > 0 ? e.transponderCount : (e.transponderNo ? 1 : 0);
  });
  return s;
}

/**
 * 「総合」シートへ値として高速書き出し（巨大数式を完全廃止）
 */
function syncSummarySheet_(ss, state) {
  const sh = ss.getSheetByName(SH_SUMMARY);
  if (!sh) return;

  const tz = getTz_(ss);
  const now = new Date();
  const weekdays = ['日', '月', '火', '水', '木', '金', '土'];
  const dateStr = Utilities.formatDate(now, tz, 'yyyy/MM/dd') + ' (' + weekdays[now.getDay()] + ')';

  const header = ['日付', '時間枠', '枠種別', '台数', '計測あり', 'MOSKIN', '新規', '前半(RK)', '後半(RK)', 'センターチェック', 'カート枠化'];
  const toRow = (s) => {
    const isEmpty = s.session === '受付なし';
    const summaryType = (s.session === '持込カート' || s.session === 'レンタルカート') ? 'カート' : s.session;
    return [
      s.num,
      s.label,
      summaryType,
      isEmpty || !s.count ? '' : s.count,
      isEmpty || !s.transponder ? '' : s.transponder,
      isEmpty || !s.moskin ? '' : s.moskin,
      isEmpty || !s.newEntry ? '' : s.newEntry,
      isEmpty || !s.rk1 ? '' : s.rk1,
      isEmpty || !s.rk2 ? '' : s.rk2,
      s.checked ? '👍' : '未確認',
      Boolean(s.forceKart)
    ];
  };

  const amRows = state.slots.slice(0, 7).map(toRow);
  const pmRows = state.slots.slice(7, 16).map(toRow);

  const block = [
    header,
    [dateStr, '午前', '', '', '', '', '', '', '', '', ''],
    ...amRows,
    header,
    [dateStr, '午後', '', '', '', '', '', '', '', '', ''],
    ...pmRows
  ];
  sh.getRange(1, 1, block.length, 11).setValues(block);

  // 持ち込みカート表（A22:G38）
  const kartRows = [
    ['持ち込みカート', '', '', '', '', '', ''],
    ['走行枠', 'ゼッケン', '受付人数', '追加人数', '合計人数', '計測器番号', '走行終了枠']
  ];
  for (let i = 0; i < 15; i++) {
    const pk = state.passKarts[i];
    if (pk) {
      kartRows.push([
        pk.planDisplay,
        pk.bibNo || 'なし',
        pk.count,
        pk.extraCount || '',
        pk.totalCount,
        pk.transponderNo || '',
        pk.endGroup || ''
      ]);
    } else {
      kartRows.push(['受付なし', '', '', '', '', '', '']);
    }
  }
  sh.getRange(22, 1, kartRows.length, 7).setValues(kartRows);
}

/**
 * 走行会プリセット一覧の取得
 */
function readPresets_(ss) {
  const sh = ss.getSheetByName(SH_PRESETS);
  if (!sh || sh.getLastRow() < 2) return [];

  const rows = sh.getRange(2, 1, sh.getLastRow() - 1, PRESET_HEADERS.length).getDisplayValues();
  const map = {};
  const order = [];
  rows.forEach(r => {
    const name = String(r[0] || '').trim();
    if (!name) return;
    if (!map[name]) {
      map[name] = { name: name, eventName: String(r[1] || name).trim(), slots: [] };
      order.push(name);
    }
    const group = String(r[2] || '').trim();
    const session = String(r[3] || '').trim();
    const start = String(r[4] || '').replace(/：/g, ':').trim();
    const end = String(r[5] || '').replace(/：/g, ':').trim();
    if (start && end) {
      map[name].slots.push({ group: group || 'A', session: session || '1本目', start: start, end: end });
    }
  });
  return order.map(k => map[k]);
}

/**
 * 選択されたプリセットを「走行会」シートへ反映
 */
function applyPresetToEventSheet_(ss, presetName) {
  const presets = readPresets_(ss);
  const found = presets.find(p => p.name === presetName);
  if (!found) throw new Error('指定されたプリセットが見つかりません: ' + presetName);

  let sh = ss.getSheetByName(SH_EVENT);
  if (!sh) sh = ss.insertSheet(SH_EVENT);

  sh.clearContents();
  const out = [
    ['イベント名', found.eventName, '', ''],
    ['グループ名', '本数', '開始時刻', '終了時刻']
  ];
  found.slots.forEach(s => {
    out.push([s.group, s.session, s.start, s.end]);
  });
  sh.getRange(1, 1, out.length, 4).setValues(out);
  return found;
}
