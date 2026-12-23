import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { compare, zip } from "../assets/older-records.mjs";

// Run the real storage module against in-memory IndexedDB and Firestore stand-ins.
const cloudStub = `
export const getFirestore=()=>({}),getDoc=async ref=>globalThis.fakeCloud.snap(ref)
export const doc=(base,...path)=>[...(Array.isArray(base)?base:[]),...path].join("/").split("/")
export const Bytes={fromUint8Array:b=>({toUint8Array:()=>b})}
export const writeBatch=()=>{const ops=[];return {set:(r,v)=>ops.push([r,v]),commit:async()=>ops.forEach(([r,v])=>globalThis.fakeCloud.docs.set(r.join("/"),v))}}
export const runTransaction=async(db,run)=>{
  if(globalThis.fakeCloud.fail)throw globalThis.fakeCloud.fail
  const ops=[];const result=await run({get:async r=>globalThis.fakeCloud.snap(r),set:(r,v)=>ops.push(()=>globalThis.fakeCloud.docs.set(r.join("/"),v)),delete:r=>ops.push(()=>globalThis.fakeCloud.docs.delete(r.join("/")))})
  ops.forEach(op=>op());return result
}`;
const dataUrl = (code) => `data:text/javascript,${encodeURIComponent(code)}`;
const source = readFileSync(new URL("../assets/studio-store.mjs", import.meta.url), "utf8")
  .replace(/https:[^']+firebase-firestore-lite\.js/, dataUrl(cloudStub).replaceAll("'", "%27"))
  .replace("./older-records.mjs?v=1", new URL("../assets/older-records.mjs", import.meta.url).href);
const { openStorage } = await import(dataUrl(source));

const uid = "account-one";
const task = (id, title, more = {}) => ({ id, title, status: "To do", phase: "Product", priority: "Recommended", ...more });
const attachment = (n, link, body) => ({ id: `doc-00000000-0000-4000-8000-${String(n).padStart(12, "0")}`, title: `File ${n}`, kind: "Invoice", link, file: { name: `file-${n}.txt`, size: body.length } });
const expense = (id, title, amount, attachments = []) => ({ id, title, type: "Purchase", date: "2026-10-01", amount, vat: 0, vatRate: "0%", currency: null, original: null, schedule: null, changes: [], attachments });
const records = (parts = {}) => ({ tasks: [], notes: [], expenses: [], historyLog: [], compact: false, ...parts });

function setup({ older, synced, files = {} }) {
  const tables = { records: new Map(), attachments: new Map() };
  if (older) tables.records.set(uid, { rev: 4, data: older });
  for (const [id, body] of Object.entries(files)) tables.attachments.set(String([uid, id]), new Blob([body]));
  const later = (target, handler, run) => setTimeout(() => { run?.(); target[handler]?.(); });
  const db = {
    transaction() {
      const tx = { objectStore: (name) => ({
        get(key) { const q = {}; later(q, "onsuccess", () => { q.result = structuredClone(tables[name].get(String(key))); }); return q; },
        put(value, key) { tables[name].set(String(key), value); },
        delete(key) { tables[name].delete(String(key)); }
      }) };
      later(tx, "oncomplete");
      return tx;
    }
  };
  globalThis.indexedDB = { open() { const req = { result: db }; later(req, "onsuccess"); return req; } };
  const docs = new Map();
  globalThis.fakeCloud = { docs, fail: null, snap: (ref) => ({ exists: () => docs.has(ref.join("/")), data: () => docs.get(ref.join("/")) }) };
  const setCloud = (data, revision) => docs.set(`velitaStaff/${uid}`, { document: JSON.stringify(data), revision });
  if (synced) setCloud(synced, 7);
  return { tables, setCloud, cloud: () => { const d = docs.get(`velitaStaff/${uid}`); return { rev: d.revision, data: JSON.parse(d.document) }; } };
}
const entry = (count) => ({ type: "Older records added", name: String(count), time: "now" });

test("an empty account still receives this browser's records, and later cloud edits raise no notice", async () => {
  const env = setup({ older: records({ tasks: [task(84, "Sketch")] }) });
  assert.equal((await openStorage({}, uid)).older, undefined);
  assert.equal(env.cloud().data.tasks[0].title, "Sketch");
  env.setCloud(records(), 2);
  assert.equal((await openStorage({}, uid)).older, undefined, "a task deleted after copying is not reported as missing");
});

test("no older records, or records that are all synced, give no notice", async () => {
  setup({ synced: records({ tasks: [task(84, "Sketch")] }) });
  assert.equal((await openStorage({}, uid)).older, undefined);
  const env = setup({ older: records({ tasks: [task(84, "Sketch")] }), synced: records({ tasks: [task(90, "sketch ", { status: "Done" })] }) });
  assert.equal((await openStorage({}, uid)).older, undefined);
  env.setCloud(records(), 8);
  assert.equal((await openStorage({}, uid)).older, undefined);
});

test("skipped records are detected and opening the workspace changes nothing", async () => {
  const synced = records({ tasks: [task(84, "Synced")] });
  const env = setup({ older: records({ tasks: [task(84, "Browser only")], notes: [{ title: "Idea", text: "Keep" }] }), synced });
  const store = await openStorage({}, uid);
  assert.equal(store.older.hidden, false);
  assert.equal(store.older.compare(synced).count, 2);
  assert.deepEqual(env.cloud(), { rev: 7, data: synced });
});

test("merging adds records and files under free ids and leaves synced records as they were", async () => {
  const doc = attachment(1, "expense-1", "older file");
  const older = records({
    tasks: [task(84, "Browser only"), task(85, "Shared", { status: "Done" })],
    notes: [{ title: "Idea", text: "Older wording" }],
    expenses: [expense("expense-1", "Hosting", 1200, [doc])]
  });
  const synced = records({
    tasks: [task(84, "Synced"), task(85, "Shared")],
    notes: [{ title: "Idea", text: "New wording" }],
    expenses: [expense("expense-1", "Domain", 900)],
    historyLog: [{ type: "Task added", name: "Synced", time: "before" }]
  });
  const env = setup({ older, synced, files: { [doc.id]: "older file" } });
  const store = await openStorage({}, uid);
  assert.equal(store.older.compare(synced).changed, 1);
  const result = await store.older.merge(entry);
  assert.equal(result.added, 3);
  assert.equal(result.lost, 0);
  const { rev, data } = env.cloud();
  assert.equal(rev, 8);
  assert.deepEqual(result.record, { rev, data });
  for (const kind of ["tasks", "notes", "expenses"]) assert.deepEqual(data[kind].slice(0, synced[kind].length), synced[kind]);
  assert.deepEqual([data.tasks[2].id, data.tasks[2].title], [86, "Browser only"]);
  assert.equal(data.notes[1].text, "Older wording");
  assert.equal(data.expenses[1].id, "expense-2");
  assert.equal(data.expenses[1].attachments[0].link, "expense-2");
  assert.deepEqual(data.historyLog.map((h) => h.type), ["Older records added", "Task added"]);
  assert.equal(await (await store.file(doc.id, doc.file.size)).text(), "older file");
  assert.deepEqual(env.tables.records.get(uid).data, older, "the browser copy is kept");
  assert.equal((await openStorage({}, uid)).older, undefined, "the notice does not return");
});

test("a second merge adds nothing, and one that fails can be repeated", async () => {
  const synced = records({ tasks: [task(84, "Synced")] });
  const env = setup({ older: records({ tasks: [task(84, "Browser only")] }), synced });
  const first = await openStorage({}, uid), second = await openStorage({}, uid);
  globalThis.fakeCloud.fail = Error("offline");
  await assert.rejects(first.older.merge(entry), /offline/);
  assert.deepEqual(env.cloud(), { rev: 7, data: synced });
  assert.ok((await openStorage({}, uid)).older);
  globalThis.fakeCloud.fail = null;
  assert.equal((await first.older.merge(entry)).added, 1);
  assert.equal((await second.older.merge(entry)).added, 0);
  assert.equal(env.cloud().rev, 8);
  assert.equal(env.cloud().data.tasks.length, 2);
});

test("a file missing from this browser is counted instead of saved as a broken attachment", async () => {
  const doc = attachment(1, "expense-1", "gone");
  const env = setup({ older: records({ expenses: [expense("expense-1", "Hosting", 1200, [doc])] }), synced: records() });
  const result = await (await openStorage({}, uid)).older.merge(entry);
  assert.deepEqual([result.added, result.lost], [1, 1]);
  assert.deepEqual(env.cloud().data.expenses[0].attachments, []);
});

test("hiding is remembered but the records stay reachable", async () => {
  setup({ older: records({ tasks: [task(84, "Browser only")] }), synced: records() });
  await (await openStorage({}, uid)).older.hide();
  const store = await openStorage({}, uid);
  assert.equal(store.older.hidden, true);
  assert.equal(store.older.compare(records()).count, 1);
});

test("repeated purchases, edited expenses and extra files are matched without losing any", () => {
  const coffee = (id) => expense(id, "Coffee", 300);
  assert.equal(compare(records({ expenses: [coffee("expense-1"), coffee("expense-2")] }), records({ expenses: [coffee("expense-1")] })).expenses.length, 1);
  const one = attachment(1, "expense-1", "a"), two = attachment(2, "expense-1", "b");
  const plan = compare(records({ expenses: [expense("expense-1", "Hosting", 1200, [one, two])] }), records({ expenses: [expense("expense-1", "Hosting plan", 1300, [one])] }));
  assert.equal(plan.expenses.length, 0);
  assert.equal(plan.changed, 1);
  assert.deepEqual(plan.files.map((f) => [f.expense, f.attachment.id]), [["expense-1", two.id]]);
});

test("the download holds every older record and original file", async () => {
  const doc = attachment(1, "expense-1", "123456789");
  const older = records({ expenses: [expense("expense-1", "Hosting", 1200, [doc])] });
  setup({ older, synced: records(), files: { [doc.id]: "123456789" } });
  const { name, blob, lost } = await (await openStorage({}, uid)).older.download();
  assert.equal(name, "Velita-older-records.zip");
  assert.equal(lost, 0);
  const bytes = Buffer.from(await blob.arrayBuffer());
  assert.ok(bytes.includes(JSON.stringify({ rev: 4, data: older })));
  assert.ok(bytes.includes("files/1-file-1.txt123456789"));
  const single = new DataView(await (await zip([["a", new Blob(["123456789"])]])).arrayBuffer());
  assert.equal(single.getUint32(14, true), 0xcbf43926, "standard CRC-32 check value");

  setup({ older: records({ tasks: [task(84, "Browser only")] }), synced: records() });
  const plain = await (await openStorage({}, uid)).older.download();
  assert.equal(plain.name, "Velita-older-records.json");
  assert.equal(JSON.parse(await plain.blob.text()).data.tasks[0].title, "Browser only");
});
