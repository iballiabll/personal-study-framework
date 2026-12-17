/**
 * 背词记录接口 v1（window.IballVocabRecite）。
 *
 * 供词汇库页面等同一站点内的页面读写“这个词我背过没有”：
 *   getSnapshot()                   整份快照 { version, updatedAt, records, history }
 *   getRecords(deck?)               记录数组，可按词库过滤
 *   getRecord(deck, word)           单条记录或 null
 *   summary(deck?)                  各状态计数，用于进度条
 *   daily(deck?, { days })          每日学习情况：今日新学 / 复习、连续天数、近 N 天
 *   record({ deck, word, status })  记一次（已会（斩）/ 模糊 / 不认识 / 反复不会）
 *   remove(deck, word)              删除一条
 *   clear(deck?)                    清空某个词库或全部
 *   exportJson() / importJson()     备份与合并导入
 *   subscribe(listener)             订阅变更，返回取消订阅函数
 *
 * Local-only progress stored by the browser.
 */
(function () {
  "use strict";

  const STORAGE_KEY = "iball_vocab_recite_v1";
  const HISTORY_LIMIT = 500;
  // known 就是词卡上的「斩」：这个词已经会了，之后不再进每日任务。
  const STATUSES = { known: "已会", fuzzy: "模糊", unknown: "不认识", repeated: "反复不会" };
  const STATUS_BADGES = { ...STATUSES, known: "已斩" };
  const STATUS_KEYS = Object.keys(STATUSES);

  const listeners = new Set();
  let memory = null;
  let memoryRaw = null;

  function emptyState() {
    return { version: 1, updatedAt: "", records: {}, history: [], stars: {} };
  }

  function normalizeKey(value) {
    return String(value || "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, " ");
  }

  function recordId(deck, word) {
    return `${deck || "unknown"}::${normalizeKey(word)}`;
  }

  function sanitizeState(raw) {
    const state = emptyState();
    if (!raw || typeof raw !== "object") {
      return state;
    }
    state.updatedAt = typeof raw.updatedAt === "string" ? raw.updatedAt : "";
    if (raw.stars && typeof raw.stars === "object") state.stars = { ...raw.stars };
    if (raw.records && typeof raw.records === "object") {
      for (const value of Object.values(raw.records)) {
        if (!value || typeof value !== "object" || !value.word) {
          continue;
        }
        const status = STATUS_KEYS.includes(value.status) ? value.status : "fuzzy";
        const id = recordId(value.deck, value.word);
        const entry = {
          deck: String(value.deck || "unknown"),
          word: String(value.word),
          status,
          reviews: Number(value.reviews) || 1,
          firstAt: value.firstAt || value.lastAt || "",
          lastAt: value.lastAt || value.firstAt || "",
          source: value.source ? String(value.source) : "",
        };
        if (value.streak) entry.streak = Number(value.streak);
        if (typeof value.studyDays === "string") {
          rememberStudyDays(entry, splitStudyDays(value));
        }
        if (typeof value.knownStudyDays === "string") {
          rememberKnownStudyDays(entry, value.knownStudyDays.split(","));
        }
        rememberDifficulty(entry, value);
        state.records[id] = entry;
      }
    }
    if (Array.isArray(raw.history)) {
      state.history = raw.history.filter(
        (item) => item && item.word && STATUS_KEYS.includes(item.status),
      );
      for (const item of state.history) {
        const entry = state.records[recordId(item.deck, item.word)];
        if (entry) rememberDifficulty(entry, null, item.status, item.at);
      }
      trimHistory(state);
    }
    return state;
  }

  /**
   * 每次读都比对一遍底层的原始字符串：换账号、云端回写、另一个标签页
   * 写入之后这里都会自然失效，不会拿着旧账号的缓存算每日进度。
   */
  function readState() {
    let text = null;
    try {
      text = window.localStorage.getItem(STORAGE_KEY);
    } catch {
      text = null;
    }
    if (memory && text === memoryRaw) {
      return memory;
    }
    memoryRaw = text;
    let raw = null;
    try {
      raw = text ? JSON.parse(text) : null;
    } catch {
      raw = null;
    }
    memory = sanitizeState(raw);
    return memory;
  }

  function writeState(state) {
    const text = JSON.stringify(state);
    try {
      window.localStorage.setItem(STORAGE_KEY, text);
      if (window.localStorage.getItem(STORAGE_KEY) !== text) return false;
    } catch {
      return false;
    }
    memory = state;
    memoryRaw = text;
    return true;
  }

  function changeState(edit) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const state = sanitizeState(readState());
      const result = edit(state);
      if (!result) return null;
      if (writeState(state)) {
        emit();
        return result;
      }
    }
    return null;
  }

  function emit() {
    const snapshot = getSnapshot();
    for (const listener of [...listeners]) {
      try {
        listener(snapshot);
      } catch (error) {
        console.warn("[iball] 背词记录订阅回调出错", error);
      }
    }
    try {
      window.dispatchEvent(
        new CustomEvent("iball:vocab-recite", { detail: snapshot }),
      );
    } catch {
      // 老浏览器不支持 CustomEvent 时忽略。
    }
  }

  function getSnapshot() {
    const state = readState();
    return {
      version: state.version,
      stars: { ...state.stars },
      updatedAt: state.updatedAt,
      records: Object.values(state.records).map((item) => ({ ...item })),
      history: state.history.map((item) => ({ ...item })),
    };
  }

  function getRecords(deck) {
    const state = readState();
    return Object.values(state.records)
      .filter((item) => !deck || item.deck === deck)
      .map((item) => ({ ...item }));
  }

  function getRecord(deck, word) {
    const state = readState();
    const item = state.records[recordId(deck, word)];
    return item ? { ...item } : null;
  }

  function summary(deck) {
    const totals = { total: 0, known: 0, fuzzy: 0, unknown: 0, repeated: 0, reviews: 0 };
    for (const item of Object.values(readState().records)) {
      if (deck && item.deck !== deck) {
        continue;
      }
      totals.total += 1;
      totals.reviews += item.reviews || 0;
      if (totals[item.status] !== undefined) {
        totals[item.status] += 1;
      }
    }
    return totals;
  }

  function localDayKey(value) {
    if (!value) return "";
    if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) {
      return "";
    }
    const pad = (number) => String(number).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }

  function splitStudyDays(record) {
    return typeof record?.studyDays === "string" ? record.studyDays.split(",") : [];
  }

  function rememberStudyDays(record, days) {
    const first = localDayKey(record.firstAt);
    const last = localDayKey(record.lastAt);
    const extra = [...new Set([...splitStudyDays(record), ...days])].filter(
      (day) => /^\d{4}-\d{2}-\d{2}$/.test(day) && day !== first && day !== last,
    );
    if (extra.length) record.studyDays = extra.sort().join(",");
    else delete record.studyDays;
  }

  function rememberKnownStudyDays(record, days) {
    const valid = [...new Set(days)].filter((day) => /^\d{4}-\d{2}-\d{2}$/.test(day));
    if (valid.length) record.knownStudyDays = valid.sort().join(",");
  }

  function knownDays(record) {
    const saved = record?.knownStudyDays?.split(",") || [];
    return record?.status === "known" ? [...saved, localDayKey(record.lastAt)] : saved;
  }

  // Preserve dates even after the rolling list of 500 detailed reviews expires.
  function rememberDifficulty(entry, prior, status = entry.status, at = entry.lastAt) {
    for (const key of ["fuzzy", "unknown"]) {
      const field = key + "Days";
      const days = new Set([entry, prior].flatMap((item) => String(item?.[field] || "").split(","))
        .filter((day) => /^\d{4}-\d{2}-\d{2}$/.test(day)));
      if (status === key || (key === "unknown" && status === "repeated")) {
        const day = localDayKey(at);
        if (day) days.add(day);
      }
      if (days.size) entry[field] = [...days].sort().join(",");
    }
    const count = Math.max(Number(entry.misses) || 0, Number(prior?.misses) || 0,
      entry.unknownDays?.split(",").length || 0);
    if (count) entry.misses = count;
  }

  function setStar(word, enabled) {
    const key = "word:" + normalizeKey(word);
    return changeState((state) => {
      const now = new Date().toISOString();
      if (enabled) state.stars[key] = now;
      else delete state.stars[key];
      state.updatedAt = now;
      return true;
    });
  }

  function trimHistory(state) {
    const overflow = state.history.length - HISTORY_LIMIT;
    if (overflow <= 0) return;
    for (const item of state.history.splice(0, overflow)) {
      const record = state.records[recordId(item.deck, item.word)];
      if (!record) continue;
      const day = localDayKey(item.at);
      rememberStudyDays(record, [day]);
      if (item.status === "known") rememberKnownStudyDays(record, [...knownDays(record), day]);
    }
  }

  function studyDaysByWord(deck, { knownOnly = false } = {}) {
    const state = readState();
    const byWord = new Map();
    const add = (word, day) => {
      if (!day) return;
      const key = normalizeKey(word);
      if (!byWord.has(key)) byWord.set(key, new Set());
      byWord.get(key).add(day);
    };

    for (const record of Object.values(state.records)) {
      if (deck && record.deck !== deck) continue;
      const days = knownOnly
        ? knownDays(record)
        : [localDayKey(record.firstAt), localDayKey(record.lastAt), ...splitStudyDays(record)];
      for (const day of days) add(record.word, day);
    }
    for (const item of state.history) {
      if ((deck && item.deck !== deck) || (knownOnly && item.status !== "known")) continue;
      add(item.word, localDayKey(item.at));
    }
    return byWord;
  }

  function shiftDay(date, offset) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset);
  }

  /**
   * 每日学习情况。
   *
   * 口径：
   *   · 新学 = 某个词的 firstAt 落在今天；
   *   · 复习 = 今天记的次数减去今天新学的词数（同一天反复记只算一次新学）；
   *   · 连续天数 = 从今天（今天没记就从昨天）往前数的连续有记录日；
   *   · history 只留最近 500 条，所以日期集合额外用记录的 firstAt / lastAt 兜底。
   */
  function daily(deck, options = {}) {
    const state = readState();
    const dayCount = Math.min(Math.max(Number(options.days) || 7, 1), 31);
    const now = options.now ? new Date(options.now) : new Date();
    const today = Number.isNaN(now.getTime()) ? new Date() : now;
    const deckId = deck ? String(deck) : "";

    const records = Object.values(state.records).filter(
      (item) => !deckId || item.deck === deckId,
    );
    const history = state.history.filter((item) => !deckId || item.deck === deckId);

    const perDay = new Map();
    const activeDays = new Set();

    function bucketFor(dayKey) {
      let bucket = perDay.get(dayKey);
      if (!bucket) {
        bucket = { total: 0, known: 0, fuzzy: 0, unknown: 0, repeated: 0 };
        perDay.set(dayKey, bucket);
      }
      return bucket;
    }

    for (const item of history) {
      const dayKey = localDayKey(item.at);
      if (!dayKey) {
        continue;
      }
      const bucket = bucketFor(dayKey);
      bucket.total += 1;
      if (bucket[item.status] !== undefined) {
        bucket[item.status] += 1;
      }
      activeDays.add(dayKey);
    }
    for (const item of records) {
      for (const stamp of [item.firstAt, item.lastAt]) {
        const dayKey = localDayKey(stamp);
        if (dayKey) {
          activeDays.add(dayKey);
        }
      }
    }

    const todayKey = localDayKey(today);
    const todayBucket = perDay.get(todayKey) || {
      total: 0,
      known: 0,
      fuzzy: 0,
      unknown: 0,
      repeated: 0,
    };
    const newWordsToday = records.filter(
      (item) => localDayKey(item.firstAt) === todayKey,
    ).length;

    let streak = 0;
    let cursor = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    if (!activeDays.has(localDayKey(cursor))) {
      cursor = shiftDay(cursor, -1);
    }
    while (activeDays.has(localDayKey(cursor)) && streak < 3650) {
      streak += 1;
      cursor = shiftDay(cursor, -1);
    }

    const days = [];
    for (let offset = dayCount - 1; offset >= 0; offset -= 1) {
      const date = shiftDay(today, -offset);
      const dayKey = localDayKey(date);
      const bucket = perDay.get(dayKey) || {
        total: 0,
        known: 0,
        fuzzy: 0,
        unknown: 0,
        repeated: 0,
      };
      days.push({
        date: dayKey,
        label: `${date.getMonth() + 1}/${date.getDate()}`,
        weekday: ["日", "一", "二", "三", "四", "五", "六"][date.getDay()],
        isToday: dayKey === todayKey,
        ...bucket,
      });
    }

    let known = 0;
    let fuzzy = 0;
    let unknown = 0;
    let repeated = 0;
    let reviews = 0;
    for (const item of records) {
      if (item.status === "known") {
        known += 1;
      } else if (item.status === "fuzzy") {
        fuzzy += 1;
      } else if (item.status === "unknown") {
        unknown += 1;
      } else if (item.status === "repeated") {
        repeated += 1;
      }
      reviews += item.reviews || 0;
    }

    return {
      deck: deckId,
      date: todayKey,
      updatedAt: state.updatedAt,
      today: {
        studied: todayBucket.total,
        newWords: newWordsToday,
        reviews: Math.max(todayBucket.total - newWordsToday, 0),
        known: todayBucket.known,
        fuzzy: todayBucket.fuzzy,
        unknown: todayBucket.unknown,
        repeated: todayBucket.repeated,
      },
      streak,
      totals: {
        studied: records.length,
        known,
        fuzzy,
        unknown,
        repeated,
        reviews,
        remaining: Math.max(records.length - known, 0),
      },
      days,
    };
  }

  function record({ deck, word, status, reviewedAt, source, prior } = {}) {
    const key = normalizeKey(word);
    if (!key || !STATUS_KEYS.includes(status)) {
      return null;
    }
    const id = recordId(deck, key);
    const at = reviewedAt || new Date().toISOString();
    return changeState((state) => {
      const existing = state.records[id] || (prior?.deck === deck && normalizeKey(prior.word) === key ? prior : null);
      const record = {
        deck: String(deck || "unknown"),
        word: String(word || key).trim(),
        status,
        reviews: (existing?.reviews || 0) + 1,
        firstAt: existing?.firstAt || at,
        lastAt: at,
        source: source ? String(source) : existing?.source || "",
      };
      if (status === "known") record.streak = (existing?.streak || 0) + 1;
      if (status === "unknown" || status === "repeated") {
        record.misses = (existing?.misses || 0) + 1;
      }
      rememberDifficulty(record, existing);
      rememberStudyDays(record, [...splitStudyDays(existing), localDayKey(existing?.lastAt)]);
      rememberKnownStudyDays(record, knownDays(existing));
      state.records[id] = record;
      state.history.push({ deck: record.deck, word: key, status, at });
      trimHistory(state);
      state.updatedAt = at;
      return { ...record };
    });
  }

  function remove(deck, word) {
    const id = recordId(deck, word);
    return Boolean(changeState((state) => {
      if (!state.records[id]) return false;
      delete state.records[id];
      state.history = state.history.filter((item) => recordId(item.deck, item.word) !== id);
      state.updatedAt = new Date().toISOString();
      return true;
    }));
  }

  function clear(deck) {
    if (!deck) {
      if (!writeState(emptyState())) return false;
      emit();
      return true;
    }
    return Boolean(changeState((state) => {
      for (const [id, item] of Object.entries(state.records)) {
        if (item.deck === deck) delete state.records[id];
      }
      state.history = state.history.filter((item) => item.deck !== deck);
      state.updatedAt = new Date().toISOString();
      return true;
    }));
  }

  function exportJson() {
    const snapshot = getSnapshot();
    snapshot.exportedAt = new Date().toISOString();
    snapshot.source = "iball-vocab-recite";
    return JSON.stringify(snapshot, null, 2);
  }

  /** merge=false 时整份替换；默认合并，按 lastAt 取较新的一条。 */
  function importJson(payload, options = {}) {
    const incoming =
      typeof payload === "string" ? JSON.parse(payload) : payload;
    const parsed = sanitizeState(incoming);
    const merge = options.merge !== false;
    const state = merge ? sanitizeState(readState()) : emptyState();
    Object.assign(state.stars, parsed.stars);
    for (const [id, item] of Object.entries(parsed.records)) {
      const current = state.records[id];
      const latest = !current || String(item.lastAt) >= String(current.lastAt) ? item : current;
      const older = latest === item ? current : item;
      const record = { ...latest };
      rememberDifficulty(record, older);
      rememberStudyDays(record, [
        ...splitStudyDays(older),
        localDayKey(older?.firstAt),
        localDayKey(older?.lastAt),
      ]);
      rememberKnownStudyDays(record, [...knownDays(latest), ...knownDays(older)]);
      state.records[id] = record;
    }
    // A date-only legacy log may contain several reviews with the same timestamp.
    // Subtract only events already in this profile, keeping repeats inside the file.
    const eventKey = (item) => JSON.stringify([item.deck, item.word, item.status, item.at]);
    const counts = new Map();
    for (const event of state.history) {
      const key = eventKey(event);
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    for (const event of parsed.history) {
      const key = eventKey(event);
      if (counts.get(key)) counts.set(key, counts.get(key) - 1);
      else state.history.push(event);
    }
    state.history.sort((a, b) => String(a.at).localeCompare(String(b.at)));
    trimHistory(state);
    state.updatedAt = new Date().toISOString();
    if (!writeState(state)) throw new Error("背词记录未能写入，请重试。");
    emit();
    return getSnapshot();
  }

  function subscribe(listener, options = {}) {
    if (typeof listener !== "function") {
      return () => {};
    }
    listeners.add(listener);
    if (options.immediate) {
      listener(getSnapshot());
    }
    return () => listeners.delete(listener);
  }

  window.addEventListener("storage", (event) => {
    if (event?.key && String(event.key).includes(STORAGE_KEY)) {
      emit();
    }
  });

  window.IballVocabRecite = {
    version: 1,
    storageKey: STORAGE_KEY,
    statuses: { ...STATUSES },
    statusLabel(status) {
      return STATUSES[status] || status || "";
    },
    statusBadge(status) {
      return STATUS_BADGES[status] || STATUSES[status] || status || "";
    },
    getSnapshot,
    setStar,
    getRecords,
    getRecord,
    studyDaysByWord,
    summary,
    daily,
    record,
    remove,
    clear,
    exportJson,
    importJson,
    subscribe,
  };
})();
