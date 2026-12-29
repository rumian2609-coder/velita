import { readFile } from "node:fs/promises";
import { test, expect, signIn, saved, dialog, ada, records } from "./harness.mjs";

test("a downloaded backup restores records and files into an emptied workspace", async ({ newProfile, backend }) => {
  const id = "doc-00000000-0000-4000-8000-000000000001";
  const data = records({
    tasks: [{ id: 1, title: "Plan launch", status: "Verify", phase: "Launch", priority: "Critical", effort: "—", time: "—" }],
    notes: [{ title: "Idea", text: "Keep this" }],
    expenses: [{ id: "expense-1", title: "Paper", type: "Purchase", date: "2026-01-05", amount: 1210, vat: 210, vatRate: "21%",
      currency: null, original: null, schedule: null, changes: [],
      attachments: [{ id, title: "Receipt", kind: "Receipt", link: "expense-1", file: { name: "receipt.txt", size: 4 } }] }]
  });
  backend.seed(ada.uid, data);
  backend.documents.set(`velitaStaff/${ada.uid}/attachments/${id}-0`,
    { data: { body: { base64: Buffer.from("Paid").toString("base64") } }, version: 1 });

  const first = await (await newProfile()).newPage();
  await signIn(first);
  await first.locator("#save-badge").click();
  const download = first.waitForEvent("download");
  await dialog(first).getByRole("button", { name: "Download backup" }).click();
  const file = await (await download).path();
  await expect(dialog(first)).toContainText("Your backup is ready with your records and 1 attached file.");

  backend.documents.clear();
  const second = await (await newProfile()).newPage();
  await signIn(second);
  await second.getByRole("button", { name: "Restore a backup" }).click();
  await dialog(second).getByLabel("Backup file").setInputFiles({ name: "Velita-backup.zip", mimeType: "application/zip",
    buffer: await readFile(file) });
  await expect(dialog(second)).toContainText("1 task, 1 note, 1 expense and 1 attached file ready to restore.");
  await dialog(second).getByRole("button", { name: /^Restore/ }).click();
  await expect.poll(() => backend.record(ada.uid)?.rev).toBe(1);
  await saved(second);

  const restored = backend.record(ada.uid).data;
  expect(restored.tasks).toEqual(data.tasks);
  expect(restored.notes).toEqual(data.notes);
  expect(restored.expenses).toMatchObject([{ title: "Paper", amount: 1210, attachments: [{ title: "Receipt", kind: "Receipt" }] }]);
  const [part] = backend.attachmentPaths(ada.uid);
  expect(Buffer.from(backend.documents.get(part).data.body.base64, "base64").toString()).toBe("Paid");
});
