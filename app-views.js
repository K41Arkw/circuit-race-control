/**
 * サーキット受付・管制 統合システム v2.1 - 3ビュー統合（センター管制＋受付＋カート小屋）
 * 落ち着いたダークチャコール基調・高コントラストUI
 */

(function () {
  const V2_KEYS = {
    view: 'kota_rc_active_view_v21',
    pin: 'kota_rc_staff_pin_v2',
    demoMode: 'kota_rc_demo_mode_v2',
    timerExpanded: 'kota_rc_timer_expanded_v21'
  };

  const DEFAULT_SLOT_DEFS = [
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

  // 王道ダークテーマ（GitHub Dark / macOS Dark 準拠）の種別アクセント
  const CAT_STYLES = {
    '4輪':           { border: 'border-l-[#58a6ff]', badge: 'bg-[#2f81f7]/15 text-[#58a6ff] border border-[#2f81f7]/30' },
    'MOSKIN':        { border: 'border-l-[#8b949e]', badge: 'bg-[#30363d]/70 text-[#c9d1d9] border border-[#484f58]' },
    'なんでも':      { border: 'border-l-[#3fb950]', badge: 'bg-[#238636]/15 text-[#3fb950] border border-[#2ea043]/35' },
    '持込カート':    { border: 'border-l-[#d29922]', badge: 'bg-[#d29922]/15 text-[#e3b341] border border-[#d29922]/35' },
    'カート':        { border: 'border-l-[#d29922]', badge: 'bg-[#d29922]/15 text-[#e3b341] border border-[#d29922]/35' },
    'レンタルカート': { border: 'border-l-[#e3b341]', badge: 'bg-[#d29922]/15 text-[#e3b341] border border-[#d29922]/35' },
    '貸切':          { border: 'border-l-[#f85149]', badge: 'bg-[#da3633]/15 text-[#f85149] border border-[#da3633]/35' },
    '受付なし':      { border: 'border-l-[#30363d]', badge: 'bg-[#232830] text-[#8b949e] border border-[#30363d]' }
  };

  let activeView = 'center'; // 'center' | 'reception' | 'kart'
  let timerExpanded = false;
  let staffPin = '';
  let pendingPinResolve = null;
  let isDemoMode = false;
  let manualMonitorTime = '';
  let v2State = buildEmptyState();
  let eventPresets = [];
  let entryModalMode = 'add';
  let editingEntryId = null;
  let isBusy = false;
  let inFlightMutations = 0;
  let mutationEpoch = 0;
  let mutationQueue = Promise.resolve();
  let lastRev = '';
  let lastDataSig = '';
  let lastCountdownSec = -1;
  let lastMonitorStartNo = -1;

  function esc(s) {
    return typeof escapeHtml === 'function'
      ? escapeHtml(s)
      : String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function buildEmptyState() {
    return {
      updatedAt: '',
      slots: DEFAULT_SLOT_DEFS.map(d => ({
        ...d,
        session: '受付なし',
        type: '受付なし',
        count: 0,
        transponder: 0,
        moskin: 0,
        newEntry: 0,
        rk1: 0,
        rk2: 0,
        checked: false,
        checkedAt: '',
        forceKart: false,
        entries: []
      })),
      entries: [],
      passKarts: [],
      stats: { totalEntries: 0, fourWheel: 0, moskin: 0, nandemo: 0, kashikiri: 0, passKart: 0, rk1: 0, rk2: 0, newEntry: 0, transponder: 0 }
    };
  }

  // ===== デモモード用インメモリ計算 =====
  let demoEntries = [];
  let demoStatuses = {};

  function initDemoData() {
    demoStatuses = {};
    DEFAULT_SLOT_DEFS.forEach(d => { demoStatuses[d.no] = { checked: false, forceKart: false, checkedAt: '' }; });
    demoStatuses[6].checked = true;
    demoStatuses[6].checkedAt = '10:55';
    demoEntries = [
      { id: 'DEMO_1', slotNo: 6, category: '4輪', count: 5, extraCount: 0, transponderCount: 2, transponderNo: '101, 102', newCount: 1, bibNo: '', carInfo: 'GR86白, ルーテシアRS黄, ロードスター赤', rk1: 0, rk2: 0, passPlan: '', endSlotNo: 0, createdAt: '10:49' },
      { id: 'DEMO_2', slotNo: 7, category: '4輪', count: 1, extraCount: 0, transponderCount: 0, transponderNo: '', newCount: 1, bibNo: '', carInfo: 'メガーヌRS黄', rk1: 0, rk2: 0, passPlan: '', endSlotNo: 0, createdAt: '11:25' },
      { id: 'DEMO_3', slotNo: 8, category: '持込カート', count: 2, extraCount: 0, transponderCount: 1, transponderNo: '103', newCount: 0, bibNo: '7', carInfo: 'KT100', rk1: 0, rk2: 0, passPlan: '午後', endSlotNo: 0, createdAt: '12:40' },
      { id: 'DEMO_4', slotNo: 9, category: 'レンタルカート', count: 5, extraCount: 0, transponderCount: 0, transponderNo: '', newCount: 0, bibNo: '', carInfo: '', rk1: 3, rk2: 2, passPlan: '', endSlotNo: 0, createdAt: '12:50' }
    ];
    eventPresets = [
      { name: '標準4グループ走行会', eventName: '春のサーキット走行会', slots: [
        { group: 'A', session: '1本目', start: '09:00', end: '09:15' },
        { group: 'B', session: '1本目', start: '09:15', end: '09:30' },
        { group: 'C', session: '1本目', start: '09:30', end: '09:45' },
        { group: 'D', session: '1本目', start: '09:45', end: '10:00' }
      ]}
    ];
    recomputeDemoState();
  }

  function isPassActiveLocal(e, slotNo) {
    const start = e.slotNo || (e.passPlan === '午後' ? 8 : 1);
    const end = e.endSlotNo || (e.passPlan === '午前' ? 7 : (e.passPlan ? 16 : start));
    if (slotNo < start || slotNo > end) return false;
    if (!e.passPlan) return slotNo === start;
    return ((slotNo - start) % 2) === 0;
  }

  function computeStateLocally(entriesList, statusesMap, updatedLabel) {
    const passEntries = entriesList.filter(e => e.category === '持込カート');
    const passKarts = passEntries.map(e => {
      const startDef = DEFAULT_SLOT_DEFS.find(d => d.no === e.slotNo) || DEFAULT_SLOT_DEFS[0];
      const effEnd = e.endSlotNo || (e.passPlan === '午前' ? 7 : (e.passPlan ? 16 : e.slotNo));
      const endDef = DEFAULT_SLOT_DEFS.find(d => d.no === effEnd);
      return {
        id: e.id, slotNo: e.slotNo, startLabel: startDef.label, startGroup: startDef.group,
        passPlan: e.passPlan || '単発',
        planDisplay: e.passPlan ? `${e.passPlan} (${startDef.label})` : startDef.label,
        endSlotNo: e.endSlotNo || 0, effectiveEndSlotNo: effEnd,
        endGroup: e.endSlotNo && endDef ? endDef.group : '',
        count: Math.max(1, e.count), extraCount: Math.max(0, e.extraCount || 0),
        totalCount: Math.max(1, e.count) + Math.max(0, e.extraCount || 0),
        bibNo: e.bibNo || '', transponderCount: e.transponderCount || 0, transponderNo: e.transponderNo || '',
        carInfo: e.carInfo || '', createdAt: e.createdAt
      };
    });

    const slots = DEFAULT_SLOT_DEFS.map(def => {
      const st = statusesMap[def.no] || { checked: false, forceKart: false, checkedAt: '' };
      const directAll = entriesList.filter(e => e.slotNo === def.no && e.category !== '持込カート');
      const activePass = passEntries.filter(e => isPassActiveLocal(e, def.no));
      const rkEntries = directAll.filter(e => e.category === 'レンタルカート');
      const rk1 = rkEntries.reduce((s, e) => s + (e.rk1 || 0), 0);
      const rk2 = rkEntries.reduce((s, e) => s + (e.rk2 || 0), 0);

      let session = '受付なし';
      if (st.forceKart) session = activePass.length ? '持込カート' : 'カート';
      else if (directAll.some(e => e.category === '貸切')) session = '貸切';
      else if (directAll.some(e => e.category === 'なんでも')) session = 'なんでも';
      else if (directAll.some(e => e.category === '4輪')) session = '4輪';
      else if (directAll.some(e => e.category === 'MOSKIN')) session = 'MOSKIN';
      else if (activePass.length) session = '持込カート';
      else if (rk1 > 0 || rk2 > 0 || rkEntries.length) session = 'レンタルカート';

      const isKart = ['カート', '持込カート', 'レンタルカート'].includes(session);
      const directNonRk = directAll.filter(e => e.category !== 'レンタルカート');
      const count = directNonRk.reduce((s, e) => s + Math.max(1, e.count) + (e.extraCount || 0), 0)
        + (isKart ? activePass.length : 0);
      const transponder = directNonRk.reduce((s, e) => s + (e.transponderCount > 0 ? e.transponderCount : (e.transponderNo ? 1 : 0)), 0)
        + (isKart ? activePass.reduce((s, e) => s + ((e.transponderNo || e.transponderCount > 0) ? 1 : 0), 0) : 0);
      const newEntry = directAll.reduce((s, e) => s + (e.newCount || 0), 0);
      const moskin = directAll.filter(e => e.category === 'MOSKIN').reduce((s, e) => s + Math.max(1, e.count), 0);

      const slotEntries = directAll.concat(activePass).map(e => ({
        ...e,
        vehicles: e.category === '持込カート' ? 1 : (e.category === 'レンタルカート' ? 0 : Math.max(1, e.count)),
        baseCount: e.count,
        count: e.category === 'レンタルカート' ? ((e.rk1 || 0) + (e.rk2 || 0)) : (Math.max(1, e.count) + (e.extraCount || 0)),
        isPassInherited: e.category === '持込カート' && e.slotNo !== def.no
      }));

      return { ...def, session, type: session, count, transponder, moskin, newEntry, rk1, rk2, checked: st.checked, checkedAt: st.checkedAt, forceKart: st.forceKart, entries: slotEntries };
    });

    const stats = { totalEntries: entriesList.length, fourWheel: 0, moskin: 0, nandemo: 0, kashikiri: 0, passKart: 0, rk1: 0, rk2: 0, newEntry: 0, transponder: 0 };
    entriesList.forEach(e => {
      const q = Math.max(1, e.count) + (e.extraCount || 0);
      if (e.category === '4輪') stats.fourWheel += q;
      else if (e.category === 'MOSKIN') stats.moskin += q;
      else if (e.category === 'なんでも') stats.nandemo += q;
      else if (e.category === '貸切') stats.kashikiri += q;
      else if (e.category === '持込カート') stats.passKart += q;
      else if (e.category === 'レンタルカート') { stats.rk1 += e.rk1 || 0; stats.rk2 += e.rk2 || 0; }
      stats.newEntry += e.newCount || 0;
      stats.transponder += e.transponderCount > 0 ? e.transponderCount : (e.transponderNo ? 1 : 0);
    });

    return { updatedAt: updatedLabel, slots, entries: entriesList, passKarts, stats };
  }

  function recomputeDemoState() {
    v2State = computeStateLocally(demoEntries, demoStatuses, new Date().toLocaleTimeString('ja-JP') + ' (デモ)');
    if (typeof applyIncomingGasSlots === 'function' && (typeof operationMode === 'undefined' || operationMode === 'normal')) {
      applyIncomingGasSlots(v2State.slots, null, '');
    }
    renderActiveView();
  }

  function buildStatusesMapFromCurrentState() {
    const map = {};
    (v2State.slots || DEFAULT_SLOT_DEFS).forEach(s => {
      map[s.no] = { checked: Boolean(s.checked), forceKart: Boolean(s.forceKart), checkedAt: s.checkedAt || '' };
    });
    return map;
  }

  /**
   * 楽観的UI更新（体感0秒）＋ 直列FIFOキューによるバックグラウンドGAS保存
   * 連続タップしても送信順が入れ替わらず、前後枠の確認済みが巻き戻らない設計
   */
  async function optimisticGasMutation(action, data, mutateLocalFn, instantToastMsg) {
    if (isDemoMode) {
      const res = handleDemoAction(action, data);
      if (res && res.ok && instantToastMsg) showToast(instantToastMsg);
      return res;
    }

    const url = getGasUrl();
    if (!url) {
      showToast('GAS URLが未設定です。「枠/連携」で設定するかデモモードをご利用ください。', 'warn');
      return null;
    }
    if (!staffPin) {
      const entered = await requestPinFromUser('');
      if (!entered) return null;
    }

    const entriesCopy = JSON.parse(JSON.stringify(v2State.entries || []));
    const statusesCopy = buildStatusesMapFromCurrentState();

    // 1. まずローカル画面を即座に更新（0ms体感）
    try {
      mutateLocalFn(entriesCopy, statusesCopy);
      v2State = computeStateLocally(entriesCopy, statusesCopy, new Date().toLocaleTimeString('ja-JP') + ' (送信中...)');
      lastDataSig = '';
      if (typeof applyIncomingGasSlots === 'function' && (typeof operationMode === 'undefined' || operationMode === 'normal')) {
        applyIncomingGasSlots(v2State.slots, null, '');
      }
      renderActiveView();
      if (instantToastMsg) showToast(instantToastMsg);
    } catch (e) {}

    // 2. 裏側でGASへ1件ずつ順番に保存（並列競合・順不同レスポンスを完全防止）
    inFlightMutations++;
    mutationEpoch++;

    const runOne = async () => {
      try {
        let res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({ action, pin: staffPin, ...data }),
          redirect: 'follow'
        });
        let json = JSON.parse((await res.text()).trim());
        if (!json.ok && json.code === 'INVALID_PIN') {
          staffPin = '';
          localStorage.removeItem(V2_KEYS.pin);
          const retryPin = await requestPinFromUser('パスコードが違います。再入力してください。');
          if (retryPin) {
            res = await fetch(url, {
              method: 'POST',
              headers: { 'Content-Type': 'text/plain;charset=utf-8' },
              body: JSON.stringify({ action, pin: staffPin, ...data }),
              redirect: 'follow'
            });
            json = JSON.parse((await res.text()).trim());
          } else {
            if (typeof syncFromGasNow === 'function') setTimeout(() => syncFromGasNow(false, true), 50);
            return null;
          }
        }
        if (!json.ok) {
          showToast(json.error || '保存に失敗しました（サーバー最新状態へ同期します）', 'error');
          if (typeof syncFromGasNow === 'function') setTimeout(() => syncFromGasNow(false, true), 50);
          return null;
        }
        if (json.state) {
          if (json.state.rev && Number(json.state.rev) >= Number(lastRev || 0)) {
            lastRev = String(json.state.rev);
          }
          // キューの最後（待機中の後続操作なし）だけサーバー正本で画面を確定
          if (inFlightMutations <= 1) {
            ingestV2Data(json.state, false);
            if (typeof applyIncomingGasSlots === 'function' && (typeof operationMode === 'undefined' || operationMode === 'normal')) {
              applyIncomingGasSlots(json.state.slots, document.getElementById('sync-status-msg'), '');
            }
          }
        }
        return json;
      } catch (err) {
        console.error(err);
        showToast('通信エラーが発生しました（最新状態へ再同期します）', 'error');
        if (typeof syncFromGasNow === 'function') setTimeout(() => syncFromGasNow(false, true), 100);
        return null;
      } finally {
        inFlightMutations = Math.max(0, inFlightMutations - 1);
        mutationEpoch++;
      }
    };

    const taskPromise = mutationQueue.then(runOne, runOne);
    mutationQueue = taskPromise.catch(() => {});
    return taskPromise;
  }

  // ===== トースト通知 =====
  function showToast(msg, type = 'ok') {
    const el = document.getElementById('v2-toast');
    if (!el) return;
    el.textContent = msg;
    el.className = 'fixed bottom-5 right-5 z-[90] px-4 py-2.5 rounded-lg font-bold text-xs md:text-sm shadow-2xl border transition-all ' + (
      type === 'error' ? 'bg-[#1b1f24] border-[#da3633]/70 text-[#f85149]' :
      type === 'warn'  ? 'bg-[#1b1f24] border-[#d29922]/70 text-[#e3b341]' :
                         'bg-[#1b1f24] border-[#2ea043]/60 text-[#3fb950]'
    );
    el.classList.remove('hidden');
    clearTimeout(el._tm);
    el._tm = setTimeout(() => el.classList.add('hidden'), 3200);
  }

  // ===== ビュー切替（3ビュー: center / reception / kart） =====
  function onOperationModeChanged(mode) {
    const isEv = mode === 'event';
    const switcher = document.getElementById('view-switcher-group');
    if (switcher) switcher.classList.toggle('hidden', isEv);
    if (isEv && activeView !== 'center') {
      switchAppView('center');
    } else {
      renderActiveView();
    }
  }

  function switchAppView(view) {
    const isEv = typeof operationMode !== 'undefined' && operationMode === 'event';
    if (view === 'timer' || isEv) view = 'center'; // 旧URL互換 ＆ 走行会時はセンター固定
    if (!['center', 'reception', 'kart'].includes(view)) view = 'center';
    activeView = view;
    localStorage.setItem(V2_KEYS.view, view);

    const isCenter = view === 'center';
    const timerMain = document.getElementById('timer-main');
    const timerFooter = document.getElementById('timer-footer');
    if (timerMain) timerMain.classList.toggle('hidden', !isCenter);
    if (timerFooter) timerFooter.classList.toggle('hidden', !isCenter);

    // センター専用ヘッダー要素（モード・フェーズ・タイマー拡大ボタン等）
    const centerOnly = document.getElementById('center-header-controls');
    if (centerOnly) centerOnly.classList.toggle('hidden', !isCenter);

    ['reception', 'kart'].forEach(v => {
      const panel = document.getElementById(`view-${v}`);
      if (panel) panel.classList.toggle('hidden', view !== v);
    });

    ['center', 'reception', 'kart'].forEach(v => {
      const btn = document.getElementById(`view-btn-${v}`);
      if (!btn) return;
      btn.className = view === v
        ? 'px-3 py-1 rounded-md text-xs font-bold bg-[#2f81f7] text-white transition'
        : 'px-3 py-1 rounded-md text-xs font-bold text-[#8b949e] hover:text-[#e6edf3] hover:bg-[#232830] transition';
    });

    if (!isCenter) {
      const body = document.getElementById('app-body');
      const cls = 'bg-[#121417] text-[#e6edf3] w-screen flex flex-col justify-between';
      if (body && body.className !== cls) body.className = cls;
    } else {
      applyTimerExpandUI();
      if (typeof tick === 'function') tick(true);
    }
    renderActiveView();
  }

  function toggleTimerExpand(force) {
    timerExpanded = typeof force === 'boolean' ? force : !timerExpanded;
    localStorage.setItem(V2_KEYS.timerExpanded, String(timerExpanded));
    applyTimerExpandUI();
  }

  function applyTimerExpandUI() {
    const side = document.getElementById('center-side-panel');
    const timerCol = document.getElementById('center-timer-col');
    const btn = document.getElementById('timer-expand-btn');
    const mainTimer = document.getElementById('main-timer');
    if (side) side.classList.toggle('hidden', timerExpanded);
    if (timerCol) {
      timerCol.classList.toggle('md:col-span-7', !timerExpanded);
      timerCol.classList.toggle('md:col-span-12', timerExpanded);
    }
    if (mainTimer) {
      mainTimer.classList.toggle('timer-size-split', !timerExpanded);
    }
    if (btn) {
      btn.textContent = timerExpanded ? '◫ 詳細パネル表示' : '⤢ タイマー拡大';
      btn.className = timerExpanded
        ? 'px-2.5 py-1 rounded-md text-xs font-bold border border-[#2f81f7] bg-[#2f81f7] text-white transition'
        : 'px-2.5 py-1 rounded-md text-xs font-bold border border-[#30363d] bg-[#1b1f24] hover:bg-[#262c34] text-[#c9d1d9] transition';
    }
  }

  function isCenterView() {
    return activeView === 'center';
  }

  function renderActiveView() {
    if (activeView === 'center') renderCenterSidePanel();
    else if (activeView === 'reception') renderReceptionView();
    else if (activeView === 'kart') renderKartView();
  }

  // ===== GAS POST 通信（パスコード認証付き） =====
  function getGasUrl() {
    const inp = document.getElementById('gas-url-input');
    return inp ? inp.value.trim() : (localStorage.getItem('kota_race_control_gas_url') || '');
  }

  function requestPinFromUser(errorMsg) {
    return new Promise(resolve => {
      pendingPinResolve = resolve;
      const modal = document.getElementById('pin-modal');
      const input = document.getElementById('pin-input');
      const errEl = document.getElementById('pin-error-msg');
      if (errEl) {
        errEl.textContent = errorMsg || '';
        errEl.classList.toggle('hidden', !errorMsg);
      }
      if (input) input.value = '';
      if (modal) { modal.classList.remove('hidden'); modal.classList.add('flex'); }
      setTimeout(() => { if (input) input.focus(); }, 60);
    });
  }

  function closePinModal(cancelled) {
    const modal = document.getElementById('pin-modal');
    if (modal) { modal.classList.add('hidden'); modal.classList.remove('flex'); }
    if (cancelled && pendingPinResolve) {
      const r = pendingPinResolve;
      pendingPinResolve = null;
      r(null);
    }
  }

  function submitPinModal() {
    const input = document.getElementById('pin-input');
    const val = (input ? input.value : '').trim();
    if (!val) return;
    staffPin = val;
    localStorage.setItem(V2_KEYS.pin, val);
    const r = pendingPinResolve;
    pendingPinResolve = null;
    closePinModal(false);
    if (r) r(val);
  }

  async function postGasAction(action, data = {}) {
    if (isDemoMode) return handleDemoAction(action, data);

    const url = getGasUrl();
    if (!url) {
      showToast('GAS URLが未設定です。「枠設定/連携」で設定するかデモモードをご利用ください。', 'warn');
      return null;
    }

    if (!staffPin) {
      const entered = await requestPinFromUser('');
      if (!entered) return null;
    }

    isBusy = true;
    mutationEpoch++;
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action, pin: staffPin, ...data }),
        redirect: 'follow'
      });
      const json = JSON.parse((await res.text()).trim());
      if (!json.ok) {
        if (json.code === 'INVALID_PIN') {
          staffPin = '';
          localStorage.removeItem(V2_KEYS.pin);
          const retryPin = await requestPinFromUser('パスコードが違います。再入力してください。');
          if (retryPin) return await postGasAction(action, data);
          return null;
        }
        showToast(json.error || '操作に失敗しました', 'error');
        return null;
      }

      if (json.state) {
        if (json.state.rev) lastRev = String(json.state.rev);
        ingestV2Data(json.state, false);
        if (typeof applyIncomingGasSlots === 'function' && (typeof operationMode === 'undefined' || operationMode === 'normal')) {
          applyIncomingGasSlots(json.state.slots, document.getElementById('sync-status-msg'), '');
        }
      }
      return json;
    } catch (err) {
      console.error(err);
      showToast('通信エラーが発生しました（GAS再デプロイ・通信状態を確認してください）', 'error');
      return null;
    } finally {
      isBusy = false;
      mutationEpoch++;
    }
  }

  function handleDemoAction(action, data) {
    if (action === 'addEntry') {
      const p = data.payload || {};
      const id = 'DEMO_' + Date.now();
      demoEntries.push({
        id,
        slotNo: Number(p.slotNo),
        category: p.category,
        count: p.category === 'レンタルカート' ? ((Number(p.rk1) || 0) + (Number(p.rk2) || 0)) : Math.max(1, Number(p.count) || 1),
        extraCount: 0,
        transponderCount: Number(p.transponderCount) || (p.transponderNo ? 1 : 0),
        transponderNo: p.transponderNo || '',
        newCount: Number(p.newCount) || 0,
        bibNo: p.bibNo || '',
        carInfo: p.carInfo || '',
        rk1: Number(p.rk1) || 0,
        rk2: Number(p.rk2) || 0,
        passPlan: p.passPlan || '',
        endSlotNo: Number(p.endSlotNo) || 0,
        createdAt: new Date().toTimeString().slice(0, 5)
      });
      if (demoStatuses[p.slotNo]) demoStatuses[p.slotNo].checked = false;
      recomputeDemoState();
      return { ok: true, id, state: v2State };
    }
    if (action === 'updateEntry' || action === 'updatePassKart') {
      const p = data.payload || {};
      const target = demoEntries.find(e => e.id === p.id);
      if (target) {
        Object.keys(p).forEach(k => { if (p[k] !== undefined && k !== 'id') target[k] = p[k]; });
        if (target.category === 'レンタルカート') target.count = (Number(target.rk1) || 0) + (Number(target.rk2) || 0);
      }
      recomputeDemoState();
      return { ok: true, state: v2State };
    }
    if (action === 'cancelEntry') {
      demoEntries = demoEntries.filter(e => e.id !== data.id);
      recomputeDemoState();
      return { ok: true, state: v2State };
    }
    if (action === 'toggleCenterCheck') {
      const st = demoStatuses[data.slotNo];
      if (st) { st.checked = Boolean(data.value); st.checkedAt = st.checked ? new Date().toTimeString().slice(0, 5) : ''; }
      recomputeDemoState();
      return { ok: true, state: v2State };
    }
    if (action === 'toggleForceKart') {
      const st = demoStatuses[data.slotNo];
      if (st) st.forceKart = Boolean(data.value);
      recomputeDemoState();
      return { ok: true, state: v2State };
    }
    if (action === 'applyEventPreset') {
      const pr = eventPresets.find(x => x.name === data.presetName);
      if (pr && typeof setEventName === 'function') {
        setEventName(pr.eventName);
        if (typeof applyIncomingGasSlots === 'function') applyIncomingGasSlots(pr.slots, null, pr.eventName);
      }
      return { ok: true, applied: pr };
    }
    if (action === 'parseEventImage') {
      return {
        ok: true,
        model: 'demo-mock',
        eventName: 'サンプル走行会（デモ解析）',
        slots: [
          { group: '受付・ドラミ', session: '', start: '08:00', end: '08:45', isRunning: false, note: '非走行' },
          { group: '初級', session: '1本目', start: '09:00', end: '09:15', isRunning: true, note: '' },
          { group: '中級', session: '1本目', start: '09:15', end: '09:30', isRunning: true, note: '' },
          { group: '上級', session: '1本目', start: '09:30', end: '09:45', isRunning: true, note: '' },
          { group: '昼休み', session: '', start: '12:00', end: '13:00', isRunning: false, note: '非走行' }
        ]
      };
    }
    if (action === 'saveEventSchedule') {
      const p = data.payload || {};
      if (p.saveAsPreset) {
        const pname = p.presetName || p.eventName || '走行会';
        eventPresets = eventPresets.filter(x => x.name !== pname);
        eventPresets.push({ name: pname, eventName: p.eventName || pname, slots: p.slots || [] });
      }
      return { ok: true, saved: { eventName: p.eventName, count: (p.slots || []).length }, eventData: { ok: true, mode: 'event', eventName: p.eventName, slots: p.slots || [], presets: eventPresets } };
    }
    if (action === 'resetDaily') {
      demoEntries = [];
      Object.values(demoStatuses).forEach(st => { st.checked = false; st.forceKart = false; st.checkedAt = ''; });
      recomputeDemoState();
      return { ok: true, archived: true, state: v2State };
    }
    return { ok: true };
  }

  // ===== 受信データの取り込み（v1 / v2 両対応・古いrevおよび無変化再描画を自動スキップ） =====
  function ingestV2Data(data, fromGet = true, isManual = false) {
    if (!data) return false;
    if (Array.isArray(data.presets)) eventPresets = data.presets;
    if (data.mode === 'event') {
      renderActiveView();
      return true;
    }

    if (Array.isArray(data.slots) && data.slots.length) {
      if (fromGet && !isManual && data.rev && lastRev && Number(data.rev) < Number(lastRev)) {
        return false; // 遅れて到着した古いGETレスポンスを無視
      }
      if (data.rev && (isManual || Number(data.rev) >= Number(lastRev || 0))) {
        lastRev = String(data.rev);
      }
      const hasV2No = data.slots.some(s => typeof s.no === 'number');
      let nextState;
      if (hasV2No) {
        nextState = {
          updatedAt: data.updatedAt || new Date().toLocaleTimeString('ja-JP'),
          slots: data.slots,
          entries: Array.isArray(data.entries) ? data.entries : [],
          passKarts: Array.isArray(data.passKarts) ? data.passKarts : [],
          stats: data.stats || v2State.stats
        };
      } else {
        const byStart = new Map(data.slots.map(s => [String(s.start || '').padStart(5, '0'), s]));
        nextState = {
          updatedAt: new Date().toLocaleTimeString('ja-JP') + ' (v1互換)',
          slots: DEFAULT_SLOT_DEFS.map(d => {
            const m = byStart.get(d.start);
            return {
              ...d,
              session: m ? (m.session || m.type || '受付なし') : '受付なし',
              type: m ? (m.session || m.type || '受付なし') : '受付なし',
              count: m ? Number(m.count || 0) : 0,
              transponder: m ? Number(m.transponder || 0) : 0,
              moskin: 0,
              newEntry: m ? Number(m.newEntry || 0) : 0,
              rk1: m ? Number(m.rk1 || 0) : 0,
              rk2: m ? Number(m.rk2 || 0) : 0,
              checked: false,
              checkedAt: '',
              forceKart: false,
              entries: []
            };
          }),
          entries: [],
          passKarts: [],
          stats: v2State.stats
        };
      }
      const nextSig = JSON.stringify({ s: nextState.slots, e: nextState.entries });
      v2State = nextState;
      if (fromGet && isDemoMode) {
        isDemoMode = false;
        localStorage.setItem(V2_KEYS.demoMode, 'false');
      }
      if (fromGet && !isManual && nextSig === lastDataSig) {
        return false; // 内容に変化なし（20秒キャッシュ更新のみ）ならDOM再描画をスキップ
      }
      lastDataSig = nextSig;
      renderActiveView();
      return true;
    }
    return false;
  }

  // ===== 時刻・カウントダウン共通計算 =====
  function getMonitorNow() {
    const base = typeof getCorrectedNow === 'function' ? getCorrectedNow() : new Date();
    if (manualMonitorTime && /^\d{1,2}:\d{2}$/.test(manualMonitorTime)) {
      const [h, m] = manualMonitorTime.split(':').map(Number);
      const d = new Date(base);
      d.setHours(h, m, 0, 0);
      return d;
    }
    return base;
  }

  function getCurrentStartSlotNo(now) {
    const mins = now.getHours() * 60 + now.getMinutes();
    if (mins >= 16 * 60 + 40) return 17;
    let startNo = 1;
    for (const def of DEFAULT_SLOT_DEFS) {
      if (mins >= def.switchMin) startNo = def.no;
    }
    return startNo;
  }

  function calcCountdownInfo(slot, now) {
    const [sh, sm] = slot.start.split(':').map(Number);
    const [eh, em] = slot.end.split(':').map(Number);
    const st = new Date(now); st.setHours(sh, sm, 0, 0);
    const en = new Date(now); en.setHours(eh, em, 0, 0);
    if (now < st) return { phase: 'before', label: '開始まで', ms: st - now, text: formatRemain(st - now) };
    if (now < en) return { phase: 'running', label: '終了まで', ms: en - now, text: formatRemain(en - now) };
    return { phase: 'done', label: '終了', ms: 0, text: '00:00' };
  }

  function formatRemain(ms) {
    const sec = Math.max(0, Math.ceil(ms / 1000));
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function getPassKartStatusForSlot(pk, curSlotNo) {
    if (curSlotNo > 16) return { text: '営業終了', cls: 'bg-[#232830] text-[#8b949e]' };
    if (curSlotNo < pk.slotNo) return { text: '開始前', cls: 'bg-[#232830] text-[#8b949e]' };
    if (curSlotNo > pk.effectiveEndSlotNo) return { text: '走行終了', cls: 'bg-[#232830] text-[#6e7681]' };
    const isPass = pk.passPlan && pk.passPlan !== '単発';
    const isTarget = !isPass ? (curSlotNo === pk.slotNo) : (((curSlotNo - pk.slotNo) % 2) === 0);
    return isTarget
      ? { text: '▶ 走行対象', cls: 'bg-[#238636]/20 text-[#3fb950] border border-[#2ea043]/40 font-bold' }
      : { text: '待機枠', cls: 'bg-[#232830] text-[#8b949e] border border-[#30363d]' };
  }

  // ===== ビュー1: センター統合パネル（タイマーの右側に表示） =====
  function renderCenterSidePanel() {
    const panel = document.getElementById('center-side-panel');
    if (!panel) return;

    const isEvent = typeof operationMode !== 'undefined' && operationMode === 'event';
    if (isEvent) {
      const list = (typeof slots !== 'undefined' && Array.isArray(slots)) ? slots : [];
      const rowsHtml = list.length
        ? list.map((s, idx) => `
            <div class="bg-[#15181d] border border-[#2d333b] rounded-lg px-3 py-2 flex items-center justify-between gap-2 text-xs">
              <div class="flex items-center gap-2 min-w-0">
                <span class="text-[#6e7681] font-mono w-5">${idx + 1}</span>
                <span class="font-bold text-[#e6edf3]">${esc(s.group)}</span>
                <span class="text-[#8b949e] font-bold">${esc(s.session)}</span>
              </div>
              <span class="tabular-timer text-[#c9d1d9] font-bold shrink-0">${esc(s.start)} 〜 ${esc(s.end)}</span>
            </div>`).join('')
        : `<div class="text-xs text-[#8b949e] py-6 text-center">走行会スケジュールが未登録です</div>`;
      panel.innerHTML = `
        <div class="flex flex-col h-full gap-2.5 overflow-y-auto pr-0.5">
          <div class="bg-[#1b1f24] border border-[#2d333b] rounded-xl p-3 space-y-2">
            <div class="flex items-center justify-between gap-2 border-b border-[#2d333b] pb-2">
              <span class="text-xs font-bold text-[#e6edf3]">🏁 走行会スケジュール一覧</span>
              <div class="flex items-center gap-1.5">
                <button onclick="V2.openEventImportModal()" class="px-2.5 py-1 rounded-md bg-[#2f81f7] hover:bg-[#388bfd] text-[11px] font-bold text-white">📷 スクショ読込</button>
                <button onclick="V2.openPresetModal()" class="px-2.5 py-1 rounded-md bg-[#232830] hover:bg-[#30363d] border border-[#30363d] text-[11px] font-bold text-[#e6edf3]">プリセット</button>
              </div>
            </div>
            <div class="space-y-1.5">${rowsHtml}</div>
          </div>
        </div>`;
      return;
    }

    const now = getMonitorNow();
    const startNo = getCurrentStartSlotNo(now);
    lastMonitorStartNo = startNo;
    const threeSlots = [0, 1, 2].map(offset => v2State.slots.find(s => s.no === startNo + offset) || null);
    const curSlot = threeSlots[0];

    const slotRowsHtml = threeSlots.map((s, idx) => {
      const tags = ['現在枠', '次枠', 'その次'];
      if (!s) {
        return `
          <div class="bg-[#15181d] border border-[#2d333b] rounded-lg px-3 py-2 text-xs text-[#6e7681] flex items-center justify-between">
            <span>${tags[idx]}</span><span>営業終了</span>
          </div>`;
      }
      const style = CAT_STYLES[s.session] || CAT_STYLES['受付なし'];
      const cd = calcCountdownInfo(s, now);
      return `
        <div class="bg-[#15181d] border border-[#2d333b] border-l-4 ${style.border} rounded-lg px-3 py-2 space-y-1.5 ${idx === 0 ? 'ring-1 ring-[#2f81f7]/60' : ''}">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2 min-w-0">
              <span class="text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 ${idx === 0 ? 'bg-[#2f81f7] text-white' : 'bg-[#232830] text-[#8b949e]'}">${tags[idx]}</span>
              <span class="tabular-timer text-base md:text-lg font-black text-[#f0f6fc] tracking-tight">${esc(s.label)}</span>
              <span class="text-[11px] font-bold text-[#8b949e] shrink-0">${esc(s.group)}</span>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <span class="px-2 py-0.5 rounded text-[11px] font-bold ${style.badge}">${esc(s.session)}</span>
              <span id="center-cd-${idx}" class="tabular-timer text-xs font-bold text-[#c9d1d9] w-12 text-right">${cd.text}</span>
            </div>
          </div>
          <div class="flex items-center justify-between gap-2 text-xs">
            <div class="flex flex-wrap items-center gap-2 text-[#8b949e]">
              ${(s.count > 0 || !(s.rk1 || s.rk2)) ? `<span>台数 <strong class="text-[#e6edf3]">${s.count}</strong></span>` : ''}
              ${s.transponder > 0 ? `<span>計測 <strong class="text-[#c9d1d9]">${s.transponder}</strong></span>` : ''}
              ${s.newEntry > 0 ? `<span class="text-[#f85149] font-bold">新規 ${s.newEntry}</span>` : ''}
              ${(s.rk1 || s.rk2) ? `
                <span class="inline-flex items-center gap-1.5">
                  <span class="inline-flex items-baseline gap-1 px-2 py-0.5 rounded-md ${s.rk1 > 0 ? 'bg-[#2f81f7]/20 border border-[#58a6ff]/55 text-[#79c0ff]' : 'bg-[#232830] border border-[#30363d] text-[#6e7681]'} font-bold text-xs">
                    前半 <strong class="tabular-timer text-lg md:text-2xl font-black ${s.rk1 > 0 ? 'text-[#f0f6fc]' : 'text-[#6e7681]'} leading-none">${s.rk1 || 0}</strong><span class="text-[11px]">名</span>
                  </span>
                  <span class="inline-flex items-baseline gap-1 px-2 py-0.5 rounded-md ${s.rk2 > 0 ? 'bg-[#d29922]/20 border border-[#e3b341]/55 text-[#f2cc60]' : 'bg-[#232830] border border-[#30363d] text-[#6e7681]'} font-bold text-xs">
                    後半 <strong class="tabular-timer text-lg md:text-2xl font-black ${s.rk2 > 0 ? 'text-[#f0f6fc]' : 'text-[#6e7681]'} leading-none">${s.rk2 || 0}</strong><span class="text-[11px]">名</span>
                  </span>
                </span>` : ''}
            </div>
            <button onclick="V2.toggleCenterCheck(${s.no}, ${!s.checked})" class="px-2.5 py-1 rounded-md text-[11px] font-bold border transition active:scale-95 shrink-0 ${s.checked ? 'bg-[#238636]/20 border-[#2ea043]/50 text-[#3fb950]' : 'bg-[#232830] hover:bg-[#30363d] border-[#30363d] text-[#c9d1d9]'}">
              ${s.checked ? '👍 確認済' : '未確認'}
            </button>
          </div>
        </div>`;
    }).join('');

    const curEntriesHtml = curSlot && curSlot.entries && curSlot.entries.length
      ? curSlot.entries.map(e => {
          const meas = e.transponderNo
            ? `${e.transponderCount > 0 ? e.transponderCount + '台 ' : ''}(${esc(e.transponderNo)})`
            : (e.transponderCount > 0 ? `${e.transponderCount}台` : '-');
          const isRkEntry = e.category === 'レンタルカート';
          const carLine = isRkEntry
            ? `<div class="grid grid-cols-2 gap-2 pt-1">
                <div class="flex items-baseline justify-between px-2.5 py-1.5 rounded-lg ${e.rk1 > 0 ? 'bg-[#2f81f7]/15 border border-[#58a6ff]/50' : 'bg-[#121417] border border-[#2d333b]'}">
                  <span class="text-xs font-bold ${e.rk1 > 0 ? 'text-[#79c0ff]' : 'text-[#6e7681]'}">前半 (RK)</span>
                  <span class="tabular-timer text-xl md:text-2xl font-black ${e.rk1 > 0 ? 'text-[#f0f6fc]' : 'text-[#6e7681]'} leading-none">${e.rk1 || 0}<span class="text-xs font-bold ml-0.5 text-[#8b949e]">名</span></span>
                </div>
                <div class="flex items-baseline justify-between px-2.5 py-1.5 rounded-lg ${e.rk2 > 0 ? 'bg-[#d29922]/15 border border-[#e3b341]/50' : 'bg-[#121417] border border-[#2d333b]'}">
                  <span class="text-xs font-bold ${e.rk2 > 0 ? 'text-[#f2cc60]' : 'text-[#6e7681]'}">後半 (RK)</span>
                  <span class="tabular-timer text-xl md:text-2xl font-black ${e.rk2 > 0 ? 'text-[#f0f6fc]' : 'text-[#6e7681]'} leading-none">${e.rk2 || 0}<span class="text-xs font-bold ml-0.5 text-[#8b949e]">名</span></span>
                </div>
              </div>`
            : ((e.newCount > 0 ? `<span class="px-1.5 py-0.5 rounded bg-[#da3633]/15 text-[#f85149] border border-[#da3633]/35 font-bold text-[10px] mr-1">新規${e.newCount}</span>` : '')
              + esc(e.carInfo || '-'));
          const qtyLabel = e.category === '持込カート'
            ? `1台 (${e.count}名)`
            : `${e.count}${e.category === 'レンタルカート' || e.category === '貸切' ? '名' : '台'}`;
          return `
            <div class="bg-[#15181d] border border-[#2d333b] rounded-lg px-3 py-2 space-y-1 text-xs">
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-2">
                  <span class="font-bold text-[#e6edf3]">${esc(e.category)}</span>
                  <span class="font-bold text-[#c9d1d9]">${qtyLabel}</span>
                  ${e.passPlan ? `<span class="text-[10px] px-1.5 py-0.5 rounded bg-[#232830] text-[#e3b341]">${esc(e.passPlan)}</span>` : ''}
                </div>
                <div class="flex items-center gap-2 text-[11px] text-[#8b949e]">
                  ${meas !== '-' ? `<span>計測: <strong class="text-[#c9d1d9]">${meas}</strong></span>` : ''}
                  ${e.bibNo ? `<span>ゼ: <strong class="text-[#e3b341]">${esc(e.bibNo)}</strong></span>` : ''}
                </div>
              </div>
              <div class="text-[#c9d1d9] leading-snug">${carLine}</div>
            </div>`;
        }).join('')
      : `<div class="py-4 text-center text-xs text-[#6e7681]">現在枠の登録エントリーはありません</div>`;

    const passHtml = (v2State.passKarts || []).length
      ? v2State.passKarts.map(pk => {
          const st = getPassKartStatusForSlot(pk, startNo);
          return `
            <div class="flex items-center justify-between gap-2 bg-[#15181d] border border-[#2d333b] rounded-lg px-2.5 py-1.5 text-xs">
              <div class="min-w-0 truncate">
                <span class="font-bold text-[#e6edf3]">${esc(pk.planDisplay)}</span>
                <span class="text-[#8b949e] ml-1.5">ゼ:${esc(pk.bibNo || '-')} / ${pk.totalCount}名</span>
              </div>
              <span class="px-2 py-0.5 rounded text-[10px] shrink-0 ${st.cls}">${st.text}</span>
            </div>`;
        }).join('')
      : `<div class="text-[11px] text-[#6e7681]">通し利用なし</div>`;

    panel.innerHTML = `
      <div class="flex flex-col h-full gap-2.5 overflow-y-auto pr-0.5">
        <!-- 直近3枠 -->
        <div class="bg-[#1b1f24] border border-[#2d333b] rounded-xl p-2.5 space-y-2">
          <div class="flex items-center justify-between gap-2 px-0.5">
            <span class="text-xs font-bold text-[#e6edf3]">直近3枠 ＆ センター確認</span>
            <div class="flex items-center gap-1.5">
              ${isDemoMode ? '<span class="px-1.5 py-0.5 rounded bg-[#d29922]/15 text-[#e3b341] text-[10px] font-bold">デモ</span>' : ''}
              <span class="text-[10px] text-[#8b949e]">${esc(v2State.updatedAt || '未同期')}</span>
            </div>
          </div>
          <div class="space-y-1.5">${slotRowsHtml}</div>
        </div>

        <!-- 現在枠 登録エントリー一覧 -->
        <div class="bg-[#1b1f24] border border-[#2d333b] rounded-xl p-2.5 space-y-2">
          <div class="flex items-center justify-between gap-2 px-0.5">
            <span class="text-xs font-bold text-[#e6edf3]">現在枠 車両・エントリー詳細${curSlot ? `（${esc(curSlot.label)} / ${esc(curSlot.group)}）` : ''}</span>
            ${curSlot ? `<button onclick="V2.openAddEntryModal(${curSlot.no})" class="px-2 py-0.5 rounded-md bg-[#232830] hover:bg-[#30363d] border border-[#30363d] text-[11px] font-bold text-[#e6edf3]">＋ 追加</button>` : ''}
          </div>
          <div class="space-y-1.5">${curEntriesHtml}</div>
        </div>

        <!-- 持込カート通し＋テスト時刻 -->
        <div class="bg-[#1b1f24] border border-[#2d333b] rounded-xl p-2.5 space-y-2">
          <div class="flex items-center justify-between gap-2 px-0.5">
            <span class="text-xs font-bold text-[#c9d1d9]">持込カート（通し走行）</span>
            <div class="flex items-center gap-1.5 text-[11px] text-[#8b949e]">
              <span>テスト時刻</span>
              <input type="time" value="${esc(manualMonitorTime)}" onchange="V2.setManualMonitorTime(this.value)" class="bg-[#121417] border border-[#30363d] rounded px-1.5 py-0.5 text-[11px] font-mono text-[#e6edf3]" />
              ${manualMonitorTime ? `<button onclick="V2.setManualMonitorTime('')" class="px-1.5 py-0.5 rounded bg-[#232830] text-[#e6edf3] text-[10px] font-bold">戻す</button>` : ''}
            </div>
          </div>
          <div class="space-y-1">${passHtml}</div>
        </div>
      </div>`;
  }

  // ===== ビュー2: 受付（タイムテーブル型・王道ダークテーマ） =====
  function isSandwichedByKart(slot, allSlots) {
    const idx = allSlots.findIndex(x => x.no === slot.no);
    if (idx <= 0 || idx >= allSlots.length - 1) return false;
    const prev = allSlots[idx - 1];
    const next = allSlots[idx + 1];
    if (!prev || !next || prev.period !== slot.period || next.period !== slot.period) return false;
    const isKart = (x) => ['カート', '持込カート', 'レンタルカート'].includes(x.session);
    return isKart(prev) && isKart(next);
  }

  function renderReceptionView() {
    const root = document.getElementById('view-reception');
    if (!root) return;

    const now = getMonitorNow();
    const curNo = getCurrentStartSlotNo(now);
    const st = v2State.stats || {};
    const amSlots = v2State.slots.slice(0, 7);
    const pmSlots = v2State.slots.slice(7, 16);

    const renderSlotCard = (s) => {
      const style = CAT_STYLES[s.session] || CAT_STYLES['受付なし'];
      const isCur = s.no === curNo;
      const entriesHtml = (s.entries || []).map(e => {
        const subInfo = e.category === 'レンタルカート'
          ? `RK 前:${e.rk1 || 0} / 後:${e.rk2 || 0}`
          : (e.category === '持込カート' ? `1台(${e.count}名)` : `${e.count}${e.category === '貸切' ? '名' : '台'}`) + (e.passPlan ? ` [${e.passPlan}]` : '') + (e.newCount ? ` 新規:${e.newCount}` : '') + (e.transponderNo ? ` 計:${e.transponderNo}` : (e.transponderCount ? ` 計:${e.transponderCount}台` : '')) + (e.bibNo ? ` ゼ:${e.bibNo}` : '') + (e.carInfo ? ` / ${esc(e.carInfo)}` : '');
        const quickPlus = (!e.isPassInherited && e.category !== 'レンタルカート' && e.category !== '持込カート')
          ? `<button onclick="V2.quickIncrementEntry('${e.id}', ${e.baseCount || e.count})" class="px-1.5 py-0.5 rounded bg-[#232830] hover:bg-[#30363d] border border-[#30363d] text-[10px] font-bold text-[#3fb950]">+1</button>`
          : '';
        return `
          <div class="flex items-center justify-between gap-1.5 bg-[#15181d] rounded-lg px-2.5 py-1.5 text-[11px] border border-[#2d333b]">
            <div class="min-w-0 truncate">
              <span class="font-bold text-[#e6edf3]">${esc(e.category)}</span>
              ${e.isPassInherited ? '<span class="ml-1 px-1 rounded bg-[#232830] text-[#e3b341] text-[9px] font-bold">通し</span>' : ''}
              <span class="text-[#8b949e] ml-1">${subInfo}</span>
            </div>
            <div class="flex items-center gap-1 shrink-0">
              ${quickPlus}
              <button onclick="V2.openEditEntryModal('${e.id}')" class="px-1.5 py-0.5 rounded bg-[#232830] hover:bg-[#30363d] text-[10px] font-bold text-[#c9d1d9]">編集</button>
              <button onclick="V2.confirmCancelEntry('${e.id}', '${esc(s.group)} ${esc(e.category)}')" class="px-1.5 py-0.5 rounded bg-[#232830] hover:bg-[#da3633]/25 text-[10px] font-bold text-[#f85149]">取消</button>
            </div>
          </div>`;
      }).join('');

      const canShowForceKart = s.forceKart || (isSandwichedByKart(s, v2State.slots) && (s.session === '受付なし' || s.session === 'レンタルカート'));
      const forceKartBtnHtml = canShowForceKart
        ? `<button onclick="V2.toggleForceKart(${s.no}, ${!s.forceKart})" class="px-2 py-0.5 rounded-md border text-[11px] font-bold transition ${s.forceKart ? 'bg-[#d29922]/15 border-[#d29922]/45 text-[#e3b341]' : 'bg-[#15181d] border-[#30363d] text-[#8b949e] hover:text-[#e6edf3]'}">${s.forceKart ? 'カート枠化中' : 'カート枠化'}</button>`
        : '';

      return `
        <div class="bg-[#1b1f24] border border-[#2d333b] border-l-4 ${style.border} rounded-xl p-2.5 space-y-2 transition ${isCur ? 'ring-1 ring-[#2f81f7]/70' : ''}">
          <div class="flex flex-wrap items-center justify-between gap-1.5">
            <div class="flex items-center gap-2">
              <span class="tabular-timer text-base md:text-lg font-black text-[#f0f6fc] tracking-tight">${esc(s.label)}</span>
              <span class="px-1.5 py-0.5 rounded bg-[#15181d] border border-[#2d333b] text-[11px] font-bold text-[#8b949e]">${esc(s.group)}</span>
              ${isCur ? '<span class="px-1.5 py-0.5 rounded bg-[#2f81f7] text-white text-[10px] font-bold">現在枠</span>' : ''}
            </div>
            <div class="flex items-center gap-1.5">
              <span class="px-2 py-0.5 rounded text-xs font-bold ${style.badge}">${esc(s.session)}</span>
              <button onclick="V2.openAddEntryModal(${s.no})" class="px-2.5 py-1 rounded-md bg-[#2f81f7] hover:bg-[#388bfd] active:scale-95 text-xs font-bold text-white">＋ 受付</button>
            </div>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div class="flex flex-wrap items-center gap-2 text-[#8b949e]">
              ${s.count > 0 ? `<span>台数 <strong class="text-[#e6edf3]">${s.count}</strong></span>` : ''}
              ${s.transponder > 0 ? `<span>計測 <strong class="text-[#c9d1d9]">${s.transponder}</strong></span>` : ''}
              ${s.newEntry > 0 ? `<span class="text-[#f85149] font-bold">新規 ${s.newEntry}</span>` : ''}
              ${(s.rk1 || s.rk2) ? `<span class="text-[#e3b341] font-bold">RK 前:${s.rk1} 後:${s.rk2}</span>` : ''}
            </div>
            <div class="flex items-center gap-1.5">
              ${forceKartBtnHtml}
              <button onclick="V2.toggleCenterCheck(${s.no}, ${!s.checked})" class="px-2 py-0.5 rounded-md border text-[11px] font-bold transition ${s.checked ? 'bg-[#238636]/20 border-[#2ea043]/50 text-[#3fb950]' : 'bg-[#15181d] border-[#30363d] text-[#8b949e] hover:text-[#e6edf3]'}">
                ${s.checked ? '👍 確認済' : '未確認'}
              </button>
            </div>
          </div>

          ${entriesHtml ? `<div class="space-y-1 pt-0.5">${entriesHtml}</div>` : ''}
        </div>`;
    };

    const passKartsHtml = (v2State.passKarts || []).length
      ? v2State.passKarts.map(pk => {
          const endOpts = `<option value="0" ${!pk.endSlotNo ? 'selected' : ''}>自動（${pk.passPlan === '午前' ? '11:50' : '16:40'}まで）</option>`
            + DEFAULT_SLOT_DEFS.map(d => `<option value="${d.no}" ${pk.endSlotNo === d.no ? 'selected' : ''}>${d.label}（${d.group}）</option>`).join('');
          return `
            <div class="bg-[#15181d] border border-[#2d333b] rounded-lg p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div class="flex flex-wrap items-center gap-2.5">
                <span class="px-2 py-0.5 rounded bg-[#d29922]/15 text-[#e3b341] border border-[#d29922]/35 font-bold">${esc(pk.planDisplay)}</span>
                <span class="text-[#8b949e]">ゼッケン: <strong class="text-[#e6edf3]">${esc(pk.bibNo || 'なし')}</strong></span>
                <span class="text-[#8b949e]">計測器: <strong class="text-[#c9d1d9]">${esc(pk.transponderNo || 'なし')}</strong></span>
                <span class="text-[#8b949e]">受付 ${pk.count} ＋ 追加 <strong class="text-[#3fb950]">${pk.extraCount}</strong> ＝ <strong class="text-[#e6edf3]">${pk.totalCount}名</strong></span>
              </div>
              <div class="flex flex-wrap items-center gap-1.5">
                <div class="flex items-center bg-[#121417] border border-[#30363d] rounded-md p-0.5 gap-1">
                  <span class="text-[10px] text-[#8b949e] px-1">追加</span>
                  <button onclick="V2.updatePassKartExtra('${pk.id}', ${Math.max(0, pk.extraCount - 1)})" class="px-2 py-0.5 rounded bg-[#232830] hover:bg-[#30363d] font-bold text-[#e6edf3]">-</button>
                  <span class="px-1 font-mono font-bold text-[#e6edf3]">${pk.extraCount}</span>
                  <button onclick="V2.updatePassKartExtra('${pk.id}', ${pk.extraCount + 1})" class="px-2 py-0.5 rounded bg-[#232830] hover:bg-[#30363d] font-bold text-[#e6edf3]">+</button>
                </div>
                <select onchange="V2.updatePassKartEnd('${pk.id}', Number(this.value))" class="bg-[#121417] border border-[#30363d] rounded-md px-2 py-1 text-[11px] font-bold text-[#e6edf3]">
                  ${endOpts}
                </select>
                <button onclick="V2.confirmCancelEntry('${pk.id}', '持込カート ${esc(pk.planDisplay)}')" class="px-2 py-1 rounded-md bg-[#232830] hover:bg-[#da3633]/25 text-[11px] font-bold text-[#f85149]">取消</button>
              </div>
            </div>`;
        }).join('')
      : `<div class="text-xs text-[#6e7681] py-2">現在、持込カートの受付はありません。</div>`;

    root.innerHTML = `
      <div class="max-w-7xl mx-auto w-full space-y-3 pb-8">
        <div class="bg-[#1b1f24] border border-[#2d333b] rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2 text-xs">
            <span class="font-bold text-[#e6edf3] text-sm">📝 受付タイムテーブル</span>
            ${isDemoMode ? '<span class="px-2 py-0.5 rounded bg-[#d29922]/15 text-[#e3b341] border border-[#d29922]/35 font-bold text-[10px]">デモ中</span>' : ''}
            <span class="text-[#8b949e]">同期: ${esc(v2State.updatedAt || '未同期')}</span>
            <span class="px-2 py-0.5 rounded bg-[#15181d] border border-[#2d333b] text-[#8b949e]">4輪 <strong class="text-[#e6edf3]">${st.fourWheel || 0}</strong></span>
            <span class="px-2 py-0.5 rounded bg-[#15181d] border border-[#2d333b] text-[#8b949e]">MOSKIN <strong class="text-[#e6edf3]">${st.moskin || 0}</strong></span>
            <span class="px-2 py-0.5 rounded bg-[#15181d] border border-[#2d333b] text-[#8b949e]">持込K <strong class="text-[#e3b341]">${st.passKart || 0}</strong></span>
            <span class="px-2 py-0.5 rounded bg-[#15181d] border border-[#2d333b] text-[#8b949e]">RK <strong class="text-[#e3b341]">${(st.rk1 || 0) + (st.rk2 || 0)}</strong></span>
            <span class="px-2 py-0.5 rounded bg-[#15181d] border border-[#2d333b] text-[#8b949e]">新規 <strong class="text-[#f85149]">${st.newEntry || 0}</strong></span>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            ${!getGasUrl() ? `<button onclick="V2.toggleDemoMode()" class="px-2.5 py-1.5 rounded-md text-xs font-bold border ${isDemoMode ? 'bg-[#d29922]/15 text-[#e3b341] border-[#d29922]/40' : 'bg-[#232830] text-[#c9d1d9] border-[#30363d]'}">🧪 ${isDemoMode ? 'デモ終了' : 'デモで試す'}</button>` : ''}
            <button onclick="V2.openPresetModal()" class="px-2.5 py-1.5 rounded-md bg-[#232830] hover:bg-[#30363d] border border-[#30363d] text-xs font-bold text-[#c9d1d9]">走行会プリセット</button>
            <button onclick="V2.openPinSettings()" class="px-2.5 py-1.5 rounded-md bg-[#232830] hover:bg-[#30363d] border border-[#30363d] text-xs font-bold text-[#8b949e]">PIN${staffPin ? '済' : ''}</button>
            <button onclick="V2.confirmDailyReset()" class="px-2.5 py-1.5 rounded-md bg-[#232830] hover:bg-[#da3633]/25 border border-[#30363d] text-xs font-bold text-[#f85149]">日次リセット</button>
            <button onclick="syncFromGasNow(true, true)" class="px-3 py-1.5 rounded-md bg-[#2f81f7] hover:bg-[#388bfd] text-xs font-bold text-white">🔄 同期</button>
          </div>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <div class="space-y-2">
            <h3 class="text-xs font-bold text-[#8b949e] tracking-wider px-1">午前の部（①〜⑦）</h3>
            ${amSlots.map(renderSlotCard).join('')}
          </div>
          <div class="space-y-2">
            <h3 class="text-xs font-bold text-[#8b949e] tracking-wider px-1">午後の部（①〜⑨）</h3>
            ${pmSlots.map(renderSlotCard).join('')}
          </div>
        </div>

        <div class="bg-[#1b1f24] border border-[#2d333b] rounded-xl p-3 space-y-2">
          <div class="flex items-center justify-between">
            <h3 class="text-sm font-bold text-[#e6edf3]">持込カート（1日・午前・午後 通し走行管理）</h3>
            <span class="text-[11px] text-[#8b949e]">開始枠から1枠おきに自動展開</span>
          </div>
          <div class="space-y-1.5">${passKartsHtml}</div>
        </div>
      </div>`;
  }

  // ===== ビュー3: カート小屋モニター（王道ダークテーマ） =====
  function renderKartView() {
    const root = document.getElementById('view-kart');
    if (!root) return;

    const now = getMonitorNow();
    const startNo = getCurrentStartSlotNo(now);
    lastMonitorStartNo = startNo;
    const threeSlots = [0, 1, 2].map(offset => v2State.slots.find(s => s.no === startNo + offset) || null);

    const cardsHtml = threeSlots.map((s, idx) => {
      const titles = ['現在枠', '次枠', 'その次'];
      if (!s) {
        return `<div class="bg-[#1b1f24] border border-[#2d333b] rounded-xl p-5 text-[#6e7681] font-bold">${titles[idx]}：営業終了</div>`;
      }
      const style = CAT_STYLES[s.session] || CAT_STYLES['受付なし'];
      const cd = calcCountdownInfo(s, now);
      const isKart = ['カート', '持込カート', 'レンタルカート'].includes(s.session);
      return `
        <div class="bg-[#1b1f24] border border-[#2d333b] border-l-4 ${style.border} rounded-xl p-4 space-y-3 ${idx === 0 ? 'ring-1 ring-[#2f81f7]/60' : ''}">
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-bold px-2 py-0.5 rounded ${idx === 0 ? 'bg-[#2f81f7] text-white' : 'bg-[#232830] text-[#8b949e]'}">${titles[idx]}</span>
            <span class="px-2.5 py-0.5 rounded text-xs font-bold ${style.badge}">${esc(s.session)}</span>
          </div>
          <div class="flex items-baseline justify-between gap-2">
            <div>
              <div class="tabular-timer text-2xl md:text-3xl font-black text-[#f0f6fc] tracking-tight">${esc(s.label)}</div>
              <div class="text-xs font-bold text-[#8b949e] mt-0.5">${esc(s.group)}</div>
            </div>
            <div class="text-right">
              <div class="text-[11px] font-bold text-[#8b949e]">${cd.label}</div>
              <div id="kart-cd-${idx}" class="tabular-timer text-3xl md:text-4xl font-black ${cd.phase === 'running' && cd.ms <= 60000 ? 'text-[#f85149]' : 'text-[#e6edf3]'}">${cd.text}</div>
            </div>
          </div>
          <div class="grid grid-cols-3 gap-2 pt-2 border-t border-[#2d333b] text-center">
            <div class="bg-[#15181d] rounded-lg p-2 border border-[#2d333b]">
              <div class="text-[10px] font-bold text-[#8b949e]">前半 (RK)</div>
              <div class="text-2xl md:text-3xl font-black ${s.rk1 > 0 ? 'text-[#e6edf3]' : 'text-[#484f58]'}">${s.rk1}<span class="text-xs ml-0.5 text-[#8b949e]">名</span></div>
            </div>
            <div class="bg-[#15181d] rounded-lg p-2 border border-[#2d333b]">
              <div class="text-[10px] font-bold text-[#8b949e]">後半 (RK)</div>
              <div class="text-2xl md:text-3xl font-black ${s.rk2 > 0 ? 'text-[#e6edf3]' : 'text-[#484f58]'}">${s.rk2}<span class="text-xs ml-0.5 text-[#8b949e]">名</span></div>
            </div>
            <div class="bg-[#15181d] rounded-lg p-2 border border-[#2d333b]">
              <div class="text-[10px] font-bold text-[#8b949e]">${isKart ? '持込カート' : '台数'}</div>
              <div class="text-2xl md:text-3xl font-black ${s.count > 0 ? 'text-[#e3b341]' : 'text-[#484f58]'}">${s.count}<span class="text-xs ml-0.5 text-[#8b949e]">台</span></div>
            </div>
          </div>
        </div>`;
    }).join('');

    const passList = (v2State.passKarts || []).length
      ? v2State.passKarts.map(pk => {
          const st = getPassKartStatusForSlot(pk, startNo);
          return `
            <div class="bg-[#15181d] border border-[#2d333b] rounded-lg p-3 flex flex-wrap items-center justify-between gap-2">
              <div class="flex flex-wrap items-center gap-2.5 text-sm">
                <span class="px-2 py-0.5 rounded text-xs ${st.cls}">${st.text}</span>
                <span class="font-bold text-[#e6edf3]">${esc(pk.planDisplay)}</span>
                <span class="font-bold text-[#e3b341]">ゼッケン: ${esc(pk.bibNo || 'なし')}</span>
                <span class="text-[#8b949e]">計測器: ${esc(pk.transponderNo || 'なし')}</span>
              </div>
              <div class="text-sm font-bold text-[#c9d1d9]">合計 ${pk.totalCount}名 <span class="text-xs text-[#8b949e] font-normal">(${esc(pk.endGroup || '最終枠まで')})</span></div>
            </div>`;
        }).join('')
      : `<div class="text-xs text-[#6e7681] py-2">現在、持込カートの通し利用はありません。</div>`;

    root.innerHTML = `
      <div class="max-w-7xl mx-auto w-full space-y-3 pb-8">
        <div class="bg-[#1b1f24] border border-[#2d333b] rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2.5">
            <span class="text-sm md:text-base font-bold text-[#e6edf3]">🏎️ カート小屋モニター</span>
            <span class="text-xs text-[#8b949e]">同期: ${esc(v2State.updatedAt || '未同期')}</span>
          </div>
          <div class="flex flex-wrap items-center gap-2 text-xs">
            <button onclick="V2.openRkTimerView()" class="px-3 py-1.5 rounded-md bg-[#232830] hover:bg-[#30363d] border border-[#30363d] text-[#e3b341] font-bold">⏱️ RK 7分タイマー</button>
            <button onclick="syncFromGasNow(true, true)" class="px-3 py-1.5 rounded-md bg-[#2f81f7] hover:bg-[#388bfd] font-bold text-white">🔄 同期</button>
          </div>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-3 gap-3">
          ${cardsHtml}
        </div>

        <div class="bg-[#1b1f24] border border-[#2d333b] rounded-xl p-3.5 space-y-2">
          <h3 class="text-sm font-bold text-[#e6edf3]">持込カート（通し走行）現在枠ステータス</h3>
          <div class="space-y-2">${passList}</div>
        </div>
      </div>`;
  }

  // ===== 毎秒カウントダウン更新 =====
  function onTick(now) {
    if (activeView !== 'center' && activeView !== 'kart') return;
    if (activeView === 'center' && typeof operationMode !== 'undefined' && operationMode === 'event') return;
    const sec = Math.floor(now.getTime() / 1000);
    if (sec === lastCountdownSec) return;
    lastCountdownSec = sec;

    const mNow = getMonitorNow();
    const startNo = getCurrentStartSlotNo(mNow);
    if (lastMonitorStartNo !== -1 && startNo !== lastMonitorStartNo) {
      lastMonitorStartNo = startNo;
      renderActiveView();
      return;
    }
    const prefix = activeView === 'center' ? 'center-cd-' : 'kart-cd-';
    [0, 1, 2].forEach(idx => {
      const s = v2State.slots.find(x => x.no === startNo + idx);
      const el = document.getElementById(prefix + idx);
      if (s && el) {
        const nextTxt = calcCountdownInfo(s, mNow).text;
        if (el.textContent !== nextTxt) el.textContent = nextTxt;
      }
    });
  }

  // ===== 受付モーダル（新規・編集） =====
  function openAddEntryModal(slotNo) {
    entryModalMode = 'add';
    editingEntryId = null;
    const slot = v2State.slots.find(s => s.no === Number(slotNo)) || v2State.slots[0];
    document.getElementById('entry-modal-title').textContent = `新規受付（${slot.label} / ${slot.group}）`;
    document.getElementById('entry-slot-select').value = String(slot.no);

    const defaultCat = ['4輪', 'MOSKIN', 'なんでも', '持込カート', 'レンタルカート', '貸切'].includes(slot.session)
      ? slot.session : '4輪';
    setEntryCategory(defaultCat);

    document.getElementById('entry-count').value = '1';
    document.getElementById('entry-transponder-count').value = '0';
    document.getElementById('entry-transponder-no').value = '';
    document.getElementById('entry-new-count').value = '0';
    document.getElementById('entry-car-info').value = '';
    document.getElementById('entry-bib-no').value = '';
    document.getElementById('entry-pass-plan').value = slot.no >= 8 ? '午後' : '1日';
    document.getElementById('entry-end-slot').value = '0';
    document.getElementById('entry-rk1').value = '1';
    document.getElementById('entry-rk2').value = '0';

    updateConflictWarning();
    openModal('entry-modal');
  }

  function openEditEntryModal(id) {
    if (String(id).startsWith('TMP_')) return showToast('登録を確定中です。1秒後にお試しください', 'warn');
    const e = (v2State.entries || []).find(x => x.id === id);
    if (!e) return;
    entryModalMode = 'edit';
    editingEntryId = id;
    const slot = v2State.slots.find(s => s.no === e.slotNo) || v2State.slots[0];
    document.getElementById('entry-modal-title').textContent = `受付内容を編集（${slot.label} / ${slot.group}）`;
    document.getElementById('entry-slot-select').value = String(e.slotNo);
    setEntryCategory(e.category);

    document.getElementById('entry-count').value = String(e.count || 1);
    document.getElementById('entry-transponder-count').value = String(e.transponderCount || 0);
    document.getElementById('entry-transponder-no').value = e.transponderNo || '';
    document.getElementById('entry-new-count').value = String(e.newCount || 0);
    document.getElementById('entry-car-info').value = e.carInfo || '';
    document.getElementById('entry-bib-no').value = e.bibNo || '';
    document.getElementById('entry-pass-plan').value = e.passPlan || '';
    document.getElementById('entry-end-slot').value = String(e.endSlotNo || 0);
    document.getElementById('entry-rk1').value = String(e.rk1 || 0);
    document.getElementById('entry-rk2').value = String(e.rk2 || 0);

    updateConflictWarning();
    openModal('entry-modal');
  }

  function setEntryCategory(cat) {
    document.getElementById('entry-category-val').value = cat;
    ['4輪', 'MOSKIN', 'なんでも', '持込カート', 'レンタルカート', '貸切'].forEach(c => {
      const btn = document.getElementById('cat-btn-' + c);
      if (!btn) return;
      btn.className = c === cat
        ? 'px-2.5 py-2 rounded-lg text-xs font-bold bg-[#2f81f7] text-white'
        : 'px-2.5 py-2 rounded-lg text-xs font-bold bg-[#15181d] text-[#8b949e] hover:text-[#e6edf3] border border-[#2d333b]';
    });

    const is4W = ['4輪', 'MOSKIN', 'なんでも'].includes(cat);
    const isPass = cat === '持込カート';
    const isRK = cat === 'レンタルカート';
    document.getElementById('field-count-wrap').classList.toggle('hidden', isRK);
    const cntLbl = document.getElementById('field-count-label');
    if (cntLbl) cntLbl.textContent = isPass ? '人数' : (cat === '貸切' ? '人数' : '台数');
    const fixedBadge = document.getElementById('field-count-fixed-badge');
    if (fixedBadge) fixedBadge.classList.toggle('hidden', !isPass);
    document.getElementById('field-4w-wrap').classList.toggle('hidden', !is4W);
    document.getElementById('field-pass-wrap').classList.toggle('hidden', !isPass);
    document.getElementById('field-rk-wrap').classList.toggle('hidden', !isRK);
    document.getElementById('field-transponder-wrap').classList.toggle('hidden', isRK || cat === '貸切');
    const trCntWrap = document.getElementById('field-transponder-count-wrap');
    const trNoWrap = document.getElementById('field-transponder-no-wrap');
    if (trCntWrap) trCntWrap.classList.toggle('hidden', isPass);
    if (trNoWrap) trNoWrap.classList.toggle('md:col-span-2', isPass);
    document.getElementById('field-carinfo-wrap').classList.toggle('hidden', isRK);
    updateConflictWarning();
  }

  function updateConflictWarning() {
    const warnEl = document.getElementById('entry-conflict-warn');
    if (!warnEl) return;
    const slotNo = Number(document.getElementById('entry-slot-select').value);
    const cat = document.getElementById('entry-category-val').value;
    const slot = v2State.slots.find(s => s.no === slotNo);
    if (!slot || slot.session === '受付なし' || entryModalMode === 'edit') {
      warnEl.classList.add('hidden');
      return;
    }
    const isNewKart = ['持込カート', 'レンタルカート'].includes(cat);
    const isCurKart = ['カート', '持込カート', 'レンタルカート'].includes(slot.session);
    const isConflict = (isNewKart !== isCurKart) || (slot.session === '貸切' && cat !== '貸切');
    if (isConflict) {
      warnEl.textContent = `⚠️ ${slot.group} (${slot.label}) にはすでに「${slot.session}」が入っています。種別が競合するため枠を確認してください。`;
      warnEl.classList.remove('hidden');
    } else {
      warnEl.classList.add('hidden');
    }
  }

  function stepInput(id, delta, min = 0, max = 50) {
    const el = document.getElementById(id);
    if (!el) return;
    const next = Math.min(max, Math.max(min, (parseInt(el.value, 10) || 0) + delta));
    el.value = String(next);
  }

  async function submitEntryModal() {
    if (isBusy) return;
    const cat = document.getElementById('entry-category-val').value;
    const trNo = document.getElementById('entry-transponder-no').value.trim();
    const payload = {
      slotNo: Number(document.getElementById('entry-slot-select').value),
      category: cat,
      count: Number(document.getElementById('entry-count').value) || 1,
      transponderCount: cat === '持込カート' ? (trNo ? 1 : 0) : (Number(document.getElementById('entry-transponder-count').value) || 0),
      transponderNo: trNo,
      newCount: Number(document.getElementById('entry-new-count').value) || 0,
      bibNo: document.getElementById('entry-bib-no').value.trim(),
      carInfo: document.getElementById('entry-car-info').value.trim(),
      passPlan: document.getElementById('entry-pass-plan').value,
      endSlotNo: Number(document.getElementById('entry-end-slot').value) || 0,
      rk1: Number(document.getElementById('entry-rk1').value) || 0,
      rk2: Number(document.getElementById('entry-rk2').value) || 0
    };
    if (cat === 'レンタルカート' && payload.rk1 === 0 && payload.rk2 === 0) {
      showToast('レンタルカートは前半または後半を1名以上入力してください', 'warn');
      return;
    }

    closeModal('entry-modal');
    if (entryModalMode === 'edit' && editingEntryId) {
      payload.id = editingEntryId;
      optimisticGasMutation('updateEntry', { payload }, (entries) => {
        const t = entries.find(e => e.id === editingEntryId);
        if (t) {
          Object.assign(t, payload);
          if (t.category === 'レンタルカート') t.count = (t.rk1 || 0) + (t.rk2 || 0);
        }
      }, '受付内容を更新しました');
    } else {
      const tempId = 'TMP_' + Date.now();
      optimisticGasMutation('addEntry', { payload }, (entries, statuses) => {
        entries.push({
          ...payload,
          id: tempId,
          count: cat === 'レンタルカート' ? (payload.rk1 + payload.rk2) : payload.count,
          extraCount: 0,
          createdAt: new Date().toTimeString().slice(0, 5)
        });
        if (statuses[payload.slotNo]) { statuses[payload.slotNo].checked = false; statuses[payload.slotNo].checkedAt = ''; }
      }, '受付を登録しました');
    }
  }

  // ===== クイックアクション（すべて楽観的UIで体感0秒反映） =====
  function quickIncrementEntry(id, currentBase) {
    if (String(id).startsWith('TMP_')) return showToast('登録を確定中です。1秒後にお試しください', 'warn');
    const nextCount = Number(currentBase || 1) + 1;
    optimisticGasMutation('updateEntry', { payload: { id, count: nextCount } }, (entries) => {
      const t = entries.find(e => e.id === id);
      if (t) t.count = nextCount;
    }, '台数を +1 しました');
  }

  function confirmCancelEntry(id, label) {
    if (String(id).startsWith('TMP_')) return showToast('登録を確定中です。1秒後にお試しください', 'warn');
    if (!confirm(`「${label}」の受付をキャンセルしますか？`)) return;
    optimisticGasMutation('cancelEntry', { id }, (entries) => {
      const idx = entries.findIndex(e => e.id === id);
      if (idx !== -1) entries.splice(idx, 1);
    }, 'キャンセルしました');
  }

  function toggleCenterCheck(slotNo, value) {
    optimisticGasMutation('toggleCenterCheck', { slotNo, value }, (_, statuses) => {
      if (statuses[slotNo]) {
        statuses[slotNo].checked = Boolean(value);
        statuses[slotNo].checkedAt = value ? new Date().toTimeString().slice(0, 5) : '';
      }
    }, value ? '👍 確認済みにしました' : '未確認に戻しました');
  }

  function toggleForceKart(slotNo, value) {
    optimisticGasMutation('toggleForceKart', { slotNo, value }, (_, statuses) => {
      if (statuses[slotNo]) statuses[slotNo].forceKart = Boolean(value);
    }, value ? 'カート枠化をONにしました' : 'カート枠化を解除しました');
  }

  function updatePassKartExtra(id, extraCount) {
    optimisticGasMutation('updatePassKart', { payload: { id, extraCount } }, (entries) => {
      const t = entries.find(e => e.id === id);
      if (t) t.extraCount = extraCount;
    }, `追加人数を ${extraCount}名 に更新しました`);
  }

  function updatePassKartEnd(id, endSlotNo) {
    optimisticGasMutation('updatePassKart', { payload: { id, endSlotNo } }, (entries) => {
      const t = entries.find(e => e.id === id);
      if (t) t.endSlotNo = endSlotNo;
    }, '走行終了枠を更新しました');
  }

  async function openPresetModal() {
    if (!isDemoMode && getGasUrl()) {
      try {
        const d = await window.fetchGasDataRobust(getGasUrl(), 'presets');
        if (d && Array.isArray(d.presets)) eventPresets = d.presets;
      } catch (e) {}
    }
    const listEl = document.getElementById('preset-list-container');
    if (listEl) {
      listEl.innerHTML = eventPresets.length
        ? eventPresets.map(p => `
            <div class="bg-[#15181d] border border-[#2d333b] rounded-lg p-3 flex items-center justify-between gap-2">
              <div>
                <div class="font-bold text-[#e6edf3] text-sm">${esc(p.name)}</div>
                <div class="text-xs text-[#8b949e]">イベント名: ${esc(p.eventName)}（${p.slots.length}枠）</div>
              </div>
              <button onclick="V2.applyPreset('${esc(p.name)}')" class="px-3.5 py-2 rounded-lg bg-[#2f81f7] hover:bg-[#388bfd] text-white font-bold text-xs shrink-0">走行会シートへ反映</button>
            </div>`).join('')
        : `<div class="text-xs text-[#8b949e] py-4 text-center">「走行会プリセット」シートにプリセットを登録すると、ここからワンタップで反映できます。</div>`;
    }
    openModal('preset-modal');
  }

  async function applyPreset(name) {
    if (!confirm(`プリセット「${name}」を「走行会」シートへ上書き反映しますか？`)) return;
    const res = await postGasAction('applyEventPreset', { presetName: name });
    if (res && res.ok) {
      closeModal('preset-modal');
      showToast(`プリセット「${name}」を反映しました`);
      if (typeof switchOperationMode === 'function') switchOperationMode('event');
    }
  }

  async function confirmDailyReset() {
    if (!confirm('本日の集計を「月別実績ログ」へ自動アーカイブしてから、当日データをすべてリセットしますか？\n※この操作は取り消せません。')) return;
    const res = await postGasAction('resetDaily', {});
    if (res && res.ok) showToast(res.archived ? '月別実績へ保存し、当日データをリセットしました' : '当日データをリセットしました');
  }

  function openPinSettings() {
    requestPinFromUser('使用するスタッフ用パスコードを入力してください（端末に保存されます）。').then(v => {
      if (v) showToast('パスコードを端末に保存しました');
    });
  }

  function setManualMonitorTime(val) {
    manualMonitorTime = val || '';
    renderActiveView();
  }

  function openRkTimerView() {
    switchAppView('center');
    if (typeof switchOperationMode === 'function') switchOperationMode('normal');
    if (typeof toggleRkPanel === 'function') toggleRkPanel(true);
  }

  function toggleDemoMode() {
    isDemoMode = !isDemoMode;
    localStorage.setItem(V2_KEYS.demoMode, String(isDemoMode));
    if (isDemoMode) {
      initDemoData();
      showToast('デモモードを開始しました（本番には一切書き込みません）', 'warn');
    } else {
      v2State = buildEmptyState();
      renderActiveView();
      showToast('デモモードを終了しました');
    }
  }

  function hardReloadApp() {
    const u = new URL(window.location.href);
    u.searchParams.set('_r', String(Date.now()));
    window.location.replace(u.toString());
  }

  // ===== スマホ連携 QRコードモーダル =====
  let qrRole = 'reception';

  function buildShareUrl(role) {
    const base = `${window.location.origin}${window.location.pathname}`;
    const u = new URL(base);
    u.searchParams.set('view', role || 'reception');
    const gasUrl = getGasUrl();
    if (gasUrl) u.searchParams.set('gas', gasUrl);
    return u.toString();
  }

  function openQrModal() {
    qrRole = activeView || 'reception';
    setQrRole(qrRole);
    openModal('qr-modal');
  }

  function setQrRole(role) {
    qrRole = ['center', 'reception', 'kart'].includes(role) ? role : 'reception';
    ['center', 'reception', 'kart'].forEach(r => {
      const btn = document.getElementById('qr-role-' + r);
      if (!btn) return;
      btn.className = r === qrRole
        ? 'px-2 py-2 rounded-lg text-xs font-bold bg-[#2f81f7] text-white'
        : 'px-2 py-2 rounded-lg text-xs font-bold bg-[#15181d] text-[#8b949e] border border-[#2d333b] hover:text-[#e6edf3]';
    });

    const shareUrl = buildShareUrl(qrRole);
    const gasUrl = getGasUrl();
    const box = document.getElementById('qr-code-box');
    const badge = document.getElementById('qr-gas-badge');
    if (badge) {
      badge.textContent = gasUrl
        ? '✅ GAS連携URL込み（スマホ側のURL設定不要）'
        : '⚠️ GAS URL未設定（先に「📋 枠/連携」で同期すると自動連携QRになります）';
      badge.className = gasUrl ? 'text-[11px] font-bold text-[#3fb950]' : 'text-[11px] font-bold text-[#e3b341]';
    }
    if (box) {
      const qrImgUrl = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=6&data=${encodeURIComponent(shareUrl)}`;
      box.innerHTML = `<img src="${qrImgUrl}" alt="スマホ連携QRコード" width="208" height="208" class="w-[208px] h-[208px] rounded" />`;
    }
  }

  function copyQrUrl() {
    const url = buildShareUrl(qrRole);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(() => showToast('連携URLをコピーしました'));
    } else {
      prompt('以下の連携URLをコピーしてください', url);
    }
  }

  // ===== 走行会スクショ／PDF自動読込 ＆ プレビュー編集 =====
  let evImpFiles = []; // [{ name, mimeType, data, previewUrl, sizeKb }]
  let evImpRows = [];  // [{ checked, group, session, start, end, isRunning, note }]
  let evImpPasteBound = false;

  const CLIENT_SCHEDULE_PROMPT = [
    '添付のサーキット走行会スケジュール表から、イベント名とすべての枠を抽出し、以下のJSON形式のみを出力してください（余計な説明文は不要）。',
    '時刻は24時間表記のHH:MM（終了時刻が省略されていれば所要時間や次枠から計算補完）。',
    '受付・ドラミ・昼休み・表彰式・デモラン等の非走行項目は isRunning: false にしてください。',
    '',
    '{"eventName":"イベント名","slots":[{"group":"A","session":"1本目","start":"09:00","end":"09:15","isRunning":true,"note":""}]}'
  ].join('\n');

  function openEventImportModal() {
    switchEventImportTab('img');
    const st = document.getElementById('evimp-status-msg');
    if (st) st.textContent = evImpFiles.length ? `${evImpFiles.length}件のファイルを選択中` : '画像またはPDFを選択してください';
    renderEventImportFileList();
    renderEventImportPreview();
    openModal('event-import-modal');

    if (!evImpPasteBound) {
      evImpPasteBound = true;
      window.addEventListener('paste', onEventImportPaste);
      const dz = document.getElementById('evimp-dropzone');
      if (dz) {
        dz.addEventListener('dragover', e => { e.preventDefault(); dz.classList.add('border-[#2f81f7]'); });
        dz.addEventListener('dragleave', () => dz.classList.remove('border-[#2f81f7]'));
        dz.addEventListener('drop', e => {
          e.preventDefault();
          dz.classList.remove('border-[#2f81f7]');
          if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
            handleEventFilesSelected(e.dataTransfer.files);
          }
        });
      }
    }
  }

  function closeEventImportModal() {
    closeModal('event-import-modal');
  }

  function onEventImportPaste(e) {
    const modal = document.getElementById('event-import-modal');
    if (!modal || modal.classList.contains('hidden')) return;
    const items = e.clipboardData && e.clipboardData.items ? Array.from(e.clipboardData.items) : [];
    const files = items.filter(it => it.kind === 'file' && (it.type.startsWith('image/') || it.type === 'application/pdf')).map(it => it.getAsFile()).filter(Boolean);
    if (files.length) {
      e.preventDefault();
      handleEventFilesSelected(files);
      showToast(`クリップボードから ${files.length} 件の画像を追加しました`);
    }
  }

  function switchEventImportTab(tab) {
    const isImg = tab === 'img';
    document.getElementById('evimp-tab-img').classList.toggle('hidden', !isImg);
    document.getElementById('evimp-tab-json').classList.toggle('hidden', isImg);
    document.getElementById('evimp-tab-btn-img').className = isImg
      ? 'px-4 py-2 rounded-t-lg font-bold text-xs md:text-sm bg-[#1b1f24] text-[#e6edf3] border-t border-x border-[#2d333b]'
      : 'px-4 py-2 rounded-t-lg font-bold text-xs md:text-sm text-[#8b949e] hover:text-[#e6edf3]';
    document.getElementById('evimp-tab-btn-json').className = !isImg
      ? 'px-4 py-2 rounded-t-lg font-bold text-xs md:text-sm bg-[#1b1f24] text-[#e6edf3] border-t border-x border-[#2d333b]'
      : 'px-4 py-2 rounded-t-lg font-bold text-xs md:text-sm text-[#8b949e] hover:text-[#e6edf3]';
  }

  function compressImageFile(file, maxSide = 1600, quality = 0.85) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('ファイル読み込みに失敗しました'));
      reader.onload = () => {
        if (file.type === 'application/pdf') {
          const dataUrl = String(reader.result || '');
          const base64 = dataUrl.split(',')[1] || '';
          resolve({ name: file.name || 'schedule.pdf', mimeType: 'application/pdf', data: base64, previewUrl: '', sizeKb: Math.round((base64.length * 0.75) / 1024) });
          return;
        }
        const img = new Image();
        img.onerror = () => reject(new Error('画像のデコードに失敗しました'));
        img.onload = () => {
          let w = img.naturalWidth || img.width;
          let h = img.naturalHeight || img.height;
          if (w > maxSide || h > maxSide) {
            const scale = maxSide / Math.max(w, h);
            w = Math.round(w * scale);
            h = Math.round(h * scale);
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          const dataUrl = canvas.toDataURL('image/jpeg', quality);
          const base64 = dataUrl.split(',')[1] || '';
          resolve({ name: file.name || 'screenshot.jpg', mimeType: 'image/jpeg', data: base64, previewUrl: dataUrl, sizeKb: Math.round((base64.length * 0.75) / 1024) });
        };
        img.src = String(reader.result || '');
      };
      reader.readAsDataURL(file);
    });
  }

  async function handleEventFilesSelected(fileList) {
    const arr = Array.from(fileList || []);
    if (!arr.length) return;
    const st = document.getElementById('evimp-status-msg');
    if (st) st.textContent = '画像を最適化中...';
    for (const f of arr) {
      if (evImpFiles.length >= 5) { showToast('ファイルは最大5件までです', 'warn'); break; }
      try {
        const prepared = await compressImageFile(f);
        if (prepared.sizeKb > 4500) {
          showToast(`${prepared.name} のサイズが大きすぎます（4.5MB以下にしてください）`, 'error');
          continue;
        }
        evImpFiles.push(prepared);
      } catch (err) {
        showToast(err.message || 'ファイル処理エラー', 'error');
      }
    }
    const inp = document.getElementById('event-img-input');
    if (inp) inp.value = '';
    if (st) st.textContent = `${evImpFiles.length}件のファイルを準備完了（「AIでスケジュールを読み取る」を押してください）`;
    renderEventImportFileList();
  }

  function removeEventImportFile(idx) {
    evImpFiles.splice(idx, 1);
    renderEventImportFileList();
    const st = document.getElementById('evimp-status-msg');
    if (st) st.textContent = evImpFiles.length ? `${evImpFiles.length}件のファイルを選択中` : '画像またはPDFを選択してください';
  }

  function renderEventImportFileList() {
    const el = document.getElementById('evimp-file-list');
    if (!el) return;
    if (!evImpFiles.length) {
      el.classList.add('hidden');
      el.classList.remove('flex');
      el.innerHTML = '';
      return;
    }
    el.classList.remove('hidden');
    el.classList.add('flex');
    el.innerHTML = evImpFiles.map((f, i) => `
      <div class="relative bg-[#15181d] border border-[#2d333b] rounded-lg p-1.5 flex items-center gap-2 max-w-[220px]">
        ${f.previewUrl
          ? `<img src="${f.previewUrl}" class="w-10 h-10 object-cover rounded border border-[#30363d] shrink-0" />`
          : `<div class="w-10 h-10 rounded bg-[#232830] flex items-center justify-center text-xs font-bold text-[#58a6ff] shrink-0">PDF</div>`}
        <div class="min-w-0 text-[11px]">
          <div class="font-bold text-[#e6edf3] truncate">${esc(f.name)}</div>
          <div class="text-[#8b949e]">${f.sizeKb} KB</div>
        </div>
        <button onclick="V2.removeEventImportFile(${i})" class="ml-1 px-1.5 py-0.5 rounded bg-[#232830] hover:bg-[#da3633]/30 text-[#f85149] text-[10px] font-bold">✕</button>
      </div>`).join('');
  }

  async function runGeminiScheduleParse() {
    if (!evImpFiles.length) {
      showToast('先にスクショまたはPDFを選択（またはCtrl+Vで貼り付け）してください', 'warn');
      return;
    }
    const btn = document.getElementById('evimp-parse-btn');
    const st = document.getElementById('evimp-status-msg');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ AI解析中（5〜15秒ほどかかります）...'; }
    if (st) st.textContent = 'Gemini API へ送信してスケジュール表を読み取っています...';

    try {
      const payloadImages = evImpFiles.map(f => ({ mimeType: f.mimeType, data: f.data }));
      const res = await postGasAction('parseEventImage', { images: payloadImages });
      if (res && res.ok) {
        applyParsedScheduleToPreview(res.eventName || '', res.slots || []);
        if (st) st.textContent = `✅ 解析完了（${(res.slots || []).length}件抽出 / モデル: ${res.model || 'Gemini'}）。内容を確認して反映してください。`;
        showToast(`${(res.slots || []).length}枠を読み取りました！内容を確認してください`);
      } else {
        if (st) st.textContent = '解析できませんでした。APIキー設定または画像を確認してください。';
      }
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = '✨ AIでスケジュールを読み取る'; }
    }
  }

  function copySchedulePrompt() {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(CLIENT_SCHEDULE_PROMPT).then(() => showToast('AI用プロンプトをコピーしました'));
    } else {
      prompt('以下のプロンプトをコピーしてください', CLIENT_SCHEDULE_PROMPT);
    }
  }

  function loadEventImportFromJsonText() {
    const raw = (document.getElementById('evimp-json-input').value || '').trim()
      .replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```\s*$/i, '').trim();
    if (!raw) return showToast('JSONテキストを貼り付けてください', 'warn');
    try {
      const parsed = JSON.parse(raw);
      const list = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.slots) ? parsed.slots : []);
      if (!list.length) throw new Error('slots が空です');
      applyParsedScheduleToPreview(parsed.eventName || '', list);
      showToast(`${list.length}枠をプレビューに展開しました`);
    } catch (err) {
      showToast('JSONの形式が正しくありません', 'error');
    }
  }

  function applyParsedScheduleToPreview(eventName, list) {
    const nameEl = document.getElementById('evimp-event-name');
    if (nameEl) nameEl.value = eventName || '';
    evImpRows = (list || []).map(r => {
      const isRun = r.isRunning !== undefined ? Boolean(r.isRunning) : true;
      return {
        checked: isRun,
        group: String(r.group || '').trim() || 'A',
        session: String(r.session || '').trim(),
        start: String(r.start || '').trim(),
        end: String(r.end || '').trim(),
        isRunning: isRun,
        note: String(r.note || '').trim()
      };
    });
    renderEventImportPreview();
  }

  function renderEventImportPreview() {
    const sec = document.getElementById('evimp-preview-section');
    const tbody = document.getElementById('evimp-preview-tbody');
    const cntEl = document.getElementById('evimp-selected-count');
    const applyBtn = document.getElementById('evimp-apply-btn');
    if (!sec || !tbody) return;

    if (!evImpRows.length) {
      sec.classList.add('hidden');
      if (cntEl) cntEl.textContent = '反映対象: 0枠';
      if (applyBtn) applyBtn.disabled = true;
      return;
    }

    sec.classList.remove('hidden');
    tbody.innerHTML = evImpRows.map((r, i) => `
      <tr class="border-b border-[#2d333b] ${r.checked ? '' : 'opacity-50'}">
        <td class="py-1.5 px-2 text-center">
          <input type="checkbox" ${r.checked ? 'checked' : ''} onchange="V2.updateEventPreviewField(${i}, 'checked', this.checked)" class="w-4 h-4 accent-[#2f81f7]" />
        </td>
        <td class="py-1.5 px-1.5">
          <input type="time" value="${esc(r.start)}" onchange="V2.updateEventPreviewField(${i}, 'start', this.value)" class="bg-[#121417] border border-[#30363d] rounded px-1.5 py-1 text-xs font-mono font-bold text-[#e6edf3]" />
        </td>
        <td class="py-1.5 px-1.5">
          <input type="time" value="${esc(r.end)}" onchange="V2.updateEventPreviewField(${i}, 'end', this.value)" class="bg-[#121417] border border-[#30363d] rounded px-1.5 py-1 text-xs font-mono font-bold text-[#e6edf3]" />
        </td>
        <td class="py-1.5 px-1.5">
          <input type="text" value="${esc(r.group)}" onchange="V2.updateEventPreviewField(${i}, 'group', this.value)" class="w-28 md:w-36 bg-[#121417] border border-[#30363d] rounded px-2 py-1 text-xs font-bold text-[#e6edf3]" />
        </td>
        <td class="py-1.5 px-1.5">
          <input type="text" value="${esc(r.session)}" onchange="V2.updateEventPreviewField(${i}, 'session', this.value)" class="w-24 bg-[#121417] border border-[#30363d] rounded px-2 py-1 text-xs font-bold text-[#c9d1d9]" />
        </td>
        <td class="py-1.5 px-2 text-[11px]">
          ${!r.isRunning ? '<span class="px-1.5 py-0.5 rounded bg-[#232830] text-[#e3b341] font-bold mr-1">非走行候補</span>' : '<span class="px-1.5 py-0.5 rounded bg-[#238636]/20 text-[#3fb950] font-bold mr-1">走行</span>'}
          <span class="text-[#8b949e]">${esc(r.note)}</span>
        </td>
        <td class="py-1.5 px-2 text-center">
          <button onclick="V2.removeEventPreviewRow(${i})" class="text-[#f85149] hover:text-white font-bold px-1">✕</button>
        </td>
      </tr>`).join('');

    const selected = evImpRows.filter(r => r.checked).length;
    if (cntEl) cntEl.textContent = `反映対象: ${selected}枠 / 全${evImpRows.length}行`;
    if (applyBtn) applyBtn.disabled = selected === 0;
  }

  function updateEventPreviewField(idx, field, val) {
    if (!evImpRows[idx]) return;
    evImpRows[idx][field] = val;
    if (field === 'checked') renderEventImportPreview();
  }

  function setEventPreviewChecks(mode) {
    evImpRows.forEach(r => { r.checked = mode === 'all' ? true : r.isRunning; });
    renderEventImportPreview();
  }

  function addEventPreviewRow() {
    const last = evImpRows[evImpRows.length - 1];
    evImpRows.push({ checked: true, group: 'A', session: '1本目', start: last ? last.end : '09:00', end: last ? last.end : '09:15', isRunning: true, note: '手動追加' });
    renderEventImportPreview();
  }

  function removeEventPreviewRow(idx) {
    evImpRows.splice(idx, 1);
    renderEventImportPreview();
  }

  async function saveEventImportToSheet() {
    const selected = evImpRows.filter(r => r.checked && r.start && r.end);
    if (!selected.length) return showToast('反映する枠を1件以上チェックしてください', 'warn');

    const eventName = (document.getElementById('evimp-event-name').value || '').trim() || '走行会';
    const saveAsPreset = Boolean(document.getElementById('evimp-save-preset').checked);
    const presetName = (document.getElementById('evimp-preset-name').value || '').trim() || eventName;

    const btn = document.getElementById('evimp-apply-btn');
    if (btn) { btn.disabled = true; btn.textContent = 'シートへ反映中...'; }
    try {
      const res = await postGasAction('saveEventSchedule', {
        payload: {
          eventName,
          slots: selected.map(r => ({ group: r.group, session: r.session || '1本目', start: r.start, end: r.end })),
          saveAsPreset,
          presetName
        }
      });
      if (res && res.ok) {
        closeEventImportModal();
        if (res.eventData && Array.isArray(res.eventData.presets)) eventPresets = res.eventData.presets;
        if (typeof switchOperationMode === 'function') switchOperationMode('event');
        if (res.eventData && typeof applyIncomingGasSlots === 'function') {
          applyIncomingGasSlots(res.eventData.slots, document.getElementById('sync-status-msg'), res.eventData.eventName);
        }
        renderActiveView();
        showToast(`✅ 「${eventName}」（${selected.length}枠）を走行会シートへ反映しました` + (saveAsPreset ? '（プリセット保存済）' : ''));
      }
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = '✅ 走行会シートへ反映（全端末同期）'; }
    }
  }

  // ===== 初期化 =====
  window.addEventListener('DOMContentLoaded', () => {
    staffPin = localStorage.getItem(V2_KEYS.pin) || '';
    timerExpanded = localStorage.getItem(V2_KEYS.timerExpanded) === 'true';

    const slotSel = document.getElementById('entry-slot-select');
    if (slotSel) {
      slotSel.innerHTML = DEFAULT_SLOT_DEFS.map(d => `<option value="${d.no}">${d.label}（${d.group}）</option>`).join('');
    }
    const endSel = document.getElementById('entry-end-slot');
    if (endSel) {
      endSel.innerHTML = '<option value="0">自動（午前→11:50 / 1日・午後→16:40）</option>'
        + DEFAULT_SLOT_DEFS.map(d => `<option value="${d.no}">${d.label}（${d.group}）</option>`).join('');
    }

    const params = new URLSearchParams(window.location.search);
    const paramView = params.get('view');
    const savedView = localStorage.getItem(V2_KEYS.view) || 'center';
    if (params.get('demo') === '1' || localStorage.getItem(V2_KEYS.demoMode) === 'true') {
      isDemoMode = true;
      initDemoData();
    }
    const initial = paramView ? (paramView === 'timer' ? 'center' : paramView) : savedView;
    switchAppView(['center', 'reception', 'kart'].includes(initial) ? initial : 'center');
    onOperationModeChanged(typeof operationMode !== 'undefined' ? operationMode : 'normal');
  });

  function getLastRev() {
    return lastRev;
  }

  function hasInFlightMutation() {
    return inFlightMutations > 0;
  }

  function getMutationEpoch() {
    return mutationEpoch;
  }

  window.V2 = {
    switchAppView,
    onOperationModeChanged,
    toggleTimerExpand,
    isCenterView,
    renderActiveView,
    ingestV2Data,
    getLastRev,
    hasInFlightMutation,
    getMutationEpoch,
    onTick,
    openAddEntryModal,
    openEditEntryModal,
    setEntryCategory,
    updateConflictWarning,
    stepInput,
    submitEntryModal,
    quickIncrementEntry,
    confirmCancelEntry,
    toggleCenterCheck,
    toggleForceKart,
    updatePassKartExtra,
    updatePassKartEnd,
    openPresetModal,
    applyPreset,
    confirmDailyReset,
    openPinSettings,
    closePinModal,
    submitPinModal,
    setManualMonitorTime,
    openRkTimerView,
    toggleDemoMode,
    hardReloadApp,
    openQrModal,
    setQrRole,
    copyQrUrl,
    openEventImportModal,
    closeEventImportModal,
    switchEventImportTab,
    handleEventFilesSelected,
    removeEventImportFile,
    runGeminiScheduleParse,
    copySchedulePrompt,
    loadEventImportFromJsonText,
    updateEventPreviewField,
    setEventPreviewChecks,
    addEventPreviewRow,
    removeEventPreviewRow,
    saveEventImportToSheet
  };
})();
