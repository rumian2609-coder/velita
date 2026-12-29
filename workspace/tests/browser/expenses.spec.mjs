import { test, expect, signIn, saved, badge, warning, dialog, ada, records } from "./harness.mjs";
import { readFile } from "node:fs/promises";

const expenses = (backend) => backend.record(ada.uid)?.data.expenses ?? [];
const amount = (page) => dialog(page).getByLabel(/^(Amount paid|First payment)/);
const choose = (page, group, option) => dialog(page).getByRole("radiogroup", { name: group })
  .locator("label", { hasText: option }).click();

async function openForm(page) {
  await page.getByRole("button", { name: "Add expense" }).click();
}
async function submit(page, name = "Add expense") {
  await dialog(page).getByRole("button", { name }).click();
}
async function addPurchase(page, title, euros, files = []) {
  await openForm(page);
  await dialog(page).getByLabel("Description").fill(title);
  await amount(page).fill(euros);
  if (files.length) await page.locator("#expense-picker").setInputFiles(files);
  await submit(page);
}
const textFile = (name, content) => ({ name, mimeType: "text/plain", buffer: Buffer.from(content) });

test("a purchase stores exact cents, included VAT and the Amsterdam date", async ({ page, backend }) => {
  await signIn(page, ada, "#finance");
  await openForm(page);
  await dialog(page).getByLabel("Description").fill("Desk lamp");
  await amount(page).fill("121,00");
  await expect(dialog(page).getByLabel("Included VAT (€)")).toHaveValue("21,00");
  await choose(page, "VAT rate", "9%");
  await expect(dialog(page).getByLabel("Included VAT (€)")).toHaveValue("9,99");
  await submit(page);
  await saved(page);
  expect(expenses(backend)).toEqual([{
    id: "expense-1", title: "Desk lamp", type: "Purchase", date: "2026-03-10", amount: 12100, vat: 999, vatRate: "9%",
    currency: null, original: null, schedule: null, changes: [], attachments: []
  }]);
});

test("totals separate subscriptions and VAT, and the ledger is newest first", async ({ page, backend }) => {
  const base = { vatRate: "21%", currency: null, original: null, schedule: null, changes: [], attachments: [] };
  backend.seed(ada.uid, records({ expenses: [
    { ...base, id: "expense-1", title: "Older", type: "Purchase", date: "2026-01-05", amount: 12100, vat: 2100 },
    { ...base, id: "expense-2", title: "Newer", type: "Subscription", date: "2026-02-01", amount: 1210, vat: 210, renewal: 1210,
      intro: null, schedule: { count: 1, unit: "month", frequency: "Monthly", label: "Monthly" } }
  ] }));
  await signIn(page, ada, "#finance");
  await expect(page.locator(".totals .card")).toHaveText([/Expenses€\s133,10/, /Subscriptions€\s12,10/, /VAT included€\s23,10/]);
  await expect(page.locator(".expense-title")).toHaveText(["Newer", "Older"]);
});

test("invalid amounts and excessive VAT are refused", async ({ page, backend }) => {
  await signIn(page, ada, "#finance");
  await openForm(page);
  await dialog(page).getByLabel("Description").fill("Bad amount");
  for (const value of ["0", "1,234", "abc", "-5"]) {
    await amount(page).fill(value);
    await submit(page);
    await expect(dialog(page), value).toBeVisible();
    expect(await amount(page).evaluate((input) => input.validity.valid), value).toBe(false);
  }
  await amount(page).fill("10,00");
  await dialog(page).getByLabel("Included VAT (€)").fill("10,01");
  await submit(page);
  await expect(dialog(page)).toBeVisible();
  expect(await dialog(page).getByLabel("Included VAT (€)").evaluate((input) => input.validationMessage))
    .toBe("Included VAT cannot exceed the amount paid.");
  expect(backend.record(ada.uid)).toBeNull();
});

test("a pasted Dutch amount with a thousands separator is understood", async ({ page, backend }) => {
  await signIn(page, ada, "#finance");
  await addPurchase(page, "Laptop", "1.234,50");
  await saved(page);
  expect(expenses(backend)[0].amount).toBe(123450);
});

test("amounts can be typed with a thousands separator, a decimal comma or a decimal dot", async ({ page, backend }) => {
  await signIn(page, ada, "#finance");
  await openForm(page);
  await dialog(page).getByLabel("Description").fill("Laptop");
  for (const [typed, shown] of [["12.50", "12,50"], ["12,5", "12,50"], ["1.234", "1234,00"], ["1.234,50", "1234,50"]]) {
    await amount(page).fill("");
    await amount(page).pressSequentially(typed);
    await amount(page).blur();
    await expect(amount(page), typed).toHaveValue(shown);
  }
  await expect(dialog(page).getByLabel("Included VAT (€)")).toHaveValue("214,25");
  await submit(page);
  await saved(page);
  expect(expenses(backend)[0].amount).toBe(123450);
});

test("a foreign purchase keeps the original amount beside the euros paid", async ({ page, backend }) => {
  await signIn(page, ada, "#finance");
  await openForm(page);
  await dialog(page).getByLabel("Description").fill("Fonts");
  await amount(page).fill("92,40");
  await dialog(page).locator("label.setting", { hasText: "Paid in another currency" }).click();
  await dialog(page).getByRole("button", { name: "More currencies" }).click();
  await dialog(page).getByLabel("Search currencies").fill("JPY");
  await dialog(page).getByRole("button", { name: /JPY/ }).last().click();
  await dialog(page).getByLabel("Original amount (JPY)").fill("15000");
  await submit(page);
  await saved(page);
  expect(expenses(backend)[0]).toMatchObject({ amount: 9240, currency: "JPY", original: 15000 });
});

test("a monthly subscription from the 31st renews on the last day of shorter months", async ({ page, backend }) => {
  await page.clock.setFixedTime(new Date("2026-02-10T10:00:00Z"));
  await signIn(page, ada, "#finance");
  await openForm(page);
  await choose(page, "Expense type", "Subscription");
  await dialog(page).getByLabel("Description").fill("Hosting");
  await amount(page).fill("10,00");
  await dialog(page).getByLabel("Expense date").fill("2026-01-31");
  await expect(page.locator("#due")).toContainText("28 Feb 2026");
  await submit(page);
  await saved(page);
  expect(expenses(backend)[0]).toMatchObject({ type: "Subscription", renewal: 1000,
    schedule: { frequency: "Monthly", count: 1, unit: "month" } });
  await page.clock.setFixedTime(new Date("2026-03-01T10:00:00Z"));
  await page.reload();
  await expect(page.locator(".expense-info small")).toContainText("31 Mar 2026");
});

test("a first term and a scheduled price change drive the renewal forecast", async ({ page, backend }) => {
  await signIn(page, ada, "#finance");
  await openForm(page);
  await choose(page, "Expense type", "Subscription");
  await dialog(page).getByLabel("Description").fill("Domain");
  await amount(page).fill("5,00");
  await choose(page, "Renewal frequency", "Yearly");
  await dialog(page).locator("label.setting", { hasText: "Different first payment" }).click();
  await dialog(page).getByLabel("First term length").fill("2");
  await dialog(page).getByLabel(/^Renewal price/).fill("20,00");
  await dialog(page).getByRole("button", { name: "Schedule price change" }).click();
  await dialog(page).getByLabel("Effective from").fill("2028-06-01");
  await dialog(page).getByLabel(/^New price/).fill("25,00");
  await submit(page);
  await saved(page);
  expect(expenses(backend)[0]).toMatchObject({ amount: 500, renewal: 2000, intro: { count: 2, unit: "year" },
    changes: [{ date: "2028-06-01", price: 2500 }] });
  await expect(page.locator(".expense-info small")).toHaveText(/Yearly · €\s20,00 on 10 Mar 2028€\s25,00 from 10 Mar 2029/);
});

test("editing an expense keeps its ID and attachments", async ({ page, backend }) => {
  await signIn(page, ada, "#finance");
  await addPurchase(page, "Paper", "12,10", [textFile("receipt.txt", "Paid in full")]);
  await saved(page);
  const [before] = expenses(backend);
  await page.getByRole("button", { name: "Edit expense Paper" }).click();
  await amount(page).fill("24,20");
  await submit(page, "Save changes");
  await expect.poll(() => expenses(backend)[0].amount).toBe(2420);
  expect(expenses(backend)).toEqual([{ ...before, amount: 2420, vat: 420 }]);
});

test("a multi-part attachment reaches another device intact and is fully removed when deleted", async ({ newProfile, backend }) => {
  const one = await (await newProfile()).newPage(), two = await (await newProfile()).newPage();
  // 13 parts of 384 KB: one more than fits in a single upload batch.
  const content = Buffer.alloc(384 * 1024 * 12 + 77, 0).map((_, i) => (i * 31 + (i >> 8)) % 251);
  await signIn(one, ada, "#finance");
  await addPurchase(one, "Contractor", "100,00", [{ name: "Invoice-7.pdf", mimeType: "application/pdf", buffer: content }]);
  await saved(one);
  const [document] = expenses(backend)[0].attachments;
  expect(document).toMatchObject({ kind: "Invoice", title: "Invoice-7", link: "expense-1",
    file: { name: "Invoice-7.pdf", size: content.length } });
  expect(backend.attachmentPaths(ada.uid)).toHaveLength(13);

  await signIn(two, ada, "#finance");
  await two.getByRole("button", { name: "View Invoice-7" }).click();
  const download = two.waitForEvent("download");
  await two.getByRole("button", { name: "Download original" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("Invoice-7.pdf");
  expect((await readFile(await file.path())).equals(content)).toBe(true);

  await two.getByRole("button", { name: "Delete file" }).click();
  await two.getByRole("button", { name: "Delete attachment" }).click();
  await expect.poll(() => expenses(backend)[0].attachments).toEqual([]);
  expect(backend.attachmentPaths(ada.uid)).toEqual([]);
});

test("text attachments preview as plain text and can be relabelled", async ({ page, backend }) => {
  await signIn(page, ada, "#finance");
  await addPurchase(page, "Paper", "12,10", [textFile("receipt.txt", "<b>Paid</b>")]);
  await saved(page);
  await page.reload();
  await page.getByRole("button", { name: "View receipt" }).click();
  await expect(page.locator("#doc-preview pre")).toHaveText("<b>Paid</b>");
  await page.getByRole("button", { name: "Edit attachment" }).click();
  await dialog(page).getByLabel("File label").fill("Paper receipt");
  await dialog(page).getByLabel("File type").selectOption("Contract");
  await dialog(page).getByRole("button", { name: "Save changes" }).click();
  await expect.poll(() => expenses(backend)[0].attachments[0]).toMatchObject({ title: "Paper receipt", kind: "Contract" });
  expect(backend.attachmentPaths(ada.uid)).toHaveLength(1);
});

test("empty, oversized and unsupported files are refused", async ({ page }) => {
  await signIn(page, ada, "#finance");
  await openForm(page);
  for (const file of [textFile("empty.txt", ""), textFile("script.html", "<p>"),
    { name: "big.pdf", mimeType: "application/pdf", buffer: Buffer.alloc(20_000_001) }]) {
    await page.locator("#expense-picker").setInputFiles(file);
    await expect(page.locator(".file-warning"), file.name).toContainText("Choose nonempty files.");
    await expect(page.locator(".file-edit")).toHaveCount(0);
    await page.locator("#expense-picker").setInputFiles(textFile("good.txt", "ok"));
    await expect(page.locator(".file-warning")).toBeEmpty();
    await page.getByRole("button", { name: "Remove good.txt" }).click();
  }
});

test("a failed upload does not save an expense that points to a missing file", async ({ page, backend }) => {
  await signIn(page, ada, "#finance");
  backend.failNext("commit", "unavailable");
  await addPurchase(page, "Paper", "12,10", [textFile("receipt.txt", "Paid")]);
  await expect(badge(page)).toHaveText("Unsaved");
  expect(backend.record(ada.uid)).toBeNull();
  await warning(page).getByRole("button", { name: "Try again" }).click();
  await saved(page);
  expect(expenses(backend)[0].attachments).toHaveLength(1);
  expect(backend.attachmentPaths(ada.uid)).toHaveLength(1);
});

test("a conflicting save leaves no orphaned attachment parts", async ({ newProfile, backend }) => {
  backend.seed(ada.uid, records());
  const one = await (await newProfile()).newPage(), two = await (await newProfile()).newPage();
  await signIn(one, ada, "#finance");
  await signIn(two, ada, "#finance");
  await addPurchase(one, "Winner", "10,00");
  await saved(one);
  await addPurchase(two, "Loser", "10,00", [textFile("receipt.txt", "Paid")]);
  await expect(warning(two)).toContainText("Newer records exist.");
  expect(backend.attachmentPaths(ada.uid)).toEqual([]);
});

test("an attachment uploaded just before a conflict is removed again", async ({ newProfile, backend }) => {
  backend.seed(ada.uid, records());
  const one = await (await newProfile()).newPage(), two = await (await newProfile()).newPage();
  await signIn(one, ada, "#finance");
  await signIn(two, ada, "#finance");
  const upload = backend.holdNext("commit");
  await addPurchase(two, "Loser", "10,00", [textFile("receipt.txt", "Paid")]);
  await upload.reached;
  await addPurchase(one, "Winner", "10,00", [textFile("winner.txt", "Paid")]);
  await saved(one);
  upload.release();
  await expect(warning(two)).toContainText("Newer records exist.");
  const kept = expenses(backend).flatMap((expense) => expense.attachments.map(({ id }) => `velitaStaff/${ada.uid}/attachments/${id}-0`));
  expect(kept).toHaveLength(1);
  await expect.poll(() => backend.attachmentPaths(ada.uid)).toEqual(kept);
});

test("a conflict never removes a file that a save with a lost reply delivered", async ({ newProfile, backend }) => {
  backend.seed(ada.uid, records());
  const one = await (await newProfile()).newPage(), two = await (await newProfile()).newPage();
  await signIn(one, ada, "#finance");
  // The upload is the first commit. Its record is the second, and that reply is lost.
  const upload = backend.holdNext("commit");
  await addPurchase(one, "Paper", "12,10", [textFile("receipt.txt", "Paid")]);
  await upload.reached;
  backend.failNext("commit", "unavailable", { applied: true, after: 1 });
  upload.release();
  await expect(badge(one)).toHaveText("Unsaved");
  await signIn(two, ada, "#finance");
  await addPurchase(two, "Pens", "5,00");
  await saved(two);
  await warning(one).getByRole("button", { name: "Try again" }).click();
  await expect(warning(one)).toContainText("Newer records exist.");
  expect(expenses(backend).map(({ title }) => title)).toEqual(["Pens", "Paper"]);
  expect(backend.attachmentPaths(ada.uid)).toHaveLength(1);
});
