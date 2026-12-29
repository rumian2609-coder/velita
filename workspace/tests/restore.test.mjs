import test from "node:test";
import assert from "node:assert/strict";
import { createBackup, openBackup, attachFiles, parseBackup, planRestore, nextExpenseId } from "../assets/studio-restore.mjs";
import { attachSites, parseCustomers, planCustomers } from "../assets/customer-backup.mjs";

const choices = {
  phases: ["Business", "Product", "Legal & security"],
  priorities: ["Critical", "Recommended", "If applicable", "After launch"]
};
const clone = (value) => JSON.parse(JSON.stringify(value));
const empty = () => ({ tasks: [], notes: [], expenses: [] });
const file = { id: "doc-00000000-0000-4000-8000-000000000001", file: { name: "hosting.pdf", size: 9 }, link: "expense-2", title: "hosting", kind: "Invoice" };

// The shape written by "Download records" in assets/studio.mjs.
function download() {
  return {
    rev: 7,
    data: {
      tasks: [
        { title: "Draft terms", status: "Verify", priority: "Critical", phase: "Legal & security", id: 84 },
        { id: 3, title: "Register <studio>", status: "Done", phase: "Business", priority: "Recommended", effort: "2h", time: "1 week" }
      ],
      notes: [{ title: "Idea", text: "Line one\nLine two" }],
      expenses: [
        {
          id: "expense-2", title: "Hosting", type: "Subscription", date: "2026-01-31", amount: 1210, vat: 210, vatRate: "21%",
          currency: "USD", original: 1300, schedule: { count: 1, unit: "month", frequency: "Monthly", label: "Monthly" },
          intro: { count: 2, unit: "year" }, renewal: 1500, changes: [{ date: "2027-06-01", price: 1700 }], attachments: [clone(file)]
        },
        {
          id: "expense-1", title: "Desk", type: "Purchase", date: "2026-02-01", amount: 5000, vat: 0, vatRate: "0%",
          currency: null, original: null, schedule: null, changes: [], attachments: []
        }
      ],
      compact: false,
      historyLog: [{ type: "Task added", name: "Draft terms", time: "1 Feb · 10:00" }]
    }
  };
}
const plan = (backup, current = empty()) => planRestore(parseBackup(JSON.stringify(backup), choices), current);
function apply(current, result) {
  return {
    tasks: [...current.tasks, ...result.tasks],
    notes: [...current.notes, ...result.notes],
    expenses: [...current.expenses, ...result.expenses]
  };
}

test("a download restores every task, note and expense into an empty workspace", () => {
  const backup = download();
  const result = plan(backup);
  assert.deepEqual(result.tasks, backup.data.tasks);
  assert.deepEqual(result.notes, backup.data.notes);
  assert.deepEqual(result.expenses, backup.data.expenses.map((expense) => ({ ...expense, attachments: [] })));
  assert.deepEqual(result.attachments.map(({ name, expense }) => [name, expense.id]), [["hosting.pdf", "expense-2"]]);
  assert.equal(result.same, 0);
  assert.deepEqual(result.kept, []);
});

test("restoring the same download twice adds nothing", () => {
  const backup = download();
  const restored = apply(empty(), plan(backup));
  const again = plan(backup, restored);
  assert.deepEqual([again.tasks, again.notes, again.expenses, again.attachments, again.kept], [[], [], [], [], []]);
  assert.equal(again.same, 5);
});

test("genuine duplicates inside a download are all restored", () => {
  const backup = download();
  backup.data.tasks.push({ ...backup.data.tasks[0], id: 85 });
  backup.data.notes.push(clone(backup.data.notes[0]));
  backup.data.expenses.push({ ...clone(backup.data.expenses[1]), id: "expense-3" });
  const result = plan(backup);
  assert.deepEqual([result.tasks.length, result.notes.length, result.expenses.length], [3, 2, 3]);
});

test("edited records keep their current version and are named", () => {
  const backup = download();
  const current = clone(backup.data);
  current.tasks[0].status = "Done";
  current.expenses[0].amount = 2420;
  current.notes[0].text = "Rewritten";
  const before = clone(current);
  const result = plan(backup, current);
  assert.deepEqual(current, before, "planning must not touch existing records");
  assert.deepEqual(result.tasks, []);
  assert.deepEqual(result.expenses, []);
  assert.deepEqual(result.attachments, []);
  assert.deepEqual(result.kept, ["Draft terms", "Hosting"]);
  assert.deepEqual(result.notes, backup.data.notes, "the older note is added next to the rewritten one");
});

test("different records with the same number are added under a free number", () => {
  const backup = download();
  const current = empty();
  current.tasks.push({ id: 84, title: "Something else", status: "To do", phase: "Product", priority: "Critical" });
  current.expenses.push({ ...clone(backup.data.expenses[1]), id: "expense-1", title: "Lamp" });
  const merged = apply(current, plan(backup, current));
  assert.equal(new Set(merged.tasks.map(({ id }) => id)).size, 3);
  assert.equal(new Set(merged.expenses.map(({ id }) => id)).size, 3);
  assert.equal(merged.tasks[0].title, "Something else");
  assert.equal(merged.expenses[0].title, "Lamp");
});

test("a new expense never reuses a number after a restore leaves a gap", () => {
  assert.equal(nextExpenseId([]), "expense-1");
  assert.equal(nextExpenseId([{ id: "expense-1" }, { id: "expense-3" }]), "expense-4");
});

test("files that are not a records download are refused", () => {
  for (const text of ["", "{", "null", "[]", "{}", '{"tasks":[]}', '{"data":{"tasks":[],"notes":[]}}', '{"data":{"tasks":{},"notes":[],"expenses":[]}}']) {
    assert.throws(() => parseBackup(text, choices), { code: "backup" }, text);
  }
});

test("one invalid record refuses the whole file and says which", () => {
  const cases = [
    [(d) => { d.tasks[1].status = "Later"; }, /Task 2 .* status/],
    [(d) => { d.tasks[0].id = "84"; }, /Task 1 .* number/],
    [(d) => { d.tasks[0] = null; }, /Task 1 .* format/],
    [(d) => { d.notes[0].text = 5; }, /Note 1 .* text/],
    [(d) => { d.expenses[0].id = 'expense-1" onclick="x'; }, /Expense 1 .* number/],
    [(d) => { d.expenses[1].date = "2026-02-30"; }, /Expense 2 .* date/],
    [(d) => { d.expenses[1].amount = 12.5; }, /Expense 2 .* amount/],
    [(d) => { d.expenses[1].vat = 5001; }, /Expense 2 .* VAT/],
    [(d) => { d.expenses[0].currency = '"><b'; }, /Expense 1 .* currency/],
    [(d) => { d.expenses[0].schedule.count = 0; }, /Expense 1 .* schedule/],
    [(d) => { d.expenses[0].changes[0].date = "2026-01-01"; }, /Expense 1 .* price changes/],
    [(d) => { d.expenses[0].attachments[0].file.name = "run.html"; }, /Expense 1 .* attachment/],
    [(d) => { d.expenses[0].attachments[0].file.size = 20000001; }, /Expense 1 .* attachment/],
    [(d) => { delete d.expenses[1].attachments; }, /Expense 2 .* attachment/]
  ];
  for (const [damage, message] of cases) {
    const backup = download();
    damage(backup.data);
    assert.throws(() => parseBackup(JSON.stringify(backup), choices), (error) => error.code === "backup" && message.test(error.message), String(message));
  }
});

test("unknown fields are not carried into the workspace", () => {
  const backup = download();
  backup.data.tasks[0].html = "<b>";
  backup.data.expenses[1].extra = { nested: true };
  const result = plan(backup);
  assert.ok(!("html" in result.tasks[0]));
  assert.ok(!("extra" in result.expenses[1]));
});

const content = new Blob(["%PDF-1.7\n"]);
async function restoreFrom(blob, current = empty()) {
  const opened = await openBackup(blob);
  return attachFiles(planRestore(parseBackup(opened.text, choices), current), opened.read);
}

test("a backup with files restores each file onto its expense", async () => {
  const backup = download();
  const { blob, count, missing } = await createBackup(JSON.stringify(backup), async () => content);
  assert.equal(count, 1);
  assert.deepEqual(missing, []);
  const result = await restoreFrom(blob);
  assert.deepEqual(result.tasks, backup.data.tasks);
  assert.deepEqual(result.missing, []);
  const [attachment] = result.expenses[0].attachments;
  assert.equal(await attachment.file.text(), "%PDF-1.7\n");
  assert.equal(attachment.file.name, "hosting.pdf");
  assert.deepEqual([attachment.title, attachment.kind, attachment.link], ["hosting", "Invoice", "expense-2"]);
  assert.match(attachment.id, /^doc-[a-f0-9-]{36}$/);
  assert.notEqual(attachment.id, file.id, "a restored file must not reuse a stored file's ID");
});

test("a file follows its expense when the expense gets a new number", async () => {
  const { blob } = await createBackup(JSON.stringify(download()), async () => content);
  const current = empty();
  current.expenses.push({ ...download().data.expenses[1], id: "expense-2", title: "Lamp" });
  const [hosting] = (await restoreFrom(blob, current)).expenses;
  assert.notEqual(hosting.id, "expense-2");
  assert.equal(hosting.attachments[0].link, hosting.id);
});

test("files that cannot be read are reported on download and on restore", async () => {
  const { blob, count, missing } = await createBackup(JSON.stringify(download()), async () => { throw Error("offline"); });
  assert.equal(count, 0);
  assert.deepEqual(missing, [{ name: "hosting.pdf", owner: "Hosting" }]);
  const result = await restoreFrom(blob);
  assert.deepEqual(result.missing, missing);
  assert.deepEqual(result.expenses[0].attachments, []);
});

test("a records-only download still restores and lists its files", async () => {
  const result = await restoreFrom(new Blob([JSON.stringify(download())]));
  assert.equal(result.expenses.length, 2);
  assert.deepEqual(result.missing, [{ name: "hosting.pdf", owner: "Hosting" }]);
});

test("damaged, truncated and unrelated ZIP files are refused", async () => {
  const { blob } = await createBackup(JSON.stringify(download()), async () => content);
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const at = Buffer.from(bytes).indexOf("%PDF-1.7");
  const changed = bytes.slice();
  changed[at] ^= 1;
  await assert.rejects(restoreFrom(new Blob([changed])), { code: "backup" });
  await assert.rejects(restoreFrom(blob.slice(0, blob.size - 30)), { code: "backup" });
  await assert.rejects(restoreFrom(blob.slice(0, 200)), { code: "backup" });
  const { writeArchive } = await import("../assets/studio-archive.mjs");
  await assert.rejects(restoreFrom(await writeArchive([{ name: "a.txt", blob: content }])), { code: "backup" });
});

// The shape customers-store.mjs loads.
const customers = () => [
  {
    id: "Shop1", name: "Madelief", username: "madelief", pin: "0042", created: 1000, active: true, seen: 2000,
    site: { type: "file", name: "shop.html", rev: 5 }, notes: [{ id: "N1", tag: "Like", text: "Lovely", done: false, read: true, at: 1500 }]
  },
  { id: "Cafe1", name: "Café", username: "cafe", pin: "1234", created: 900, active: false, seen: null, site: { type: "link", url: "https://cafe.example/" }, notes: [] }
];
const backupWith = (list, getSite = async () => "<h1>Hé</h1>") =>
  createBackup(JSON.stringify(download()), async () => content, undefined, list, getSite);

test("customers come back with their login, website and notes", async () => {
  const { blob, count, missing } = await backupWith(customers());
  assert.equal(count, 1, "demo websites are not counted as attached files");
  assert.deepEqual(missing, []);
  const opened = await openBackup(blob);
  const { added, here } = planCustomers(parseCustomers(opened.customers), []);
  assert.deepEqual(await attachSites(added, opened.readSite), []);
  const expected = customers();
  expected[0].site = { type: "file", name: "shop.html", html: "<h1>Hé</h1>" };
  assert.deepEqual(added, expected);
  assert.equal(here, 0);
});

test("a customer with a username or ID already in use is left alone", () => {
  const plan = (existing) => planCustomers(customers(), existing).added.map(({ id }) => id);
  assert.deepEqual(plan(customers()), []);
  assert.deepEqual(plan([{ id: "Other", username: "madelief" }]), ["Cafe1"]);
  assert.deepEqual(plan([{ id: "Cafe1", username: "renamed" }]), ["Shop1"]);
});

test("a demo website that cannot be read is reported, and its customer still returns", async () => {
  const { blob, missing } = await backupWith(customers(), async () => "");
  assert.deepEqual(missing, [{ name: "shop.html", owner: "Madelief" }]);
  const opened = await openBackup(blob);
  const list = parseCustomers(opened.customers);
  assert.deepEqual(await attachSites(list, opened.readSite), missing);
  assert.equal(list[0].site, null);
});

test("backups without customers still open", async () => {
  const { blob } = await createBackup(JSON.stringify(download()), async () => content);
  assert.equal((await openBackup(blob)).customers, null);
  assert.equal((await openBackup(new Blob([JSON.stringify(download())]))).customers, null);
});

test("invalid customers are refused", () => {
  const cases = [
    [(c) => { c.id = '"><b'; }, /ID/], [(c) => { c.username = "Bad Name"; }, /username/], [(c) => { c.pin = "12"; }, /PIN/],
    [(c) => { c.active = "yes"; }, /login/], [(c) => { c.site = { type: "link", url: "javascript:alert(1)" }; }, /website/],
    [(c) => { c.notes[0].tag = "Other"; }, /note/], [(c) => { c.username = "cafe"; }, /share the same username/]
  ];
  for (const [damage, message] of cases) {
    const list = customers();
    damage(list[0]);
    assert.throws(() => parseCustomers(JSON.stringify({ customers: list })), (error) => error.code === "backup" && message.test(error.message), String(message));
  }
  assert.throws(() => parseCustomers("{}"), { code: "backup" });
});
