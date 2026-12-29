import { test, expect, signIn, addTask, saved, badge, warning, dialog, refocus, ada, task, records } from "./harness.mjs";
import { readFile } from "node:fs/promises";

const titles = (backend) => backend.record(ada.uid).data.tasks.map(({ title }) => title);

/** Two browsers signed in to the same account, both showing the same revision. */
async function twoDevices(newProfile, backend, data) {
  backend.seed(ada.uid, records(data));
  const pages = [];
  for (let i = 0; i < 2; i++) {
    const page = await (await newProfile()).newPage();
    await signIn(page);
    await saved(page);
    pages.push(page);
  }
  return pages;
}

test("tasks are added, edited, completed and undone in the synced record", async ({ page, backend }) => {
  await signIn(page);
  await addTask(page, "Write tests");
  await saved(page);
  expect(backend.record(ada.uid)).toMatchObject({ rev: 1, data: { tasks: [{ id: 84, title: "Write tests", status: "To do" }] } });

  await page.getByRole("button", { name: /^Write tests/ }).click();
  await dialog(page).getByLabel("Task name").fill("Write <b>more</b> tests");
  await dialog(page).getByLabel("Status").selectOption("Verify");
  await dialog(page).getByRole("button", { name: "Apply changes" }).click();
  await expect.poll(() => backend.record(ada.uid).data.tasks[0]).toMatchObject({ title: "Write <b>more</b> tests", status: "Verify" });
  await expect(page.locator(".taskname")).toHaveText("Write <b>more</b> tests");

  await page.getByRole("checkbox").click();
  await expect.poll(() => backend.record(ada.uid).data.tasks[0].status).toBe("Done");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect.poll(() => backend.record(ada.uid).data.tasks[0].status).toBe("Verify");
});

test("notes are added and edited in the synced record", async ({ page, backend }) => {
  await signIn(page, ada, "#notes");
  await page.getByRole("button", { name: "New note" }).click();
  await dialog(page).getByLabel("Title").fill("Idea");
  await dialog(page).getByLabel("Note", { exact: true }).fill("First line\nSecond line");
  await dialog(page).getByRole("button", { name: "Add note" }).click();
  await expect.poll(() => backend.record(ada.uid)?.data.notes).toEqual([{ title: "Idea", text: "First line\nSecond line" }]);
  await page.getByRole("button", { name: /Idea/ }).click();
  await dialog(page).getByLabel("Title").fill("Better idea");
  await dialog(page).getByRole("button", { name: "Apply changes" }).click();
  await expect.poll(() => backend.record(ada.uid).data.notes).toEqual([{ title: "Better idea", text: "First line\nSecond line" }]);
});

test("a change made while another is saving is saved as well", async ({ page, backend }) => {
  await signIn(page);
  const hold = backend.holdNext("commit");
  await addTask(page, "First");
  await hold.reached;
  await expect(badge(page)).toHaveText("Saving…");
  await addTask(page, "Second");
  hold.release();
  await saved(page);
  expect(titles(backend)).toEqual(["Second", "First"]);
  expect(backend.record(ada.uid).rev).toBe(2);
});

test("a failed save keeps the edit and Try again saves it once", async ({ page, backend }) => {
  await signIn(page);
  backend.failNext("commit", "unavailable");
  await addTask(page, "Keep me");
  await expect(warning(page)).toContainText("Not saved. Keep this tab open");
  await expect(badge(page)).toHaveText("Unsaved");
  await expect(page.locator("#content")).toContainText("Keep me");
  expect(backend.record(ada.uid)).toBeNull();
  await warning(page).getByRole("button", { name: "Try again" }).click();
  await saved(page);
  await expect(warning(page)).toBeHidden();
  expect(titles(backend)).toEqual(["Keep me"]);
});

test("an unsaved change is saved when the connection returns", async ({ page, backend }) => {
  await signIn(page);
  backend.failNext("commit", "unavailable");
  await addTask(page, "Offline edit");
  await expect(badge(page)).toHaveText("Unsaved");
  await page.evaluate(() => { window.dispatchEvent(new Event("online")); });
  await saved(page);
  expect(titles(backend)).toEqual(["Offline edit"]);
});

test("a save whose reply was lost is recognised on retry", async ({ page, backend }) => {
  await signIn(page);
  backend.failNext("commit", "unavailable", { applied: true });
  await addTask(page, "Saved silently");
  await expect(badge(page)).toHaveText("Unsaved");
  await warning(page).getByRole("button", { name: "Try again" }).click();
  await saved(page);
  expect(backend.record(ada.uid).rev).toBe(1);
  expect(titles(backend)).toEqual(["Saved silently"]);
});

test("edits after saves whose replies were lost are not a conflict with themselves", async ({ page, backend }) => {
  await signIn(page);
  backend.failNext("commit", "unavailable", { applied: true });
  await addTask(page, "Saved silently");
  await expect(badge(page)).toHaveText("Unsaved");
  backend.failNext("commit", "unavailable", { applied: true });
  await addTask(page, "Lost again");
  await expect.poll(() => backend.record(ada.uid).rev).toBe(2);
  await expect(badge(page)).toHaveText("Unsaved");
  await addTask(page, "Edited afterwards");
  await saved(page);
  expect(backend.record(ada.uid).rev).toBe(3);
  expect(titles(backend)).toEqual(["Edited afterwards", "Lost again", "Saved silently"]);
});

test("another device's change after a lost reply is still a conflict", async ({ newProfile, backend }) => {
  const [one, two] = await twoDevices(newProfile, backend, { tasks: [task(1, "Shared")] });
  backend.failNext("commit", "unavailable", { applied: true });
  await addTask(one, "Saved silently");
  await expect(badge(one)).toHaveText("Unsaved");
  await refocus(two);
  await expect(two.locator("#content")).toContainText("Saved silently");
  await addTask(two, "From device two");
  await saved(two);
  await addTask(one, "Edited afterwards");
  await expect(warning(one)).toContainText("Newer records exist.");
  expect(titles(backend)).toEqual(["From device two", "Saved silently", "Shared"]);
});

test("another device's change appears on return and within 30 seconds", async ({ newProfile, backend }) => {
  const [one, two] = await twoDevices(newProfile, backend, { tasks: [task(1, "Shared")] });
  await addTask(one, "From device one");
  await saved(one);
  await expect(two.locator("#content")).not.toContainText("From device one");
  await refocus(two);
  await expect(two.locator("#content")).toContainText("From device one");
  await addTask(one, "Another from device one");
  await saved(one);
  await two.clock.runFor(30_000);
  await expect(two.locator("#content")).toContainText("Another from device one");
});

test("a background refresh never replaces a form that is being edited", async ({ newProfile, backend }) => {
  const [one, two] = await twoDevices(newProfile, backend, { tasks: [task(1, "Shared")] });
  await two.getByRole("button", { name: /^Shared/ }).click();
  await dialog(two).getByLabel("Task name").fill("Half-typed");
  await addTask(one, "From device one");
  await saved(one);
  const reads = backend.calls.length;
  await two.clock.runFor(30_000);
  await expect(dialog(two).getByLabel("Task name")).toHaveValue("Half-typed");
  expect(backend.calls.length).toBe(reads);
});

test("a stale edit is refused, kept on screen and downloadable, then the latest can be loaded", async ({ newProfile, backend }) => {
  const [one, two] = await twoDevices(newProfile, backend, { tasks: [task(1, "Original")] });
  await one.getByRole("button", { name: /^Original/ }).click();
  await two.getByRole("button", { name: /^Original/ }).click();
  await dialog(one).getByLabel("Task name").fill("Edited on one");
  await dialog(one).getByRole("button", { name: "Apply changes" }).click();
  await saved(one);
  await dialog(two).getByLabel("Task name").fill("Edited on two");
  await dialog(two).getByRole("button", { name: "Apply changes" }).click();
  await expect(warning(two)).toContainText("Newer records exist.");
  await expect(badge(two)).toHaveText("Unsaved");
  await expect(two.locator("#content")).toContainText("Edited on two");
  expect(titles(backend)).toEqual(["Edited on one"]);

  const download = two.waitForEvent("download");
  await warning(two).getByRole("button", { name: "Download unsaved records" }).click();
  const backup = JSON.parse(await readFile(await (await download).path(), "utf8"));
  expect(backup.data.tasks[0].title).toBe("Edited on two");

  // A further edit must not sneak the stale copy past the check.
  await addTask(two, "Second stale edit");
  await expect(badge(two)).toHaveText("Unsaved");
  expect(titles(backend)).toEqual(["Edited on one"]);

  two.on("dialog", (prompt) => prompt.accept());
  await warning(two).getByRole("button", { name: "Load latest" }).click();
  await expect(two.locator("#content")).toContainText("Edited on one");
  await expect(two.locator("#content")).not.toContainText("Edited on two");
});

test("two saves at the same moment cannot both win", async ({ newProfile, backend }) => {
  const [one, two] = await twoDevices(newProfile, backend, { tasks: [task(1, "Shared")] });
  const hold = backend.holdNext("commit");
  await addTask(one, "Slow save");
  await hold.reached;
  await addTask(two, "Fast save");
  await saved(two);
  hold.release();
  await expect(warning(one)).toContainText("Newer records exist.");
  expect(titles(backend)).toEqual(["Fast save", "Shared"]);
});

test("records over the size limit are refused with an explanation and nothing is written", async ({ page, backend }) => {
  const notes = Array.from({ length: 49 }, (_, i) => ({ title: `Note ${i}`, text: "x".repeat(19_990) }));
  backend.seed(ada.uid, records({ notes }));
  await signIn(page);
  await addTask(page, "y".repeat(160));
  await saved(page);
  const before = backend.record(ada.uid);
  await page.getByRole("button", { name: "Notes", exact: true }).click();
  await page.getByRole("button", { name: "New note" }).click();
  await dialog(page).getByLabel("Title").fill("Too much");
  await dialog(page).getByLabel("Note", { exact: true }).fill("z".repeat(20_000));
  await dialog(page).getByRole("button", { name: "Add note" }).click();
  await expect(warning(page)).toContainText("Records are too large to save.");
  expect(backend.record(ada.uid)).toEqual(before);
});

test("a checklist import skips duplicate titles and keeps existing records", async ({ page, backend }) => {
  backend.seed(ada.uid, records({ tasks: [task(1, "Already here")], notes: [{ title: "Keep", text: "Me" }] }));
  await signIn(page);
  await page.locator("#save-badge").click();
  await page.getByRole("button", { name: "Import checklist" }).click();
  const file = (tasks) => ({ name: "list.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ tasks })) });
  await page.getByLabel("Checklist file").setInputFiles(file([{ id: 1, title: "Broken", status: "Nope" }]));
  await expect(page.locator("#list-status")).toHaveText("Choose a valid Velita checklist JSON file.");
  await page.getByLabel("Checklist file").setInputFiles(file([task(1, "already HERE"), task(1, "New one")]));
  await expect(page.locator("#list-status")).toHaveText("1 new tasks ready to import.");
  await page.getByRole("button", { name: "Import tasks" }).click();
  await saved(page);
  const { tasks, notes } = backend.record(ada.uid).data;
  expect(tasks.map(({ id, title }) => [id, title])).toEqual([[1, "Already here"], [84, "New one"]]);
  expect(notes).toEqual([{ title: "Keep", text: "Me" }]);
});
