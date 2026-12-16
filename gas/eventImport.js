/**
 * サーキット受付・管制 統合システム v2 - 走行会スクショ／PDF自動読込（Gemini API）
 */

const GEMINI_MODELS = ['gemini-2.5-flash', 'gemini-2.0-flash'];

const SCHEDULE_EXTRACT_PROMPT = [
  'あなたはサーキット走行会のタイムスケジュール表を正確に読み取る専門アシスタントです。',
  '添付された画像またはPDF（複数枚の場合は午前・午後など全体をつなげて時系列順）から、イベント名とすべてのスケジュール枠を抽出して JSON で返してください。',
  '',
  '【厳守ルール】',
  '1. eventName: 画像内に大会名・走行会名・主催名があれば抽出。なければ空文字 ""。',
  '2. slots: 時系列順にすべての行を抽出する。',
  '   - group: クラス名・グループ名（例: "A", "初級", "グリップ中級", "ドリフト", "軽自動車", "ドラミ", "昼休み" など）。短く分かりやすく。',
  '   - session: 本数・区分（例: "1本目", "2本目", "予選", "決勝"）。記載がなくても同じ走行グループが複数回登場する場合は登場順に "1本目", "2本目"... を補完する。非走行枠の場合は "" でよい。',
  '   - start / end: 必ず24時間表記の "HH:MM"（例: "09:00", "13:15"）。',
  '     ※終了時刻が表に明記されていない場合（例: 「9:00〜 A枠(15分)」や開始時刻のみ記載）は、所要時間または次の枠の開始時刻から終了時刻を正確に計算して補完する。',
  '   - isRunning: 実際に参加者がコース走行する枠なら true。以下の非走行・休憩・進行項目は false にする：',
  '     ゲートオープン、入場、受付、車検、ドライバーズミーティング（ドラミ）、開会式、ブリーフィング、説明、昼休み、昼食、休憩、インターバル、片付け、回収、閉会式、表彰式、じゃんけん大会、集合写真、デモラン。',
  '     （※慣熟走行・先導走行・予選・決勝・フリー走行・タイムアタックは true）',
  '   - note: 補足メモや非走行理由（例: "非走行", "15分枠" 等）。不要なら ""。',
  '3. 時刻の読み間違い（例: 10:00 と 16:00、13:00 と 15:00）がないよう、前後の時系列の整合性を必ず確認すること。'
].join('\n');

const SCHEDULE_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    eventName: { type: 'STRING' },
    slots: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          group:     { type: 'STRING' },
          session:   { type: 'STRING' },
          start:     { type: 'STRING' },
          end:       { type: 'STRING' },
          isRunning: { type: 'BOOLEAN' },
          note:      { type: 'STRING' }
        },
        required: ['group', 'session', 'start', 'end', 'isRunning']
      }
    }
  },
  required: ['eventName', 'slots']
};

/**
 * Gemini API でスクショ／PDFからスケジュールを抽出
 */
function parseEventImagesWithGemini_(images) {
  const apiKey = getGeminiApiKey_();
  if (!apiKey) {
    return {
      ok: false,
      code: 'GEMINI_KEY_MISSING',
      error: 'Gemini APIキーが未設定です。スプレッドシートのメニュー「🏁 管制システム → ④ Gemini APIキーを設定」から登録してください。'
    };
  }

  if (!Array.isArray(images) || images.length === 0) {
    return { ok: false, error: '解析する画像またはPDFが選択されていません。' };
  }
  if (images.length > 5) {
    return { ok: false, error: '一度に解析できるファイルは最大5件までです。' };
  }

  const parts = [{ text: SCHEDULE_EXTRACT_PROMPT }];
  for (let i = 0; i < images.length; i++) {
    const img = images[i] || {};
    const mimeType = String(img.mimeType || 'image/jpeg').trim();
    const base64Data = String(img.data || '').replace(/^data:[^;]+;base64,/, '').trim();
    if (!base64Data) continue;
    parts.push({
      inline_data: {
        mime_type: mimeType,
        data: base64Data
      }
    });
  }
  if (parts.length < 2) {
    return { ok: false, error: '有効な画像データが見つかりませんでした。' };
  }

  const payload = {
    contents: [{ role: 'user', parts: parts }],
    generationConfig: {
      temperature: 0.1,
      responseMimeType: 'application/json',
      responseSchema: SCHEDULE_RESPONSE_SCHEMA
    }
  };

  let lastErr = '';
  for (let m = 0; m < GEMINI_MODELS.length; m++) {
    const model = GEMINI_MODELS[m];
    const endpoint = 'https://generativelanguage.googleapis.com/v1beta/models/' +
      encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(apiKey);

    try {
      const res = UrlFetchApp.fetch(endpoint, {
        method: 'post',
        contentType: 'application/json',
        payload: JSON.stringify(payload),
        muteHttpExceptions: true
      });
      const code = res.getResponseCode();
      const text = res.getContentText();

      if (code === 404 && m < GEMINI_MODELS.length - 1) {
        lastErr = 'Model ' + model + ' not available (404)';
        continue;
      }
      if (code < 200 || code >= 300) {
        let detail = '';
        try {
          const errJson = JSON.parse(text);
          detail = (errJson && errJson.error && errJson.error.message) ? errJson.error.message : text.slice(0, 200);
        } catch (e) {
          detail = text.slice(0, 200);
        }
        if (code === 429) {
          return { ok: false, error: 'Gemini API の利用上限（レート制限）に達しました。少し時間をおいて再試行するか、「JSON貼付」タブをご利用ください。(' + detail + ')' };
        }
        if (code === 400 || code === 403) {
          return { ok: false, error: 'Gemini APIキーまたはリクエストエラー (' + code + '): ' + detail };
        }
        lastErr = 'HTTP ' + code + ': ' + detail;
        continue;
      }

      const body = JSON.parse(text);
      const rawText = extractGeminiText_(body);
      if (!rawText) {
        lastErr = 'Gemini からの応答が空でした';
        continue;
      }

      const parsed = parseJsonLoose_(rawText);
      const normalized = normalizeParsedSchedule_(parsed);
      return {
        ok: true,
        model: model,
        eventName: normalized.eventName,
        slots: normalized.slots
      };
    } catch (err) {
      lastErr = String(err && err.message ? err.message : err);
    }
  }

  return { ok: false, error: 'Gemini API での解析に失敗しました: ' + lastErr };
}

function extractGeminiText_(body) {
  if (!body || !Array.isArray(body.candidates) || !body.candidates.length) return '';
  const cand = body.candidates[0];
  if (!cand || !cand.content || !Array.isArray(cand.content.parts)) return '';
  return cand.content.parts.map(p => p.text || '').join('\n').trim();
}

function parseJsonLoose_(raw) {
  const cleaned = String(raw || '').trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  return JSON.parse(cleaned);
}

function normalizeHHMM_(str) {
  const s = toHalfWidth_(str || '').replace(/：/g, ':').trim();
  const m = s.match(/(\d{1,2})\s*:\s*(\d{2})/);
  if (!m) return '';
  const h = parseInt(m[1], 10);
  const mi = parseInt(m[2], 10);
  if (isNaN(h) || isNaN(mi) || h < 0 || h > 23 || mi < 0 || mi > 59) return '';
  return String(h).padStart(2, '0') + ':' + String(mi).padStart(2, '0');
}

function normalizeParsedSchedule_(parsed) {
  const nonRunKw = ['ゲート', '入場', '受付', '車検', '開会', '説明', 'ドラミ', 'ブリーフィング', '準備', '休憩', '昼食', 'お昼', '昼休', '片付け', '回収', '閉会', '表彰', 'デモラン', '集合写真'];
  const eventName = String((parsed && parsed.eventName) || '').trim();
  const rawSlots = Array.isArray(parsed && parsed.slots) ? parsed.slots : [];
  const groupCounts = {};
  const out = [];

  for (let i = 0; i < rawSlots.length; i++) {
    const r = rawSlots[i] || {};
    const start = normalizeHHMM_(r.start);
    const end = normalizeHHMM_(r.end);
    if (!start || !end) continue;

    const group = String(r.group || '').trim() || 'A';
    let session = String(r.session || '').trim();
    const note = String(r.note || '').trim();
    const looksNonRun = nonRunKw.some(kw => group.indexOf(kw) !== -1 || session.indexOf(kw) !== -1 || note.indexOf(kw) !== -1);
    const isRunning = (typeof r.isRunning === 'boolean') ? (r.isRunning && !looksNonRun) : !looksNonRun;

    if (isRunning) {
      if (!session) {
        groupCounts[group] = (groupCounts[group] || 0) + 1;
        session = groupCounts[group] + '本目';
      } else if (/^\d+$/.test(session)) {
        session = session + '本目';
      }
    }

    out.push({
      group: group,
      session: session,
      start: start,
      end: end,
      isRunning: isRunning,
      note: note
    });
  }

  out.sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
  return { eventName: eventName, slots: out };
}

/**
 * 確認済みスケジュールを「走行会」シートへ反映（＋任意でプリセット保存）
 */
function saveEventScheduleToSheet_(ss, p) {
  const eventName = String(p.eventName || '').trim() || '走行会';
  const rawSlots = Array.isArray(p.slots) ? p.slots : [];
  const validSlots = [];

  for (let i = 0; i < rawSlots.length; i++) {
    const s = rawSlots[i] || {};
    const start = normalizeHHMM_(s.start);
    const end = normalizeHHMM_(s.end);
    if (!start || !end) continue;
    const group = String(s.group || '').trim() || 'A';
    let session = String(s.session || '').trim();
    if (/^\d+$/.test(session)) session = session + '本目';
    validSlots.push({ group: group, session: session || '1本目', start: start, end: end });
  }

  if (validSlots.length === 0) {
    throw new Error('反映する有効な走行枠が1件以上必要です（開始時刻・終了時刻を HH:MM 形式で入力してください）');
  }

  // 1. 「走行会」シートへ上書き
  let evSh = ss.getSheetByName(SH_EVENT);
  if (!evSh) evSh = ss.insertSheet(SH_EVENT);
  evSh.clearContents();

  const evRows = [
    ['イベント名', eventName, '', ''],
    ['グループ名', '本数', '開始時刻', '終了時刻']
  ];
  validSlots.forEach(s => evRows.push([s.group, s.session, s.start, s.end]));
  evSh.getRange(1, 1, evRows.length, 4).setValues(evRows);

  // 2. 希望があれば「走行会プリセット」へも保存（同名プリセットがあれば差し替え）
  let savedPresetName = '';
  if (p.saveAsPreset) {
    savedPresetName = String(p.presetName || eventName).trim() || eventName;
    let prSh = ss.getSheetByName(SH_PRESETS);
    if (!prSh) {
      prSh = ss.insertSheet(SH_PRESETS);
      prSh.getRange(1, 1, 1, PRESET_HEADERS.length).setValues([PRESET_HEADERS]);
      styleHeaderRow_(prSh, PRESET_HEADERS.length, '#1e3a8a', '#ffffff');
      prSh.setFrozenRows(1);
    }

    const existing = prSh.getLastRow() >= 2
      ? prSh.getRange(2, 1, prSh.getLastRow() - 1, PRESET_HEADERS.length).getValues()
      : [];
    const kept = existing.filter(r => String(r[0] || '').trim() !== savedPresetName);
    const added = validSlots.map(s => [savedPresetName, eventName, s.group, s.session, s.start, s.end]);
    const all = kept.concat(added);

    if (prSh.getLastRow() >= 2) {
      prSh.getRange(2, 1, prSh.getLastRow() - 1, PRESET_HEADERS.length).clearContent();
    }
    if (all.length > 0) {
      prSh.getRange(2, 1, all.length, PRESET_HEADERS.length).setValues(all);
    }
  }

  return {
    eventName: eventName,
    count: validSlots.length,
    savedPresetName: savedPresetName
  };
}
