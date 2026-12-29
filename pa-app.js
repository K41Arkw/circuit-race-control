/**
 * サーキット自動音声アナウンスシステム（Android 3.5mm PA接続専用）
 * - VOICEVOX:四国めたん（ノーマル）事前生成・アクセント調整済みMP3パック使用
 * - 一般営業: 受付ありのみ（レンタルカート単独は除外）
 *     1) 開始前アナウンス: 音声の実尺から逆算し「それでは、走行を開始します。」が開始時刻ジャストに終了
 *     2) 残り5分アナウンス: 終了5分前（終了時刻の読み上げ付き）
 *     3) 走行終了アナウンス: 終了時刻ジャスト
 * - 走行会: 非走行行を除外し、開始1分前 / 開始 / 終了1分前 / 終了のシンプル通知4点
 */
(function () {
  const KEYS = {
    gasUrl: 'kota_race_control_gas_url', // 管制アプリと共通設定を自動引き継ぎ
    mode: 'kota_pa_mode_v1',
    offset: 'kota_pa_offset_ms_v1',
    mergeKart: 'kota_pa_merge_kart_v1',
    rawSlots: 'kota_pa_raw_slots_v1',
    shifts: 'kota_pa_shifts_v1',
    skips: 'kota_pa_skips_v1',
    eventName: 'kota_pa_event_name_v1'
  };

  const DEFAULT_GAS_URL = 'https://script.google.com/macros/s/AKfycbytQkJVUbvZRZ4COga-OvOxA_eN1dQ_tyAREIpnJu2KsQZrxCZBueD8n29F5R7SA3AYSw/exec';
  const NON_RUN_KW = ['ゲート', '入場', '受付', '開会', '説明', 'ドラミ', 'ブリーフィング', '準備', '休憩', '昼食', 'お昼', '片付け', '回収', '閉会', '表彰'];
  const GAP_BODY_TO_ENDTIME_MS = 750;
  const GAP_ENDTIME_TO_CLOSING_MIN_MS = 600;
  const GAP_FALLBACK_PART_MS = 40;
  const START_LEAD_MS = 60000; // 必ず開始ちょうど1分前にアナウンス開始！
  const SYNC_INTERVAL_MS = 10000;

  let mode = 'normal'; // 'normal' | 'event'
  let gasUrl = '';
  let eventName = '';
  let mergeConsecutiveKart = true;
  let timeOffsetMs = 0;
  let isActivated = false;
  let isMuted = false;
  let isScreenLocked = false;
  let isSpeaking = false;
  let speakingLabel = '';
  let lastRev = '';
  let lastEventFp = '';
  let isSyncInProgress = false;

  let rawSlots = [];
  let displaySlots = [];
  let slotShifts = {}; // { slotKey: deltaMin }
  let skippedKeys = {}; // { slotKey: true }
  let firedCueIds = {}; // { cueId: true }

  let manifest = null;
  let audioCtx = null;
  let wakeLock = null;
  let keepAliveSource = null;
  let activeSources = [];
  const audioBufferCache = new Map();
  let lastTickSec = -1;
  let logs = [];

  // ===== ユーティリティ =====
  const $ = (id) => document.getElementById(id);
  const setTxt = (el, v) => { if (el && el.textContent !== v) el.textContent = v; };
  const setCls = (el, v) => { if (el && el.className !== v) el.className = v; };

  function getNow() { return new Date(Date.now() + timeOffsetMs); }
  function timeStrToMin(ts) {
    const [h = 0, m = 0] = String(ts || '00:00').split(':').map(v => parseInt(v, 10) || 0);
    return h * 60 + m;
  }
  function addMin(ts, delta) {
    const t = ((timeStrToMin(ts) + delta) % 1440 + 1440) % 1440;
    return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
  }
  function timeStrToDate(ts, base) {
    const [h = 0, m = 0, s = 0] = String(ts || '00:00').split(':').map(v => parseInt(v, 10) || 0);
    const d = new Date(base);
    d.setHours(h, m, s, 0);
    return d;
  }
  function fmtHMS(d) {
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
  }
  function fmtMMSS(ms) {
    const sec = Math.max(0, Math.ceil(ms / 1000));
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  function esc(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function formatSlotLabel(raw) {
    const s = String(raw || '').trim();
    if (!s || s === '受付なし') return s || '受付なし';
    if (s === '4輪' || s === '４輪') return '4輪スポーツ走行';
    if (s === 'なんでも') return 'なんでも走行';
    if (s === 'カート' || s === '持込カート' || s === '持ち込みカート' || s === 'レンタルカート') return 'カート走行';
    if (s === '貸切') return '貸切走行';
    if (s === 'MOSKIN' || s === 'Moskin' || s === 'モスキン') return 'モスキン走行';
    return s;
  }
  function addLog(msg) {
    const ts = fmtHMS(getNow());
    logs.unshift(`[${ts}] ${msg}`);
    if (logs.length > 30) logs.length = 30;
    const el = $('pa-log');
    if (el) el.innerHTML = logs.map(l => `<div>${esc(l)}</div>`).join('');
  }

  // ===== 音声パック読込・サンプル精度連結再生 =====
  async function loadManifest() {
    try {
      const r = await fetch('./pa-audio/manifest.json?_t=' + Date.now());
      manifest = await r.json();
      const count = Object.keys(manifest.clips || {}).length;
      setTxt($('audio-cache-status'), `音声パック準備完了（${manifest.speaker} / ${count}クリップ）`);
    } catch (err) {
      setTxt($('audio-cache-status'), '❌ 音声マニフェストの読込に失敗しました');
      addLog('音声パック読込エラー');
    }
  }

  async function ensureBuffer(key) {
    if (!audioCtx || !manifest || !manifest.clips[key]) return null;
    if (audioBufferCache.has(key)) return audioBufferCache.get(key);
    const file = manifest.clips[key].file;
    const ver = encodeURIComponent(manifest.version || '1.1');
    const resp = await fetch(`./pa-audio/${file}?v=${ver}`);
    const arr = await resp.arrayBuffer();
    const decoded = await audioCtx.decodeAudioData(arr);
    audioBufferCache.set(key, decoded);
    return decoded;
  }

  async function preloadCoreClips() {
    if (!manifest || !audioCtx) return;
    const core = [
      'chime', 'normal_start_20m', 'normal_start_var', 'normal_end_5m',
      'normal_end', 'closing_start', 'endtime_prefix',
      'event_start_1m', 'event_start', 'event_end_1m', 'event_end'
    ];
    for (const k of core) {
      try { await ensureBuffer(k); } catch (e) {}
    }
    addLog('基本アナウンス音声をメモリへプリロード完了');
  }

  function buildEndTimeClips(endHHMM) {
    const key = 'endtime_' + String(endHHMM || '').replace(':', '');
    if (manifest && manifest.clips[key]) {
      return [{ key, gapAfterMs: 0 }];
    }
    const [hStr, mStr] = String(endHHMM || '09:20').split(':');
    const hKey = 'h_' + String(parseInt(hStr, 10) || 9).padStart(2, '0');
    const mKey = 'm_' + String(parseInt(mStr, 10) || 0).padStart(2, '0');
    const seq = [{ key: 'endtime_prefix', gapAfterMs: GAP_FALLBACK_PART_MS }];
    if (manifest && manifest.clips[hKey]) seq.push({ key: hKey, gapAfterMs: GAP_FALLBACK_PART_MS });
    if (manifest && manifest.clips[mKey]) seq.push({ key: mKey, gapAfterMs: 0 });
    return seq;
  }

  function buildCueSequence(cueType, slot) {
    if (cueType === 'normal_start') {
      const durMin = Math.max(1, timeStrToMin(slot.end) - timeStrToMin(slot.start));
      const bodyKey = durMin === 20 ? 'normal_start_20m' : 'normal_start_var';
      const endClips = buildEndTimeClips(slot.end);
      const headSeq = [
        { key: 'chime', gapAfterMs: 0 },
        { key: bodyKey, gapAfterMs: GAP_BODY_TO_ENDTIME_MS },
        ...endClips
      ];
      // ★ 開始1分前(60秒前)から再生開始し、「それでは、走行を開始します。」が開始時刻ジャスト(60秒時点)に言い終わるよう直前の間を自動計算！
      const headMs = calcSequenceDurationMs(headSeq);
      const closingMs = calcSequenceDurationMs([{ key: 'closing_start', gapAfterMs: 0 }]);
      const dynamicClosingGap = Math.max(GAP_ENDTIME_TO_CLOSING_MIN_MS, START_LEAD_MS - headMs - closingMs);
      if (headSeq.length) headSeq[headSeq.length - 1].gapAfterMs = dynamicClosingGap;
      return [
        ...headSeq,
        { key: 'closing_start', gapAfterMs: 0 }
      ];
    }
    if (cueType === 'normal_5m') {
      const endClips = buildEndTimeClips(slot.end);
      return [
        { key: 'chime', gapAfterMs: 0 },
        { key: 'normal_end_5m', gapAfterMs: GAP_BODY_TO_ENDTIME_MS },
        ...endClips
      ];
    }
    if (cueType === 'normal_end') {
      return [{ key: 'chime', gapAfterMs: 0 }, { key: 'event_end', gapAfterMs: 0 }];
    }
    if (cueType === 'event_start_1m') return [{ key: 'chime', gapAfterMs: 0 }, { key: 'event_start_1m', gapAfterMs: 0 }];
    if (cueType === 'event_start')    return [{ key: 'chime', gapAfterMs: 0 }, { key: 'event_start', gapAfterMs: 0 }];
    if (cueType === 'event_end_1m')   return [{ key: 'chime', gapAfterMs: 0 }, { key: 'event_end_1m', gapAfterMs: 0 }];
    if (cueType === 'event_end')      return [{ key: 'chime', gapAfterMs: 0 }, { key: 'event_end', gapAfterMs: 0 }];
    return [];
  }

  function calcSequenceDurationMs(seq) {
    if (!manifest || !seq.length) return 45000;
    let total = 0;
    for (const item of seq) {
      const meta = manifest.clips[item.key];
      const buf = audioBufferCache.get(item.key);
      const dur = buf ? Math.round(buf.duration * 1000) : (meta ? meta.durationMs : 1500);
      total += dur + (item.gapAfterMs || 0);
    }
    return total;
  }

  function stopCurrentPlayback() {
    activeSources.forEach(src => { try { src.stop(); } catch (e) {} });
    activeSources = [];
    isSpeaking = false;
    speakingLabel = '';
    updateNextCard(getNow());
  }

  async function playSequence(seq, label) {
    if (isMuted) {
      addLog(`ミュート中のためスキップ: ${label}`);
      return;
    }
    if (!audioCtx) {
      addLog(`未起動のため再生不可（画面上部をタップしてください）: ${label}`);
      return;
    }
    try {
      if (audioCtx.state === 'suspended') await audioCtx.resume();
    } catch (e) {}

    stopCurrentPlayback();
    isSpeaking = true;
    speakingLabel = label;
    updateNextCard(getNow());
    addLog(`▶ 再生開始: ${label}`);

    const buffers = [];
    for (const item of seq) {
      const buf = await ensureBuffer(item.key);
      if (buf) buffers.push({ buf, gapAfterMs: item.gapAfterMs || 0 });
    }
    if (!buffers.length || isMuted) {
      isSpeaking = false;
      speakingLabel = '';
      updateNextCard(getNow());
      return;
    }

    let cursor = audioCtx.currentTime + 0.04;
    const sources = [];
    for (const b of buffers) {
      const src = audioCtx.createBufferSource();
      src.buffer = b.buf;
      src.connect(audioCtx.destination);
      src.start(cursor);
      sources.push(src);
      cursor += b.buf.duration + (b.gapAfterMs / 1000);
    }
    activeSources = sources;

    const lastSrc = sources[sources.length - 1];
    lastSrc.onended = () => {
      if (activeSources === sources) {
        activeSources = [];
        isSpeaking = false;
        speakingLabel = '';
        addLog(`✅ 再生完了: ${label}`);
        updateNextCard(getNow());
      }
    };
  }

  // ===== Android 3.5mm オーディオ起動 ＆ スリープ防止 =====
  function startSilentKeepAlive() {
    if (!audioCtx || keepAliveSource) return;
    try {
      // 1秒の完全無音バッファをループ再生し、Androidの省電力による3.5mm出力スリープ・ポップノイズを防止
      const buf = audioCtx.createBuffer(1, audioCtx.sampleRate, audioCtx.sampleRate);
      const src = audioCtx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.connect(audioCtx.destination);
      src.start();
      keepAliveSource = src;
    } catch (e) {}
  }

  async function requestWakeLockSafe() {
    if (!('wakeLock' in navigator)) return;
    try {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } catch (e) {}
  }

  async function activateAudioSystem() {
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') await audioCtx.resume();
      startSilentKeepAlive();
      await requestWakeLockSafe();
      isActivated = true;
      $('activate-banner').classList.add('hidden');
      const pill = $('audio-state-pill');
      setTxt(pill, '稼働中');
      setCls(pill, 'pill pill-green');
      await preloadCoreClips();
      // 起動確認の短いチャイムを1回鳴らす
      if (!isMuted) {
        await playSequence([{ key: 'chime', gapAfterMs: 0 }], '起動確認チャイム');
      }
    } catch (err) {
      addLog('起動エラー: ' + err.message);
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && isActivated) {
      if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
      if (!wakeLock) requestWakeLockSafe();
    }
  });

  // ===== スロット整形（一般営業：受付ありのみ＆レンタルカート単独除外 / 連続カート結合） =====
  const isNonRunningEventSlot = (s) => NON_RUN_KW.some(kw => String(s.group || '').includes(kw) || String(s.session || '').includes(kw));
  const isKartMergeTarget = (s) => { const t = String(s.session || '').trim(); return t === 'カート' || t.includes('持込'); };

  function isSlotEligibleForPA(slot) {
    const ses = String(slot.session || '').trim();
    if (!ses || ses === '受付なし') return false;
    if (mode === 'normal') {
      // レンタルカート単独の枠は鳴らさない
      if (ses === 'レンタルカート') return false;
      return true;
    }
    return !isNonRunningEventSlot(slot);
  }

  function formatMergedGroup(firstG, lastG) {
    const f = String(firstG || '').trim(), l = String(lastG || '').trim();
    if (!f || f === l) return f || l;
    const mF = f.match(/^(午前|午後)(.+)$/), mL = l.match(/^(午前|午後)(.+)$/);
    if (mF && mL && mF[1] === mL[1]) return `${mF[1]}${mF[2]}〜${mL[2]}`;
    return `${f}〜${l}`;
  }

  function rebuildDisplaySlots() {
    const normalized = (rawSlots || []).map(item => {
      const start = String(item.start || '').padStart(5, '0');
      const end = String(item.end || '').padStart(5, '0');
      const session = String(item.session || item.type || '受付なし').trim();
      const group = String(item.group || item.name || '').trim();
      return {
        origStart: start, origEnd: end, start, end,
        group, session,
        count: Number(item.count || 0),
        rk1: Number(item.rk1 || 0),
        rk2: Number(item.rk2 || 0)
      };
    }).filter(x => x.start && x.end && isSlotEligibleForPA(x))
      .sort((a, b) => timeStrToMin(a.start) - timeStrToMin(b.start));

    let list = normalized;
    if (mode === 'normal' && mergeConsecutiveKart && normalized.length > 1) {
      const merged = [];
      for (const item of normalized) {
        const prev = merged[merged.length - 1];
        if (prev && isKartMergeTarget(prev) && isKartMergeTarget(item)) {
          const gap = timeStrToMin(item.start) - timeStrToMin(prev.end);
          if (gap >= 0 && gap <= 15) {
            prev.group = formatMergedGroup(prev.firstGroup || prev.group, item.group);
            prev.firstGroup = prev.firstGroup || prev.group;
            prev.end = item.end;
            prev.origEnd = item.origEnd;
            prev.mergedCount = (prev.mergedCount || 1) + 1;
            continue;
          }
        }
        merged.push({ ...item, mergedCount: 1 });
      }
      list = merged;
    }

    displaySlots = list.map(s => {
      const key = `${mode}_${s.origStart}_${s.origEnd}`;
      const delta = Number(slotShifts[key] || 0);
      return {
        ...s,
        key,
        shiftMin: delta,
        start: addMin(s.origStart, delta),
        end: addMin(s.origEnd, delta),
        skipped: Boolean(skippedKeys[key])
      };
    });

    markPastCuesAsFired();
    renderScheduleList();
    updateShiftBadges();
    updateNextCard(getNow());
    preloadEndTimesForToday();
  }

  async function preloadEndTimesForToday() {
    if (!audioCtx || !manifest) return;
    for (const s of displaySlots) {
      const clips = buildEndTimeClips(s.end);
      for (const c of clips) {
        try { await ensureBuffer(c.key); } catch (e) {}
      }
    }
  }

  // ===== 放送キュー生成（開始前アナウンスは実尺逆算で開始ジャスト終了！） =====
  function getCuesForSlot(slot, now) {
    const startMs = timeStrToDate(slot.start, now).getTime();
    const endMs = timeStrToDate(slot.end, now).getTime();
    if (mode === 'normal') {
      const startSeq = buildCueSequence('normal_start', slot);
      const startDurMs = calcSequenceDurationMs(startSeq);
      const startFireMs = startMs - Math.max(START_LEAD_MS, startDurMs); // ★ 必ず開始1分前ジャストから開始（60秒ジャストで終了）
      const closingGapSec = startSeq.length >= 2 ? ((startSeq[startSeq.length - 2].gapAfterMs || 0) / 1000).toFixed(1) : '0.0';
      const rem5Seq = buildCueSequence('normal_5m', slot);
      const endSeq = buildCueSequence('normal_end', slot);
      return [
        {
          id: `${slot.key}_start_${slot.start}_${slot.end}`,
          type: 'normal_start',
          slot,
          fireAtMs: startFireMs,
          targetFinishMs: startMs,
          durationMs: startDurMs,
          seq: startSeq,
          shortLabel: `開始1分前(${fmtHMS(new Date(startFireMs))})`,
          title: `${slot.group}【${formatSlotLabel(slot.session)}】開始1分前アナウンス`,
          sub: `1分前ジャスト開始→終了時刻「${slot.end}」→間${closingGapSec}秒→${slot.start}ジャストに「それでは、走行を開始します。」終了`
        },
        {
          id: `${slot.key}_5m_${slot.end}`,
          type: 'normal_5m',
          slot,
          fireAtMs: endMs - 300000,
          durationMs: calcSequenceDurationMs(rem5Seq),
          seq: rem5Seq,
          shortLabel: `残り5分(${fmtHMS(new Date(endMs - 300000))})`,
          title: `${slot.group}【${formatSlotLabel(slot.session)}】残り5分アナウンス`,
          sub: `終了5分前案内＋終了時刻「${slot.end}」読み上げ`
        },
        {
          id: `${slot.key}_end_${slot.end}`,
          type: 'normal_end',
          slot,
          fireAtMs: endMs,
          durationMs: calcSequenceDurationMs(endSeq),
          seq: endSeq,
          shortLabel: `終了(${slot.end}:00)`,
          title: `${slot.group}【${formatSlotLabel(slot.session)}】走行終了アナウンス`,
          sub: `終了時刻ジャストに「走行終了です。」`
        }
      ];
    } else {
      const s1 = buildCueSequence('event_start_1m', slot);
      const s0 = buildCueSequence('event_start', slot);
      const e1 = buildCueSequence('event_end_1m', slot);
      const e0 = buildCueSequence('event_end', slot);
      return [
        { id: `${slot.key}_es1_${slot.start}`, type: 'event_start_1m', slot, fireAtMs: startMs - 60000, seq: s1, shortLabel: `開始1分前`, title: `${slot.group} ${slot.session} 開始1分前`, sub: '走行開始、1分前です。' },
        { id: `${slot.key}_es0_${slot.start}`, type: 'event_start',    slot, fireAtMs: startMs,         seq: s0, shortLabel: `開始`,      title: `${slot.group} ${slot.session} 走行開始`,   sub: '走行開始です。' },
        { id: `${slot.key}_ee1_${slot.end}`,   type: 'event_end_1m',   slot, fireAtMs: endMs - 60000,   seq: e1, shortLabel: `終了1分前`, title: `${slot.group} ${slot.session} 終了1分前`, sub: '走行終了、1分前です。' },
        { id: `${slot.key}_ee0_${slot.end}`,   type: 'event_end',      slot, fireAtMs: endMs,           seq: e0, shortLabel: `終了`,      title: `${slot.group} ${slot.session} 走行終了`,   sub: '走行終了です。' }
      ];
    }
  }

  function getAllScheduledCues(now) {
    const out = [];
    for (const s of displaySlots) {
      if (s.skipped) continue;
      out.push(...getCuesForSlot(s, now));
    }
    return out.sort((a, b) => a.fireAtMs - b.fireAtMs);
  }

  function markPastCuesAsFired() {
    const now = getNow();
    const nowMs = now.getTime();
    for (const s of displaySlots) {
      for (const c of getCuesForSlot(s, now)) {
        if (nowMs > c.fireAtMs + 2500) firedCueIds[c.id] = true;
      }
    }
  }

  function checkAndFireCues(now) {
    const nowMs = now.getTime();
    const cues = getAllScheduledCues(now);
    for (const cue of cues) {
      if (firedCueIds[cue.id]) continue;
      const diff = nowMs - cue.fireAtMs;
      if (diff >= 0 && diff < 3500) {
        firedCueIds[cue.id] = true;
        playSequence(cue.seq, cue.title);
        renderScheduleList();
        break;
      }
    }
  }

  // ===== 毎秒タイマー ＆ 画面更新 =====
  function tick(force = false) {
    const now = getNow();
    const modal = $('settings-modal');
    if (modal && !modal.classList.contains('hidden')) {
      setTxt($('modal-clock'), `${fmtHMS(now)}.${Math.floor(now.getMilliseconds() / 100)}`);
    }

    // キュー発火は250ms精度でチェック（開始時刻ジャスト終了の精度を高める）
    checkAndFireCues(now);

    const curSec = Math.floor(now.getTime() / 1000);
    if (!force && curSec === lastTickSec) return;
    lastTickSec = curSec;

    setTxt($('clock-display'), fmtHMS(now));
    const secStr = (timeOffsetMs / 1000).toFixed(1);
    setTxt($('offset-pill'), `${timeOffsetMs >= 0 ? '+' : ''}${secStr}s`);
    updateNextCard(now);
  }

  function updateNextCard(now) {
    const card = $('next-card');
    const lbl = $('next-status-label');
    const fireEl = $('next-fire-time');
    const titleEl = $('next-cue-title');
    const subEl = $('next-cue-sub');
    const cdEl = $('next-countdown');

    if (isMuted) {
      setCls(card, 'card next-box muted');
      setTxt(lbl, '🔇 ミュート中（自動放送停止）');
      setCls(lbl, 'pill pill-red');
    } else if (isSpeaking) {
      setCls(card, 'card next-box speaking');
      setTxt(lbl, '🔊 放送中');
      setCls(lbl, 'pill pill-green');
      setTxt(fireEl, 'ON AIR');
      setTxt(titleEl, speakingLabel);
      setTxt(subEl, '3.5mm オーディオ出力中（ミュートで即時停止）');
      setTxt(cdEl, '再生中');
      return;
    } else {
      setCls(card, 'card next-box');
      setTxt(lbl, '次の自動放送');
      setCls(lbl, 'pill pill-blue');
    }

    const nowMs = now.getTime();
    const upcoming = getAllScheduledCues(now).find(c => !firedCueIds[c.id] && c.fireAtMs >= nowMs - 1000);
    if (!upcoming) {
      setTxt(fireEl, '--:--:--');
      setTxt(titleEl, displaySlots.length ? '本日の予定アナウンスはすべて終了しました' : '放送対象の枠がありません');
      setTxt(subEl, mode === 'normal' ? '受付あり（レンタルカート単独以外）の枠が入ると自動予約されます' : '走行会シートの走行枠が自動予約されます');
      setTxt(cdEl, '--:--');
      return;
    }

    const remain = Math.max(0, upcoming.fireAtMs - nowMs);
    setTxt(fireEl, fmtHMS(new Date(upcoming.fireAtMs)));
    setTxt(titleEl, upcoming.title);
    setTxt(subEl, upcoming.sub);
    setTxt(cdEl, fmtMMSS(remain));
  }

  function renderScheduleList() {
    const el = $('slot-list');
    if (!el) return;
    setTxt($('rule-summary'), mode === 'normal'
      ? '一般営業：受付ありのみ（レンタルカート単独は除外） / 開始ジャスト終了＋残り5分＋終了'
      : `走行会${eventName ? `（${eventName}）` : ''}：開始1分前・開始・終了1分前・終了の4点通知`);

    if (!displaySlots.length) {
      el.innerHTML = `<div class="inset" style="text-align:center;color:var(--muted);font-size:13px;padding:18px;">現在、自動放送の対象枠はありません</div>`;
      return;
    }

    const now = getNow();
    const nowMs = now.getTime();
    const activeIdx = displaySlots.findIndex(s => nowMs < timeStrToDate(s.end, now).getTime());

    el.innerHTML = displaySlots.map((s, idx) => {
      const cues = getCuesForSlot(s, now);
      const isActive = idx === activeIdx;
      const shiftTag = s.shiftMin !== 0
        ? `<span class="pill pill-amber">${s.shiftMin > 0 ? `${s.shiftMin}分遅れ` : `${Math.abs(s.shiftMin)}分早め`}</span>`
        : '';
      const cuesHtml = cues.map(c => {
        const done = Boolean(firedCueIds[c.id]);
        return `<span class="cue-tag mono ${done ? 'done' : ''}">${esc(c.shortLabel)}</span>`;
      }).join('');
      return `
        <div class="slot-item ${isActive ? 'active' : ''} ${s.skipped ? 'skipped' : ''}">
          <div class="row">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <span class="slot-time mono">${esc(s.start)} 〜 ${esc(s.end)}</span>
              <span class="pill">${esc(s.group)}</span>
              <span class="pill pill-blue">${esc(formatSlotLabel(s.session))}</span>
              ${shiftTag}
            </div>
            <button onclick="PA.toggleSlotSkip('${esc(s.key)}')" class="btn btn-sm ${s.skipped ? '' : 'btn-green'}">
              ${s.skipped ? 'スキップ中' : '放送ON'}
            </button>
          </div>
          <div class="cue-tags">${cuesHtml}</div>
        </div>`;
    }).join('');
  }

  // ===== 手動操作（ミュート・時間ずらしのみ） =====
  function toggleMute() {
    isMuted = !isMuted;
    if (isMuted) stopCurrentPlayback();
    const btn = $('mute-btn');
    if (isMuted) {
      setTxt(btn, '🔇 ミュート中（タップで自動放送を再開）');
      setCls(btn, 'btn btn-red');
      addLog('ミュートON（自動放送を一時停止）');
    } else {
      setTxt(btn, '🔊 自動放送 ON（タップでミュート）');
      setCls(btn, 'btn btn-green');
      addLog('ミュート解除（自動放送を再開）');
    }
    updateNextCard(getNow());
  }

  function saveShifts() {
    localStorage.setItem(KEYS.shifts, JSON.stringify(slotShifts));
    rebuildDisplaySlots();
  }

  function getCurrentOrNextSlot() {
    const now = getNow();
    const nowMs = now.getTime();
    return displaySlots.find(s => !s.skipped && nowMs < timeStrToDate(s.end, now).getTime()) || displaySlots[0] || null;
  }

  function shiftCurrent(deltaMin) {
    const target = getCurrentOrNextSlot();
    if (!target) return;
    slotShifts[target.key] = Number(slotShifts[target.key] || 0) + deltaMin;
    addLog(`${target.group} を ${deltaMin > 0 ? '1分遅らせました' : '1分早めました'}（計 ${slotShifts[target.key] >= 0 ? '+' : ''}${slotShifts[target.key]}分）`);
    saveShifts();
  }

  function shiftAll(deltaMin) {
    const now = getNow();
    const nowMs = now.getTime();
    const targets = displaySlots.filter(s => nowMs < timeStrToDate(s.end, now).getTime());
    if (!targets.length) return;
    targets.forEach(s => { slotShifts[s.key] = Number(slotShifts[s.key] || 0) + deltaMin; });
    addLog(`以降の全${targets.length}枠を ${deltaMin > 0 ? '1分遅らせました' : '1分早めました'}`);
    saveShifts();
  }

  function resetShifts() {
    slotShifts = {};
    firedCueIds = {};
    addLog('時間ずらしをリセットしました');
    saveShifts();
  }

  function updateShiftBadges() {
    const cur = getCurrentOrNextSlot();
    const curShift = cur ? cur.shiftMin : 0;
    const fmt = (d) => d === 0 ? 'ずらしなし' : (d > 0 ? `${d}分遅らせ中` : `${Math.abs(d)}分早め中`);
    setTxt($('current-shift-badge'), cur ? `${cur.group}: ${fmt(curShift)}` : '対象枠なし');
    const anyShift = displaySlots.some(s => s.shiftMin !== 0);
    setCls($('reset-shift-btn'), anyShift ? 'btn btn-sm pill-amber' : 'btn btn-sm');
  }

  function toggleSlotSkip(key) {
    if (skippedKeys[key]) delete skippedKeys[key];
    else skippedKeys[key] = true;
    localStorage.setItem(KEYS.skips, JSON.stringify(skippedKeys));
    rebuildDisplaySlots();
  }

  function toggleScreenLock() {
    isScreenLocked = !isScreenLocked;
    const btn = $('lock-btn');
    setTxt(btn, isScreenLocked ? '🔒 ロック中' : '🔓 操作可');
    setCls(btn, isScreenLocked ? 'btn btn-sm pill-amber' : 'btn btn-sm');
    ['mode-controls', 'shift-card', 'slot-list'].forEach(id => {
      const el = $(id);
      if (el) el.classList.toggle('locked-controls', isScreenLocked);
    });
  }

  function setMode(nextMode) {
    if (nextMode !== 'normal' && nextMode !== 'event') return;
    mode = nextMode;
    localStorage.setItem(KEYS.mode, mode);
    lastRev = '';
    lastEventFp = '';
    updateModeUI();
    syncNow(true);
  }

  function updateModeUI() {
    const isEv = mode === 'event';
    setCls($('mode-normal-btn'), isEv ? 'btn btn-sm' : 'btn btn-sm btn-primary');
    $('mode-normal-btn').style.background = isEv ? 'transparent' : '';
    $('mode-normal-btn').style.borderColor = isEv ? 'transparent' : '';
    setCls($('mode-event-btn'), isEv ? 'btn btn-sm btn-primary' : 'btn btn-sm');
    $('mode-event-btn').style.background = isEv ? '' : 'transparent';
    $('mode-event-btn').style.borderColor = isEv ? '' : 'transparent';
  }

  // ===== GAS 読み取り専用自動同期 =====
  async function syncNow(isManual = false) {
    if (!gasUrl || (isSyncInProgress && !isManual)) return;
    isSyncInProgress = true;
    if (isManual) setTxt($('sync-badge'), '同期中...');
    try {
      let q = `${gasUrl}${gasUrl.includes('?') ? '&' : '?'}mode=${encodeURIComponent(mode)}`;
      if (!isManual && mode === 'normal' && lastRev) q += `&sinceRev=${encodeURIComponent(lastRev)}`;
      if (isManual) q += '&nocache=1';
      q += `&_t=${Date.now()}`;

      const resp = await fetch(q, { method: 'GET', redirect: 'follow' });
      const data = JSON.parse((await resp.text()).trim());
      if (data && data.unchanged) {
        setTxt($('sync-badge'), `同期済 ${fmtHMS(getNow()).slice(0, 5)}`);
        return;
      }
      if (!data || !Array.isArray(data.slots)) throw new Error('Invalid response');

      if (mode === 'normal' && data.rev) lastRev = String(data.rev);
      if (mode === 'event') {
        const fp = JSON.stringify({ e: data.eventName || '', s: data.slots });
        if (!isManual && fp === lastEventFp) {
          setTxt($('sync-badge'), `同期済 ${fmtHMS(getNow()).slice(0, 5)}`);
          return;
        }
        lastEventFp = fp;
        eventName = data.eventName || '';
        localStorage.setItem(KEYS.eventName, eventName);
      }

      rawSlots = data.slots;
      localStorage.setItem(KEYS.rawSlots, JSON.stringify(rawSlots));
      rebuildDisplaySlots();
      setTxt($('sync-badge'), `同期済 ${fmtHMS(getNow()).slice(0, 5)} (${displaySlots.length}枠)`);
    } catch (err) {
      setTxt($('sync-badge'), '⚠️ オフライン維持中');
    } finally {
      isSyncInProgress = false;
    }
  }

  // ===== 設定モーダル ＆ テスト再生 =====
  function openSettings() {
    $('gas-url-input').value = gasUrl;
    $('merge-kart-chk').checked = mergeConsecutiveKart;
    $('settings-modal').classList.remove('hidden');
    tick(true);
  }
  function closeSettings() { $('settings-modal').classList.add('hidden'); }
  function saveGasUrlAndSync() {
    gasUrl = ($('gas-url-input').value || '').trim();
    localStorage.setItem(KEYS.gasUrl, gasUrl);
    lastRev = '';
    syncNow(true);
    closeSettings();
  }
  function setMergeKart(v) {
    mergeConsecutiveKart = Boolean(v);
    localStorage.setItem(KEYS.mergeKart, String(mergeConsecutiveKart));
    rebuildDisplaySlots();
  }
  function adjustOffset(ms) {
    timeOffsetMs += ms;
    localStorage.setItem(KEYS.offset, String(timeOffsetMs));
    markPastCuesAsFired();
    tick(true);
  }
  function resetOffset() {
    timeOffsetMs = 0;
    localStorage.setItem(KEYS.offset, '0');
    markPastCuesAsFired();
    tick(true);
  }
  function syncZeroSec() {
    const n = new Date();
    const ms = n.getSeconds() * 1000 + n.getMilliseconds();
    timeOffsetMs = ms > 30000 ? (60000 - ms) : -ms;
    localStorage.setItem(KEYS.offset, String(timeOffsetMs));
    markPastCuesAsFired();
    tick(true);
  }

  async function testPlay(kind) {
    if (kind === 'stop') { stopCurrentPlayback(); return; }
    if (!isActivated) await activateAudioSystem();
    const prevMute = isMuted;
    if (isMuted) isMuted = false;
    if (kind === 'chime') {
      await playSequence([{ key: 'chime', gapAfterMs: 0 }], 'テスト：チャイム');
    } else if (kind === 'normal_start') {
      await playSequence(buildCueSequence('normal_start', { start: '09:00', end: '09:20' }), 'テスト：一般営業 開始前(9:20終了)');
    } else if (kind === 'normal_5m') {
      await playSequence(buildCueSequence('normal_5m', { start: '10:40', end: '11:00' }), 'テスト：一般営業 残り5分(11:00終了)');
    } else if (kind === 'normal_end') {
      await playSequence(buildCueSequence('normal_end', { start: '09:00', end: '09:20' }), 'テスト：一般営業 走行終了');
    } else if (kind === 'event_s1') {
      await playSequence(buildCueSequence('event_start_1m', { start: '09:00', end: '09:15' }), 'テスト：走行会 開始1分前');
    }
    if (prevMute) isMuted = true;
  }

  // ===== 初期化 =====
  window.addEventListener('DOMContentLoaded', async () => {
    const params = new URLSearchParams(window.location.search);
    const paramGas = params.get('gas');
    if (paramGas && /^https:\/\/script\.google\.com\/macros\/s\//.test(paramGas.trim())) {
      localStorage.setItem(KEYS.gasUrl, paramGas.trim());
    }
    gasUrl = localStorage.getItem(KEYS.gasUrl) || DEFAULT_GAS_URL;
    const savedMode = localStorage.getItem(KEYS.mode);
    if (savedMode === 'normal' || savedMode === 'event') mode = savedMode;
    timeOffsetMs = Number(localStorage.getItem(KEYS.offset) || 0) || 0;
    const savedMerge = localStorage.getItem(KEYS.mergeKart);
    if (savedMerge !== null) mergeConsecutiveKart = savedMerge === 'true';
    eventName = localStorage.getItem(KEYS.eventName) || '';
    try { rawSlots = JSON.parse(localStorage.getItem(KEYS.rawSlots) || '[]') || []; } catch (e) {}
    try { slotShifts = JSON.parse(localStorage.getItem(KEYS.shifts) || '{}') || {}; } catch (e) {}
    try { skippedKeys = JSON.parse(localStorage.getItem(KEYS.skips) || '{}') || {}; } catch (e) {}

    updateModeUI();
    await loadManifest();
    rebuildDisplaySlots();

    setInterval(() => tick(false), 250);
    tick(true);

    syncNow(true);
    setInterval(() => syncNow(false), SYNC_INTERVAL_MS);

    // オフライン再生用 Service Worker 登録（PWA時）
    if ('serviceWorker' in navigator && /^https?:/.test(window.location.protocol) && !window.Capacitor) {
      navigator.serviceWorker.register('./pa-sw.js').catch(() => {});
    }
  });

  window.PA = {
    activateAudioSystem,
    toggleMute,
    toggleScreenLock,
    setMode,
    shiftCurrent,
    shiftAll,
    resetShifts,
    toggleSlotSkip,
    syncNow,
    openSettings,
    closeSettings,
    saveGasUrlAndSync,
    setMergeKart,
    adjustOffset,
    resetOffset,
    syncZeroSec,
    testPlay
  };
})();
