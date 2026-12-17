/* Local vocabulary and listening text-alignment utilities. */
(function () {
  "use strict";
  const CONTRACTIONS = [
    ["can't", "cannot"],
    ["won't", "will not"],
    ["n't", " not"],
    ["'re", " are"],
    ["'ve", " have"],
    ["'ll", " will"],
    ["'d", " would"],
    ["'m", " am"],
  ];

  function normalizeText(text) {
    let value = String(text || "").toLowerCase();
    CONTRACTIONS.forEach(([from, to]) => {
      value = value.split(from).join(to);
    });
    return value
      .replace(/[^a-z0-9'\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function tokenize(text) {
    const normalized = normalizeText(text);
    return normalized ? normalized.split(" ").filter(Boolean) : [];
  }

  function displayTokens(text) {
    return String(text || "")
      .replace(/[^\p{L}\p{N}'\-\s]/gu, " ")
      .replace(/\s+/g, " ")
      .trim()
      .split(" ")
      .filter(Boolean);
  }

  /**
   * 词级对齐：把用户输入和参考文本做编辑距离对齐，得到
   *   accuracy  命中词 / 参考词（0-1）
   *   diff      逐词结果（miss / hit / extra），供高亮展示
   *   missing   漏掉的词，extras 多说的词
   */
  function scoreText(spoken, reference) {
    const expected = tokenize(reference);
    const actual = tokenize(spoken);
    const rows = expected.length + 1;
    const cols = actual.length + 1;
    const table = Array.from({ length: rows }, () => new Array(cols).fill(0));

    for (let i = 0; i < rows; i += 1) {
      table[i][0] = i;
    }
    for (let j = 0; j < cols; j += 1) {
      table[0][j] = j;
    }
    for (let i = 1; i < rows; i += 1) {
      for (let j = 1; j < cols; j += 1) {
        const cost = expected[i - 1] === actual[j - 1] ? 0 : 1;
        table[i][j] = Math.min(
          table[i - 1][j] + 1,
          table[i][j - 1] + 1,
          table[i - 1][j - 1] + cost,
        );
      }
    }

    const ops = [];
    let i = expected.length;
    let j = actual.length;
    while (i > 0 || j > 0) {
      if (i > 0 && j > 0 && table[i][j] === table[i - 1][j - 1] + (expected[i - 1] === actual[j - 1] ? 0 : 1)) {
        ops.push({
          type: expected[i - 1] === actual[j - 1] ? "hit" : "miss",
          expected: expected[i - 1],
          actual: actual[j - 1],
        });
        i -= 1;
        j -= 1;
      } else if (i > 0 && table[i][j] === table[i - 1][j] + 1) {
        ops.push({ type: "miss", expected: expected[i - 1], actual: "" });
        i -= 1;
      } else {
        ops.push({ type: "extra", expected: "", actual: actual[j - 1] });
        j -= 1;
      }
    }
    ops.reverse();

    const hits = ops.filter((op) => op.type === "hit").length;
    const accuracy = expected.length ? hits / expected.length : 0;
    const referenceWords = displayTokens(reference);
    const diff = ops.map((op) => {
      const index = expected.indexOf(op.expected);
      return {
        type: op.type,
        expected: op.expected,
        actual: op.actual,
        display:
          op.expected && referenceWords[index] ? referenceWords[index] : op.expected || op.actual,
      };
    });

    return {
      accuracy,
      percent: Math.round(accuracy * 100),
      diff,
      missing: diff.filter((item) => item.type === "miss").map((item) => item.expected),
      extras: diff.filter((item) => item.type === "extra").map((item) => item.actual),
      wordCount: expected.length,
    };
  }

  function readStore(key, fallback) {
    try {
      const raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function writeStore(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  }


  window.IballStudy = {normalizeText, tokenize, displayTokens, scoreText, readStore, writeStore};
})();
