import test from "node:test";
import assert from "node:assert/strict";
import { parseBackup, planRestore, nextExpenseId } from "../assets/studio-restore.mjs";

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
  assert.deepEqual(result.files, [{ name: "hosting.pdf", expense: "Hosting" }]);
  assert.equal(result.same, 0);
  assert.deepEqual(result.kept, []);
});

test("restoring the same download twice adds nothing", () => {
  const backup = download();
  const restored = apply(empty(), plan(backup));
  const again = plan(backup, restored);
  assert.deepEqual([again.tasks, again.notes, again.expenses, again.files, again.kept], [[], [], [], [], []]);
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
  assert.deepEqual(result.files, []);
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
