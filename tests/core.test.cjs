const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.join(__dirname,"..");
const storage=new Map();
const context={window:null,localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},
  addEventListener(){},console,Intl,Date,Set,Map};
context.window=context;
vm.createContext(context);
for(const name of ["study-core.js","vocab-recite-api.js","speaking-engine.js"])
  vm.runInContext(fs.readFileSync(path.join(root,"src",name),"utf8"),context);
context.nlp=require(path.join(root,"vendor/compromise/compromise-two.js"));
vm.runInContext(fs.readFileSync(path.join(root,"src/clause-core.js"),"utf8"),context);
test("word alignment and contractions",()=>{
  const result=context.IballStudy.scoreText("I love reading","I love reading books");
  assert.equal(result.percent,75);assert.equal(result.missing[0],"books");
});
test("record progress and JSON restore",()=>{
  const r=context.IballVocabRecite;
  r.record({deck:"demo",word:"Habit",status:"known"});
  assert.equal(r.summary("demo").known,1);
  const data=r.exportJson();r.clear("demo");r.importJson(data);
  assert.equal(r.getRecord("demo","habit").status,"known");
});
test("offline conversation",()=>{
  const state={};const engine=context.IballSpeakingEngine;
  assert.ok(engine.pickOpener({state}).en);
  assert.ok(engine.generateLocalReply({state,learnerText:"I enjoy reading."}).en);
});
test("clause identification",()=>{
  const clauses=context.ClauseCore.analyze("The book that I borrowed from the library was interesting.");
  assert.ok(clauses.length);assert.ok(clauses.some(c=>c.label.includes("定语")));
});
test("data uses minimal fields, nonempty meanings, and unique terms",()=>{
  for(const [name,count] of [["core",1504],["extended",5406]]){
    const rows=JSON.parse(fs.readFileSync(path.join(root,"data",name+".json"),"utf8"));
    assert.equal(rows.length,count);
    assert.equal(new Set(rows.map(r=>r.word.toLowerCase())).size,count);
    assert.ok(rows.every(r=>r.word&&r.meaning&&Object.keys(r).sort().join(",")==="meaning,phonetic,word"));
  }
});
