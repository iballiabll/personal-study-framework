"use strict";
const get = id => document.getElementById(id);
const recite = window.IballVocabRecite;
const study = window.IballStudy;
const engine = window.IballSpeakingEngine;
const labels = {known:"已会 / Known",fuzzy:"模糊 / Unsure",unknown:"不会 / Unknown",repeated:"反复不会 / Difficult"};
const decks = new Map([["custom", []]]);
const PAGE_SIZE = 24;
let page = 0, audioUrl = "", loadVersion = 0;

function element(tag, text = "", cls = "") {
  const node = document.createElement(tag);
  node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
function button(text, action, cls = "") {
  const node = element("button", text, cls);
  node.type = "button";
  node.addEventListener("click", action);
  return node;
}
function bounded(value, max) {
  return typeof value === "string" && value.trim().length > 0 && value.length <= max;
}
function validPack(pack) {
  return pack?.version === 1 && Array.isArray(pack.vocabulary) && Array.isArray(pack.questions) &&
    pack.vocabulary.length <= 1000 && pack.questions.length <= 1000 &&
    pack.vocabulary.every(x => bounded(x?.word,120) && bounded(x?.meaning,1000)) &&
    pack.questions.every(x => typeof x?.id === "string" && /^[a-zA-Z0-9_-]{1,64}$/.test(x.id) &&
      bounded(x.prompt,4000) && (x.passage === undefined || typeof x.passage === "string" && x.passage.length <= 20000) &&
      Array.isArray(x.options) && x.options.length >= 2 && x.options.length <= 8 &&
      x.options.every(o => bounded(o,500)) && Number.isInteger(x.answer) && x.answer >= 0 && x.answer < x.options.length) &&
    new Set(pack.questions.map(q => q.id)).size === pack.questions.length;
}
async function localJson(event, max = 5 * 1024 * 1024) {
  const input = event.currentTarget;
  const file = input.files[0];
  if (!file) return null;
  try {
    if (file.size > max) throw Error("文件过大 / File too large");
    return JSON.parse(await file.text());
  } finally { input.value = ""; }
}
async function loadDeck() {
  const deck = get("deck").value;
  const version = ++loadVersion;
  page = 0;
  if (!decks.has(deck)) {
    get("word-list").textContent = "正在读取词库 / Loading vocabulary…";
    try {
      const response = await fetch("./data/" + deck + ".json");
      if (!response.ok) throw Error("无法读取词库 / Could not load deck");
      decks.set(deck, await response.json());
    } catch (error) {
      if (version === loadVersion) get("word-list").textContent = error.message;
      return;
    }
  }
  if (version === loadVersion) renderWords();
}
function renderWords() {
  const deck = get("deck").value;
  const words = decks.get(deck) || [];
  const search = get("search").value.trim().toLowerCase(), filter = get("filter").value;
  const records = new Map(recite.getRecords(deck).map(r => [r.word.toLowerCase(),r.status]));
  const filtered = words.filter(w => (!search || (w.word + " " + w.meaning).toLowerCase().includes(search)) &&
    (!filter || (records.get(w.word.toLowerCase()) || "new") === filter));
  const n = Math.max(1,Math.ceil(filtered.length / PAGE_SIZE));
  page = Math.max(0,Math.min(page,n-1));
  const list = get("word-list");
  list.replaceChildren();
  for (const {word,meaning,phonetic} of filtered.slice(page*PAGE_SIZE,(page+1)*PAGE_SIZE)) {
    const card = element("article");
    const status = records.get(word.toLowerCase());
    const meaningNode = element("p",meaning,"meaning");
    meaningNode.hidden = !get("reveal").checked;
    card.append(element("h3",word),element("p",phonetic || "", "status"),
      button("释义 / Meaning",() => meaningNode.hidden = !meaningNode.hidden,"secondary"),meaningNode,
      element("p",labels[status] || "未学 / New","status"));
    for (const [value,label] of Object.entries(labels)) {
      card.append(button(label,() => {
        try { recite.record({deck,word,status:value}); renderWords(); }
        catch(error) { get("word-status").textContent=error.message; }
      },value === status ? "selected" : ""));
    }
    list.append(card);
  }
  if (!filtered.length) list.textContent = "没有匹配词汇 / No matching words";
  get("page").textContent = (page+1) + " / " + n;
  get("previous").disabled = page === 0;
  get("next").disabled = page+1 >= n;
  const summary = recite.summary(deck);
  get("word-status").textContent = summary.known + " / " + words.length + " 已会 / Known";
}
get("deck").addEventListener("change",loadDeck);
for (const id of ["search","filter"]) get(id).addEventListener("input",()=>{page=0;renderWords();});
get("reveal").addEventListener("change",renderWords);
get("previous").addEventListener("click",()=>{page--;renderWords();});
get("next").addEventListener("click",()=>{page++;renderWords();});
get("backup").addEventListener("click",()=>{
  const url=URL.createObjectURL(new Blob([recite.exportJson()],{type:"application/json"}));
  const a=element("a"); a.href=url; a.download="vocabulary-progress.json"; a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
});
get("restore").addEventListener("change",async event=>{
  try {
    const payload=await localJson(event);
    if (payload === null) return;
    recite.importJson(JSON.stringify(payload));
    renderWords(); get("backup-status").textContent="已恢复 / Restored";
  } catch(error) { get("backup-status").textContent=error.message; }
});
function renderPack(pack) {
  if (!validPack(pack)) throw Error("资料格式错误 / Invalid pack");
  decks.set("custom",pack.vocabulary);
  const list=get("question-list"); list.replaceChildren();
  for (const item of pack.questions) {
    const card=element("article");
    if (item.passage) card.append(element("p",item.passage));
    card.append(element("h3",item.prompt));
    const feedback=element("p"); feedback.setAttribute("role","status");
    item.options.forEach((option,index)=>card.append(button(option,()=>{
      feedback.textContent=index===item.answer ? "回答正确 / Correct" : "再试一次 / Try again";
    },"secondary")));
    card.append(feedback);list.append(card);
  }
  get("pack-status").textContent=pack.vocabulary.length+" 词 / words · "+pack.questions.length+" 练习 / questions";
  get("deck").value="custom";loadDeck();
}
get("pack").addEventListener("change",async event=>{
  try {const pack=await localJson(event); if(pack) renderPack(pack);}
  catch(error){get("pack-status").textContent=error.message;}
});
get("demo").addEventListener("click",async ()=>{
  try{const r=await fetch("./data/example.json");if(!r.ok) throw Error("Example unavailable");renderPack(await r.json());}
  catch(error){get("pack-status").textContent=error.message;}
});
get("audio-file").addEventListener("change",event=>{
  const file=event.currentTarget.files[0];if(!file)return;
  if(audioUrl)URL.revokeObjectURL(audioUrl);
  audioUrl=URL.createObjectURL(file);get("player").src=audioUrl;get("player").hidden=false;
});
get("compare").addEventListener("click",()=>{
  const reference=get("reference").value.trim(), transcript=get("transcript").value.trim();
  get("difference").replaceChildren();
  if(!reference||!transcript){get("comparison").textContent="请填两段文本 / Enter both texts";return;}
  const r=study.scoreText(transcript,reference);
  get("comparison").textContent=r.percent+"% 匹配 / match · "+r.missing.length+" 遗漏 / missing · "+r.extras.length+" 多余 / extra";
  r.diff.forEach(op=>get("difference").append(element("span",op.display,op.type)));
});
get("analyze").addEventListener("click",()=>{
  const result=get("clauses");result.replaceChildren();
  const clauses=window.ClauseCore.analyze(get("sentence").value);
  for(const c of clauses){
    const card=element("article");
    card.append(element("h3",c.label),element("p",c.text),element("p",c.note||""));
    result.append(card);
  }
  if(!clauses.length)result.textContent="未发现明确从句 / No explicit clause detected";
});
let chatState={};
function bubble(text,translation="",you=false) {
  const item=element("p",text,"bubble"+(you?" you":""));
  if(translation)item.append(element("small",translation));
  const chat=get("chat");chat.append(item);chat.scrollTop=chat.scrollHeight;
}
function restart() {
  chatState={};get("chat").replaceChildren();
  const opener=engine.pickOpener({state:chatState});bubble(opener.en,opener.zh);
}
get("conversation").addEventListener("submit",event=>{
  event.preventDefault();const input=get("reply"),text=input.value.trim();if(!text)return;
  bubble(text,"",true);input.value="";
  const response=engine.generateLocalReply({learnerText:text,state:chatState});
  bubble(response.en,response.zh);
});
get("restart").addEventListener("click",restart);
const draft=get("draft"),prompt=get("writing-prompt");
draft.value=study.readStore("study-framework-draft-v1","");
prompt.value=study.readStore("study-framework-prompt-v1","");
draft.addEventListener("input",()=>study.writeStore("study-framework-draft-v1",draft.value));
prompt.addEventListener("input",()=>study.writeStore("study-framework-prompt-v1",prompt.value));
get("grade").addEventListener("click",()=>{
  const words=study.tokenize(draft.value);
  if(!words.length){get("writing-result").textContent="请填写正文 / Enter a draft";return;}
  const sentences=draft.value.trim().split(/[.!?]+(?:\s|$)/).filter(s=>s.trim()).length||1;
  const average=(words.length/sentences).toFixed(1);
  get("writing-result").textContent=words.length+" 词 / words · "+sentences+" 句 / sentences · "+
    average+" 平均词数 / average words per sentence · "+new Set(words).size+" 不同词 / unique words";
});
restart();loadDeck();
