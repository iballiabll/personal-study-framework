/**
 * 从句识别核心（无 DOM）：window.ClauseCore.analyze(text) → 从句列表。
 *
 * 词性标注用开源库 compromise（MIT，vendor/compromise/compromise-two.js，全局 nlp），
 * compromise 不做句法树，所以从句类型、起止、先行词由这里的规则判断：
 *   定语从句（who / whom / whose / which / that / where / when / why / 介词+which）
 *   名词性从句：主语 / 宾语 / 表语 / 同位语（that / what / whether / if / how / why …）
 *   状语从句：时间 / 原因 / 条件 / 让步 / 目的 / 结果 / 对比 / 方式 / 地点
 * 省略引导词的从句识别不到；结果是自动分析，供参考。
 */
(function (root) {
  "use strict";

  const set = (s) => new Set(s.split(" "));

  const THAT_VERBS = set(
    "say tell think believe know show suggest find argue claim report reveal indicate mean ensure realize realise note notice feel hope expect assume admit agree explain insist predict prove recognize recognise remember conclude demonstrate discover estimate fear imply learn maintain recommend warn worry understand see hear decide add acknowledge declare emphasize emphasise state observe confirm deny doubt determine guarantee propose require demand consider contend stress suspect answer accept announce assert calculate complain convince forget guess pretend promise reckon reply remind request satisfy swear teach urge write point show hint",
  );
  const THAT_ADJ = set(
    "sure certain clear aware likely unlikely possible impossible true obvious important necessary essential vital afraid glad worried convinced evident apparent surprising surprised natural strange odd lucky fortunate unfortunate concerned confident hopeful doubtful plain crucial critical",
  );
  const APPOS_NOUNS = set(
    "fact idea belief evidence news notion view possibility hope claim sense assumption concern doubt suggestion argument thought theory feeling impression conclusion finding findings proposal promise warning rumor rumour message opinion probability chance reason realization recognition proof sign signs truth principle hypothesis expectation fear worry",
  );
  const isAppos = (w) => APPOS_NOUNS.has(w) || APPOS_NOUNS.has(String(w).replace(/s$/, ""));
  const ASK_VERBS = set("ask wonder know see doubt check decide determine find tell learn discover question");
  const BE = set("be is are was were been being am 's 're");
  const PREPS = set(
    "in on at by for with from of to into onto through under over during among between about against without within upon across behind beyond toward towards around after before since until like despite",
  );
  const SUBJ_PRON = set("i you he she it we they this these those there one someone somebody everyone nobody people");
  const TIME_NOUNS = set("time times day days year years moment period age era week month morning night case cases occasion stage point");
  const PLACE_NOUNS = set("place places area areas country countries city cities world room house home school region situation situations society environment office market");

  const ADV_SINGLE = {
    because: ["原因状语从句", "说明主句的原因"],
    although: ["让步状语从句", "表示让步：虽然……"],
    though: ["让步状语从句", "表示让步：虽然……"],
    unless: ["条件状语从句", "表示条件：除非……"],
    whereas: ["对比状语从句", "表示对比：而……"],
    while: ["时间/对比状语从句", "表示「当……时」或「然而」，视上下文"],
    once: ["时间/条件状语从句", "表示「一旦……」"],
    since: ["原因/时间状语从句", "表示「既然」或「自从」，视上下文"],
    before: ["时间状语从句", "表示时间：在……之前"],
    after: ["时间状语从句", "表示时间：在……之后"],
    until: ["时间状语从句", "表示时间：直到……"],
    till: ["时间状语从句", "表示时间：直到……"],
    if: ["条件状语从句", "表示条件：如果……"],
    as: ["原因/时间/方式状语从句", "as 引导，表示「因为 / 当……时 / 正如」，视上下文"],
    whenever: ["时间状语从句", "表示「每当……」"],
    wherever: ["地点状语从句", "表示「无论在哪里」"],
  };
  const ADV_MULTI = [
    [["even", "though"], "让步状语从句", "表示让步：即使……"],
    [["even", "if"], "让步状语从句", "表示让步：即使……"],
    [["as", "long", "as"], "条件状语从句", "表示条件：只要……"],
    [["so", "long", "as"], "条件状语从句", "表示条件：只要……"],
    [["as", "soon", "as"], "时间状语从句", "表示时间：一……就……"],
    [["now", "that"], "原因状语从句", "表示原因：既然……"],
    [["so", "that"], "目的/结果状语从句", "表示目的「以便」或结果「因此」"],
    [["in", "order", "that"], "目的状语从句", "表示目的：为了……"],
    [["provided", "that"], "条件状语从句", "表示条件：只要……"],
    [["given", "that"], "原因状语从句", "表示原因：考虑到……"],
    [["as", "if"], "方式状语从句", "表示方式：好像……"],
    [["as", "though"], "方式状语从句", "表示方式：好像……"],
    [["in", "case"], "条件状语从句", "表示条件：以防……"],
    [["by", "the", "time"], "时间状语从句", "表示时间：到……时为止"],
    [["every", "time"], "时间状语从句", "表示时间：每次……"],
    [["the", "moment"], "时间状语从句", "表示时间：一……就……"],
    [["except", "that"], "名词性从句", "作介词 except 的宾语：除了……之外"],
    [["in", "that"], "原因状语从句", "表示原因：因为……、在于……"],
  ];
  const WH_NOUN = set("what whatever whoever whomever whether how why whichever");
  // when / where 作宾语从句只出现在这类动词后，其余都按状语从句处理。
  const WH_OBJ_VERBS = set("ask wonder know see doubt check decide determine tell question remember forget understand explain show recall imagine predict guess");
  // tell / remind sb that …：that 前是间接宾语
  const DITRANS = set("tell remind convince inform warn promise assure show teach persuade notify advise");
  const OBJ_PRON = set("me him her us them you it");
  const IRREG = {
    found: "find", said: "say", says: "say", thought: "think", knew: "know", known: "know", showed: "show", shown: "show",
    told: "tell", felt: "feel", saw: "see", seen: "see", heard: "hear", meant: "mean", taught: "teach", wrote: "write",
    written: "write", understood: "understand", forgot: "forget", forgotten: "forget", swore: "swear", sworn: "swear",
    proved: "prove", proven: "prove", did: "do", done: "do", made: "make", got: "get", gave: "give", given: "give",
  };
  /** 动词还原原形（只为判断「是否 THAT_VERBS」）：返回可能的原形集合。 */
  function verbBases(w) {
    const out = new Set([w]);
    if (IRREG[w]) out.add(IRREG[w]);
    if (w.endsWith("ies")) out.add(`${w.slice(0, -3)}y`);
    if (w.endsWith("ied")) out.add(`${w.slice(0, -3)}y`);
    if (w.endsWith("es")) out.add(w.slice(0, -2));
    if (w.endsWith("s")) out.add(w.slice(0, -1));
    if (w.endsWith("ed")) {
      out.add(w.slice(0, -2));
      out.add(w.slice(0, -1));
      if (w.at(-3) === w.at(-4)) out.add(w.slice(0, -3));
    }
    if (w.endsWith("ing")) {
      out.add(w.slice(0, -3));
      out.add(`${w.slice(0, -3)}e`);
      if (w.at(-4) === w.at(-5)) out.add(w.slice(0, -4));
    }
    return out;
  }
  const inSet = (setObj, w) => [...verbBases(w)].some((b) => setObj.has(b));

  const KIND_OF = (label) => (label.startsWith("定语") ? "rel" : label.includes("状语") ? "adv" : "noun");

  function termsOf(text) {
    const nlp = root.nlp;
    if (typeof nlp !== "function") return [];
    const doc = nlp(text);
    const json = doc.json({ offset: true, terms: { offset: true } });
    return json.map((s) =>
      s.terms.map((t) => ({
        text: t.text,
        w: String(t.normal || t.text || "").toLowerCase().replace(/[’‘]/g, "'"),
        tags: new Set(t.tags || []),
        post: t.post || "",
        start: t.offset ? t.offset.start : 0,
        end: t.offset ? t.offset.start + t.offset.length : 0,
      })),
    );
  }

  function analyzeSentence(T) {
    const n = T.length;
    const out = [];
    if (n < 4) return out;
    const question = /\?/.test(T[n - 1].post);

    // 纠正：介词 / 限定词 / 形容词后面被标成动词的，当名词（from loans）。
    T.forEach((t, i) => {
      const p = T[i - 1];
      if (p && t.tags.has("Verb") && !t.tags.has("Auxiliary") && !t.tags.has("Participle") && !t.tags.has("Gerund") &&
        (p.tags.has("Preposition") || p.tags.has("Determiner") || p.tags.has("Possessive")) && !/[,;]/.test(p.post)) {
        t.tags.delete("Verb");
        t.tags.add("Noun");
      }
    });

    const isV = (i) => T[i] && T[i].tags.has("Verb");
    const isAux = (i) => T[i] && (T[i].tags.has("Auxiliary") || T[i].tags.has("Modal") || T[i].tags.has("Copula") || BE.has(T[i].w));
    const isN = (i) => T[i] && (T[i].tags.has("Noun") || T[i].tags.has("Value")) && !T[i].tags.has("Pronoun");
    const isPron = (i) => T[i] && (T[i].tags.has("Pronoun") || SUBJ_PRON.has(T[i].w));
    const isDet = (i) => T[i] && (T[i].tags.has("Determiner") || T[i].tags.has("Possessive"));
    const isAdj = (i) => T[i] && (T[i].tags.has("Adjective") || T[i].tags.has("Adverb") && false);
    const isPrep = (i) => T[i] && (T[i].tags.has("Preposition") || PREPS.has(T[i].w));
    const brk = (i) => T[i] && /[,;:()—–]|\s-\s/.test(T[i].post);
    const verbBefore = (i) => {
      for (let j = 0; j < i; j += 1) if (isV(j) && !T[j].tags.has("Infinitive") && T[j - 1]?.w !== "to") return true;
      return false;
    };
    // 只看「当前所在从句」里先行词前面有没有谓语：碰到逗号或其它引导词就停。
    const MARKERS = set("that which who whom whose what whether if because although though when while where since unless once");
    const verbBeforeLocal = (i) => {
      for (let j = i - 1; j >= 0; j -= 1) {
        if (brk(j) || MARKERS.has(T[j].w)) return false;
        if (isV(j) && !T[j].tags.has("Infinitive") && T[j - 1]?.w !== "to" && !T[j].tags.has("Gerund")) return true;
      }
      return false;
    };
    const hasVerb = (a, b) => {
      for (let j = a; j <= b; j += 1) if (isV(j)) return true;
      return false;
    };
    const subjectLike = (i) => isPron(i) || isDet(i) || isN(i) || isAdj(i) || T[i]?.tags.has("ProperNoun");

    /** 从句结束位置：遇到逗号等断句标点为止；embedded 时在主句谓语前截住。 */
    function endOf(from, embedded) {
      let firstVerb = -1;
      for (let j = from; j < n; j += 1) {
        if (firstVerb < 0 && isV(j)) firstVerb = j;
        if (embedded && firstVerb >= 0 && j > firstVerb + 0 && j > from) {
          const t = T[j];
          const prevIsVerbGroupEnd = T[j - 1].tags.has("Participle") || (isV(j - 1) && !isAux(j - 1) && j - 1 >= firstVerb);
          const finite = isAux(j) || (t.tags.has("Verb") && (t.tags.has("PresentTense") || t.tags.has("PastTense")) &&
            !t.tags.has("Participle") && !t.tags.has("Gerund") &&
            !(t.tags.has("Infinitive") && (T[j - 1].w === "to" || isAux(j - 1))) &&
            (isN(j - 1) || T[j - 1].tags.has("Plural") || prevIsVerbGroupEnd));
          if (finite && j - 1 > firstVerb && !isAux(j - 1) && T[j - 1].w !== "to" && T[j - 1].w !== "not") return j - 1;
          if (finite && j - 1 === firstVerb && isAux(j) && !isAux(firstVerb)) return j - 1;
        }
        if (j > from && brk(j)) return j;
      }
      return n - 1;
    }

    /** 先行词：从 i 往前取名词短语（含限定词、形容词），最多 6 个词。 */
    function antecedent(i, allowComma) {
      let j = i;
      if (j < 0) return null;
      if (brk(j) && !allowComma) return null;
      const pronAnte = /^(those|some|many|most|few|several|both|one|ones|anyone|someone|something|everything|anything|nothing|people|others|everyone|anybody|somebody|all)$/.test(T[j].w);
      if (pronAnte) return [j, j];
      if (!isN(j)) {
        return null;
      }
      let a = j;
      while (a - 1 >= 0 && i - (a - 1) < 6 && !brk(a - 1)) {
        const k = a - 1;
        if (isDet(k)) {
          a = k;
          break;
        }
        if (isN(k) || isAdj(k) || T[k].tags.has("Value") || T[k].tags.has("Possessive")) a = k;
        else break;
      }
      return [a, j];
    }

    const text = (a, b) => T.slice(a, b + 1).map((t, k) => t.text + (k < b - a ? t.post.replace(/\s+/g, " ") : "")).join("").trim();

    function push(c) {
      if (c.end - c.marker[1] < 1) return;
      if (!hasVerb(c.marker[1] + 1, c.end) && !hasVerb(c.marker[0], c.marker[1])) return;
      // 同一个引导词只记一次
      if (out.some((o) => o.marker[0] === c.marker[0])) return;
      c.kind = KIND_OF(c.label);
      out.push(c);
    }

    for (let i = 0; i < n; i += 1) {
      const w = T[i].w;
      const prev = i - 1;
      const pw = T[prev]?.w || "";

      // 1) 多词状语引导词
      let multi = null;
      for (const [words, label, note] of ADV_MULTI) {
        if (words.every((x, k) => T[i + k]?.w === x)) {
          multi = { words, label, note };
          break;
        }
      }
      if (multi) {
        const mEnd = i + multi.words.length - 1;
        if (subjectLike(mEnd + 1) && hasVerb(mEnd + 1, Math.min(n - 1, mEnd + 6))) {
          // so ... that（结果）在下面单独处理；so that 前若紧挨形容词则跳过
          push({ start: i, marker: [i, mEnd], end: endOf(mEnd + 1, !verbBefore(i) && i > 0), label: multi.label, note: multi.note });
          i = mEnd;
          continue;
        }
      }

      // 2) 关系代词 who / whom / whose / which（可带介词）
      if (/^(who|whom|whose|which)$/.test(w)) {
        if (i === 0 && question) continue;
        let start = i;
        let anteEnd = prev;
        if (isPrep(prev) && /^(which|whom)$/.test(w)) {
          start = prev;
          anteEnd = prev - 1;
        }
        const nonRestrictive = anteEnd >= 0 && brk(anteEnd);
        if (w === "which" && anteEnd >= 0 && isV(anteEnd) && !isN(anteEnd) && !nonRestrictive && ASK_VERBS.has(T[anteEnd].w)) {
          push({ start, marker: [start, i], end: endOf(i + 1, false), label: "宾语从句", note: `作动词 ${T[anteEnd].text} 的宾语` });
          continue;
        }
        const ante = antecedent(anteEnd, true);
        const embedded = ante ? !verbBeforeLocal(ante[0]) : false;
        const end = endOf(i + 1, embedded && !nonRestrictive);
        const label = `定语从句${nonRestrictive ? "（非限制性）" : ""}`;
        let note;
        if (ante) {
          const at = text(ante[0], ante[1]);
          note = w === "whose" ? `whose = 先行词「${at}」的` : `${text(start, i)} 指代先行词「${at}」`;
        } else if (w === "which" && nonRestrictive) {
          note = "which 指代前面整句（或前一部分）的内容";
        } else {
          note = `${T[i].text} 引导定语从句，修饰前面的名词`;
        }
        push({ start, marker: [start, i], end, ante, label, note });
        continue;
      }

      // 3) that
      if (w === "that") {
        const next = i + 1;
        if (!T[next] || brk(i)) continue;
        // 3a so / such … that（结果）
        let soAt = -1;
        for (let k = i - 1; k >= Math.max(0, i - 6); k -= 1) {
          if (brk(k)) break;
          if (T[k].w === "so" || T[k].w === "such") {
            soAt = k;
            break;
          }
        }
        if (soAt >= 0 && soAt < i - 1 && subjectLike(next)) {
          push({ start: i, marker: [i, i], end: endOf(next, false), label: "结果状语从句", note: `与前面的 ${T[soAt].text} 搭配：如此……以至于` });
          continue;
        }
        if (i === 0 || (prev >= 0 && brk(prev) && !isV(prev))) {
          // 句首 That 从句作主语：必须后面还有主句谓语
          if (subjectLike(next) && !isAux(next)) {
            const end = endOf(next, true);
            if (end < n - 1 && hasVerb(end + 1, n - 1)) {
              push({ start: i, marker: [i, i], end, label: "主语从句", note: "整个 that 从句作主句的主语" });
            }
          }
          continue;
        }
        const p = T[prev];
        const itBefore = T.slice(Math.max(0, i - 5), i).some((t) => t.w === "it");
        if (BE.has(pw) || p.tags.has("Copula")) {
          push({ start: i, marker: [i, i], end: endOf(next, false), label: "表语从句", note: `作系动词 ${p.text} 的表语` });
          continue;
        }
        if (THAT_ADJ.has(pw)) {
          if (itBefore) push({ start: i, marker: [i, i], end: endOf(next, false), label: "主语从句", note: `it 是形式主语，真正的主语是这个 that 从句（It is ${p.text} that…）` });
          else push({ start: i, marker: [i, i], end: endOf(next, false), label: "宾语从句", note: `作形容词 ${p.text} 的宾语（be ${p.text} that…）` });
          continue;
        }
        if (p.tags.has("Verb") && inSet(THAT_VERBS, pw)) {
          if (itBefore && (p.tags.has("Participle") || p.tags.has("PastTense")) && T.slice(Math.max(0, i - 4), i).some((t) => BE.has(t.w))) {
            push({ start: i, marker: [i, i], end: endOf(next, false), label: "主语从句", note: `it 是形式主语，真正的主语是这个 that 从句（It is ${p.text} that…）` });
          } else {
            push({ start: i, marker: [i, i], end: endOf(next, false), label: "宾语从句", note: `作动词 ${p.text} 的宾语` });
          }
          continue;
        }
        if ((isN(prev) || OBJ_PRON.has(pw)) && T[prev - 1] && inSet(DITRANS, T[prev - 1].w)) {
          push({ start: i, marker: [i, i], end: endOf(next, false), label: "宾语从句", note: `作动词 ${T[prev - 1].text} 的直接宾语（${T[prev - 1].text} sb that…）` });
          continue;
        }
        if (isN(prev) || /^(those|something|everything|anything|nothing|one|all)$/.test(pw)) {
          const ante = antecedent(prev, false);
          const embedded = ante ? !verbBeforeLocal(ante[0]) : false;
          const completeClause = subjectLike(next) && !isV(next) && !isAux(next);
          // the claims of science that …：同位语修饰的是 of 前面的名词
          if (!isAppos(pw) && T[prev - 1]?.w === "of" && isAppos(T[prev - 2]?.w || "") && completeClause) {
            const head = antecedent(prev - 2, false) || [prev - 2, prev - 2];
            push({ start: i, marker: [i, i], end: endOf(next, embedded), ante: head, label: "同位语从句", note: `解释说明「${text(head[0], head[1])}」的具体内容（that 不充当成分）` });
            continue;
          }
          if (isAppos(pw) && completeClause) {
            push({ start: i, marker: [i, i], end: endOf(next, embedded), ante, label: "同位语从句", note: `解释说明「${ante ? text(ante[0], ante[1]) : p.text}」的具体内容（that 不充当成分）` });
          } else if (ante) {
            push({ start: i, marker: [i, i], end: endOf(next, embedded), ante, label: "定语从句", note: `that 指代先行词「${text(ante[0], ante[1])}」` });
          }
          continue;
        }
        continue;
      }

      // 4) where / when / why 作关系副词（前面是名词）
      if (/^(where|when|why)$/.test(w) && prev >= 0 && !brk(prev) && isN(prev)) {
        const ante = antecedent(prev, false);
        if (ante) {
          const role = w === "where" ? "地点" : w === "when" ? "时间" : "原因";
          const typical = (w === "where" && PLACE_NOUNS.has(pw)) || (w === "when" && TIME_NOUNS.has(pw)) || (w === "why" && pw === "reason");
          if (typical || w !== "when") {
            push({ start: i, marker: [i, i], end: endOf(i + 1, !verbBeforeLocal(ante[0])), ante, label: "定语从句", note: `${w} 指代先行词「${text(ante[0], ante[1])}」，在从句中作${role}状语` });
            continue;
          }
        }
      }

      // 5) 名词性 wh- 从句 / if = whether
      if (WH_NOUN.has(w) || w === "when" || w === "where" || (w === "if" && ASK_VERBS.has(pw))) {
        if (i === 0 && question) continue;
        if (w === "how" && /^(much|many|long|far|often)$/.test(T[i + 1]?.w || "") === false && isAdj(i + 1) && !subjectLike(i + 2)) {
          // how + 形容词 感叹 / 程度，照常按名词性从句处理
        }
        const atStart = i === 0 || (prev >= 0 && brk(prev) && i <= 2);
        const objVerb = (isV(prev) && inSet(WH_OBJ_VERBS, pw)) || (isPron(prev) && isV(prev - 1) && inSet(WH_OBJ_VERBS, T[prev - 1].w));
        if ((w === "when" || w === "where") && (atStart || brk(prev) || !(objVerb || isPrep(prev) || BE.has(pw)))) {
          // 状语从句
          const label = w === "when" ? "时间状语从句" : "地点状语从句";
          push({ start: i, marker: [i, i], end: endOf(i + 1, false), label, note: w === "when" ? "表示时间：当……时" : "表示地点：在……的地方" });
          continue;
        }
        if (w === "if") {
          push({ start: i, marker: [i, i], end: endOf(i + 1, false), label: "宾语从句", note: `if = whether，作动词 ${T[prev].text} 的宾语` });
          continue;
        }
        if (i === 0) {
          const end = endOf(i + 1, true);
          if (end < n - 1 && hasVerb(end + 1, n - 1)) {
            push({ start: i, marker: [i, i], end, label: "主语从句", note: `${T[i].text} 引导的从句作主句的主语` });
          } else if (w === "whether" || w === "whatever" || w === "whoever") {
            push({ start: i, marker: [i, i], end: endOf(i + 1, false), label: "让步状语从句", note: `${T[i].text}：无论……` });
          }
          continue;
        }
        if (BE.has(pw) || T[prev].tags.has("Copula")) {
          push({ start: i, marker: [i, i], end: endOf(i + 1, false), label: "表语从句", note: `作系动词 ${T[prev].text} 的表语` });
          continue;
        }
        if (isPrep(prev)) {
          push({ start: i, marker: [i, i], end: endOf(i + 1, false), label: "宾语从句", note: `作介词 ${T[prev].text} 的宾语` });
          continue;
        }
        if (isV(prev) || (isPron(prev) && isV(prev - 1))) {
          const vIdx = isV(prev) ? prev : prev - 1;
          push({ start: i, marker: [i, i], end: endOf(i + 1, false), label: "宾语从句", note: `作动词 ${T[vIdx].text} 的宾语` });
          continue;
        }
        if (brk(prev) && /^(whether|whatever|whoever|however)$/.test(w)) {
          push({ start: i, marker: [i, i], end: endOf(i + 1, false), label: "让步状语从句", note: `${T[i].text}：无论……` });
        }
        continue;
      }

      // 6) 单词状语引导词
      if (ADV_SINGLE[w]) {
        const [label, note] = ADV_SINGLE[w];
        const nx = i + 1;
        if (!T[nx]) continue;
        if (w === "because" && T[nx].w === "of") continue;
        if (w === "once" && /^(again|more|upon|a)$/.test(T[nx].w)) continue;
        if (w === "as" && !(i === 0 || brk(prev))) continue;
        if ((w === "since" || w === "before" || w === "after" || w === "until" || w === "till" || w === "as" || w === "once" || w === "while") &&
          !(subjectLike(nx) && hasVerb(nx, Math.min(n - 1, nx + 5)) && !T[nx].tags.has("Gerund"))) continue;
        if (/^(?:since|before|after|until)$/.test(w) && T[nx].tags.has("Value")) continue;
        if (w === "though" && (brk(prev) && i === n - 1)) continue;
        if (w === "if" && !hasVerb(nx, Math.min(n - 1, nx + 7))) continue;
        push({ start: i, marker: [i, i], end: endOf(nx, (i === 0 || brk(prev)) ? false : false), label, note });
      }
    }

    // 嵌套：内层从句结束后，外层不应在内层中间截断——保证外层 end ≥ 内层 end（同一句内）
    out.sort((a, b) => a.start - b.start);
    return out.map((c) => ({
      ...c,
      startOff: T[c.start].start,
      endOff: T[c.end].end,
      markerText: text(c.marker[0], c.marker[1]),
      text: text(c.start, c.end),
      anteOff: c.ante ? [T[c.ante[0]].start, T[c.ante[1]].end] : null,
      anteText: c.ante ? text(c.ante[0], c.ante[1]) : "",
    }));
  }

  function analyze(text) {
    const sentences = termsOf(String(text || ""));
    const result = [];
    sentences.forEach((T) => {
      try {
        analyzeSentence(T).forEach((c) => result.push(c));
      } catch (error) {
        /* 单句失败不影响其它句 */
      }
    });
    return result;
  }

  function explainBasics(source, clauses) {
    const span = (first, last) => first && last
      ? source.slice(first.start, last.end).trim()
      : "";
    const isVerb = (term) => term?.tags.has("Verb") && !term.tags.has("Gerund");
    const isAuxiliary = (term) => term?.tags.has("Auxiliary") || term?.tags.has("Modal");
    const gap = (left, right) => source.slice(left.end, right.start);

    return termsOf(source).filter((terms) => terms.length).map((terms) => {
      const original = span(terms[0], terms.at(-1));
      const start = terms[0].start;
      const end = terms.at(-1).end;
      const sentenceClauses = clauses.filter((clause) => clause.startOff >= start && clause.startOff < end);
      const outside = terms.filter((term) => !sentenceClauses.some(
        (clause) => term.start >= clause.startOff && term.start < clause.endOff,
      ));
      const candidates = outside.filter((term, index) => isVerb(term) && outside[index - 1]?.w !== "to");
      const verb = candidates.find((term) => !term.tags.has("Participle")) || candidates[0];
      const result = { original, subject: "", predicate: "", remainder: "", remainderRole: "", clauses: sentenceClauses };
      if (!verb) {
        const first = outside[0];
        result.note = sentenceClauses.length
          ? "识别到了从句，但主句边界不够明确。先找下方的引导词，再回到原文确认主语和动词。"
          : /^because of\b/i.test(original)
            ? "Because of 表示「因为」，后面接原因。这个选项可以和题干连起来读。"
            : first?.tags.has("Preposition")
              ? "这更像一个介词短语，通常补充时间、地点、原因或方式。放回题干一起读。"
              : "这段可能是短语或没选全的句子。做选择题时，把它接到题干后一起读，再找主语和动词。";
        return result;
      }

      const verbIndex = outside.indexOf(verb);
      let before = outside.slice(0, verbIndex);
      const intro = before[0];
      if (intro?.tags.has("Preposition") || intro?.tags.has("Adverb")) {
        const split = before.findIndex((term, index) =>
          /,/.test(gap(term, outside[index + 1])),
        );
        if (split >= 0) before = before.slice(split + 1);
      }
      let tail = outside.slice(verbIndex + 1);
      let lastVerb = verb;
      const question = /\?/.test(terms.at(-1).post);
      const doQuestion = question && /^(?:do|does|did)$/.test(verb.w);
      const invertedVerb = question && (isAuxiliary(verb) || doQuestion)
        ? tail.findIndex((term) => isVerb(term) || (doQuestion && term.w === "like"))
        : -1;
      const inverted = invertedVerb > 0 && tail.slice(0, invertedVerb).some((term) => term.tags.has("Noun"));
      const parts = [verb];

      if (inverted) {
        before = tail.slice(0, invertedVerb);
        lastVerb = tail[invertedVerb];
        parts.push(lastVerb);
        tail = tail.slice(invertedVerb + 1);
      } else if (question && verb.tags.has("Copula") &&
          (!before.length || /^(?:where|when|why|how|what)$/.test(before[0].w) && before.length === 1) &&
          tail.some((term) => term.tags.has("Noun"))) {
        before = tail;
        tail = [];
      } else {
        while (isAuxiliary(lastVerb)) {
          const index = tail.findIndex((term) =>
            !term.tags.has("Adverb") && !["not", "n't"].includes(term.w),
          );
          const next = tail[index];
          if ((!isVerb(next) && !next?.tags.has("Gerund")) || /[,;:]/.test(gap(lastVerb, next))) break;
          parts.push(...tail.slice(0, index + 1));
          lastVerb = next;
          tail = tail.slice(index + 1);
        }
      }

      const subjectClause = sentenceClauses.find((clause) => clause.label === "主语从句" && clause.endOff <= verb.start);
      result.subject = subjectClause?.text || span(before[0], before.at(-1));
      result.predicate = inverted
        ? parts.map((term) => term.text).join(" … ")
        : span(parts[0], parts.at(-1));
      if (parts.length > 1) {
        if (verb.tags.has("Modal")) {
          result.verbHint = "这是情态动词加动词原形的结构。情态动词可以表示能力、可能性或必要性等。";
        } else if (lastVerb.tags.has("Gerund") && parts.some((term) => BE.has(term.w))) {
          result.verbHint = "be 动词加动词的 -ing 形式，表示动作正在进行。";
        } else if (/^(?:have|has|had)$/.test(verb.w)) {
          result.verbHint = "have、has 或 had 加过去分词，是完成时结构。";
        } else if (parts.some((term) => BE.has(term.w)) &&
                   (lastVerb.tags.has("Participle") || /ed$/.test(lastVerb.w))) {
          result.verbHint = "be 动词加过去分词，通常表示被动，主语是动作的承受者。";
        } else if (doQuestion) {
          result.verbHint = "do、does 或 did 提到主语前构成问句，后面的实义动词用原形。";
        }
      }
      if (question && /^(?:why|how|where|when)$/.test(terms[0].w)) {
        result.questionWord = terms[0].text;
      }

      const firstTail = terms.find((term) => term.start >= lastVerb.end);
      const objectClause = sentenceClauses.find((clause) =>
        (clause.label === "宾语从句" || clause.label === "表语从句") && clause.startOff === firstTail?.start,
      );
      const first = tail[0];
      if (result.subject.toLowerCase() === "there" && lastVerb.tags.has("Copula") && first) {
        const boundary = tail.findIndex((term) => term.tags.has("Preposition"));
        const subjectTerms = boundary > 0 ? tail.slice(0, boundary) : tail;
        result.subject = span(subjectTerms[0], subjectTerms.at(-1));
        result.note = "There be 表示「有……」，真正说到的人或事物在 be 动词后面。";
        tail = boundary > 0 ? tail.slice(boundary) : [];
      }

      if (objectClause) {
        result.remainder = objectClause.text;
        result.remainderRole = objectClause.label === "表语从句" ? "表语" : "宾语";
      } else if (tail.length) {
        const first = tail[0];
        const preposition = first.tags.has("Preposition") && first.w !== "to";
        result.remainder = span(first, tail.at(-1));
        result.remainderRole = lastVerb.tags.has("Copula") && parts.length === 1 && !result.note
          ? "表语"
          : preposition || first.tags.has("Adverb")
            ? "补充信息"
            : !first.tags.has("Noun") &&
                !first.tags.has("Determiner") && !first.tags.has("Adjective")
              ? "后续成分"
              : "宾语线索";
      }
      if (!result.subject && !result.note) {
        result.note = "所选内容没有明确的主语。可能是祈使句，也可能是只选到了句子的一部分。";
      }
      return result;
    });
  }

  root.ClauseCore = { analyze, explainBasics, KIND_OF };
})(typeof window !== "undefined" ? window : globalThis);
