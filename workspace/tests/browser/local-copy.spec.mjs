import { test, expect, fillLogin, saved, dialog, ada, ben, task, records } from "./harness.mjs";

const attachment = { id: "doc-00000000-0000-4000-8000-000000000001", title: "Receipt", kind: "Receipt", link: "expense-1",
  file: { name: "receipt.txt", size: 4 } };
const local = records({
  tasks: [task(1, "Saved in this browser")],
  expenses: [{ id: "expense-1", title: "Paper", type: "Purchase", date: "2026-01-05", amount: 1210, vat: 210, vatRate: "21%",
    currency: null, original: null, schedule: null, changes: [], attachments: [attachment] }]
});

/** Writes records the way the workspace did before syncing was switched on. */
async function saveInBrowser(page, uid, data, { withFile = true } = {}) {
  await page.goto("/404.html");
  await page.evaluate(({ uid, data, id, withFile }) => new Promise((resolve, reject) => {
    const request = indexedDB.open("velita-studio-v2", 1);
    request.onupgradeneeded = () => { request.result.createObjectStore("records"); request.result.createObjectStore("attachments"); };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const transaction = request.result.transaction(["records", "attachments"], "readwrite");
      transaction.objectStore("records").put({ rev: 3, data }, uid);
      if (withFile) transaction.objectStore("attachments").put(new Blob(["Paid"]), [uid, id]);
      transaction.oncomplete = () => { request.result.close(); resolve(); };
      transaction.onerror = () => reject(transaction.error);
    };
  }), { uid, data, id: attachment.id, withFile });
}

test("browser records and files are copied to an empty account", async ({ page, backend }) => {
  await saveInBrowser(page, ada.uid, local);
  await page.goto("/workspace/");
  await fillLogin(page, ada);
  await expect(page.locator("#content")).toContainText("Saved in this browser");
  await saved(page);
  expect(backend.record(ada.uid)).toEqual({ rev: 1, data: local });
  expect(backend.attachmentPaths(ada.uid)).toHaveLength(1);
});

test("browser records never replace records already in the account", async ({ page, backend }) => {
  backend.seed(ada.uid, records({ tasks: [task(1, "In the account")] }), 5);
  const before = backend.record(ada.uid);
  await saveInBrowser(page, ada.uid, local);
  await page.goto("/workspace/");
  await fillLogin(page, ada);
  await expect(page.locator("#content")).toContainText("In the account");
  expect(backend.record(ada.uid)).toEqual(before);
});

test("browser records are not copied into a different account", async ({ page, backend }) => {
  await saveInBrowser(page, ada.uid, local);
  await page.goto("/workspace/");
  await fillLogin(page, ben);
  await saved(page);
  await expect(page.locator("#content")).not.toContainText("Saved in this browser");
  expect(backend.record(ben.uid)).toBeNull();
  expect(backend.record(ada.uid)).toBeNull();
});

test("nothing is copied when a browser file is missing", async ({ page, backend }) => {
  await saveInBrowser(page, ada.uid, local, { withFile: false });
  await page.goto("/workspace/");
  await fillLogin(page, ada);
  await expect(page.locator("#message")).toContainText("Couldn’t open your workspace.");
  expect(backend.record(ada.uid)).toBeNull();
});

test("older browser records can be added beside synced ones, with their files", async ({ page, backend }) => {
  backend.seed(ada.uid, records({ tasks: [task(1, "In the account")] }), 5);
  await saveInBrowser(page, ada.uid, local);
  await page.goto("/workspace/");
  await fillLogin(page, ada);
  const notice = page.locator("#older-records");
  await expect(notice).toContainText("1 task and 1 expense");
  await notice.getByRole("button", { name: "Add to workspace" }).click();
  await dialog(page).getByRole("button", { name: "Add to workspace" }).click();
  await expect(notice).toBeHidden();
  await expect(page.locator("#content")).toContainText("Saved in this browser");
  const { rev, data } = backend.record(ada.uid);
  expect(rev).toBe(6);
  expect(data.tasks.map(({ id, title }) => [id, title])).toEqual([[1, "In the account"], [84, "Saved in this browser"]]);
  expect(data.expenses).toEqual(local.expenses);
  expect(backend.attachmentPaths(ada.uid)).toHaveLength(1);
  await page.reload();
  await saved(page);
  await expect(notice).toBeHidden();
});
