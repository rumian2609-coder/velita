import { test, expect, signIn, fillLogin, addTask, saved, badge, dialog, refocus, ada, ben, task, records } from "./harness.mjs";

test("a wrong password is refused and leaves the sign-in form usable", async ({ page, backend }) => {
  await page.goto("/workspace/");
  await fillLogin(page, { ...ada, password: "wrong" });
  await expect(page.locator("#message")).toHaveText("Check your work email and password, then try again.");
  await expect(page.locator("#login")).toBeEnabled();
  await expect(page.locator("#content")).toHaveCount(0);
  expect(backend.calls.filter(({ op }) => op !== "signIn")).toEqual([]);
  await fillLogin(page, ada);
  await saved(page);
});

test("connection and rate-limit sign-in errors are explained", async ({ page, backend }) => {
  await page.goto("/workspace/");
  backend.failNext("signIn", "auth/network-request-failed");
  await fillLogin(page, ada);
  await expect(page.locator("#message")).toHaveText("Check your connection and try again.");
  backend.failNext("signIn", "auth/too-many-requests");
  await fillLogin(page, ada);
  await expect(page.locator("#message")).toContainText("Too many attempts.");
});

test("a password reset returns to the workspace and does not reveal unknown accounts", async ({ page, backend, site }) => {
  await page.goto("/workspace/");
  const answer = "If that email has a workspace account, a reset link is on its way.";
  await page.getByLabel("Work email").fill(ada.email);
  await page.locator("#forgot").click();
  await expect(page.locator("#message")).toHaveText(answer);
  expect(backend.resets).toEqual([{ email: ada.email, url: `${site}/workspace/` }]);
  backend.failNext("reset", "auth/user-not-found");
  await page.getByLabel("Work email").fill("nobody@example.test");
  await page.locator("#forgot").click();
  await expect(page.locator("#message")).toHaveText(answer);
});

test("signing in opens the linked page and survives a reload", async ({ page, backend }) => {
  backend.seed(ada.uid, records({ notes: [{ title: "Ada's note", text: "Private" }] }));
  await signIn(page, ada, "#notes");
  await expect(page.getByRole("heading", { name: "Ada's note" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Ada's note" })).toBeVisible();
});

test("signing out removes the records from the page and requires a new sign-in", async ({ page, backend }) => {
  backend.seed(ada.uid, records({ tasks: [task(1, "Ada's secret")] }));
  await signIn(page);
  await expect(page.locator("body")).toContainText("Ada's secret");
  await page.getByRole("button", { name: "Workspace preferences" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.locator("#login")).toBeEnabled();
  await expect(page.locator("body")).not.toContainText("Ada's secret");
  await page.reload();
  await expect(page.locator("#login")).toBeEnabled();
});

test("signing out is held back while a change is unsaved", async ({ page, backend }) => {
  await signIn(page);
  backend.failNext("commit", "unavailable");
  await addTask(page, "Not saved yet");
  await expect(badge(page)).toHaveText("Unsaved");
  await page.getByRole("button", { name: "Workspace preferences" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(dialog(page)).toContainText("Changes not saved");
  await expect(dialog(page).getByRole("button", { name: "Download records" })).toBeVisible();
});

test("one browser can switch accounts without mixing their records", async ({ page, backend }) => {
  backend.seed(ada.uid, records({ tasks: [task(1, "Ada's task")] }));
  backend.seed(ben.uid, records({ tasks: [task(1, "Ben's task")] }));
  await signIn(page, ada);
  await addTask(page, "Added by Ada");
  await saved(page);
  await page.getByRole("button", { name: "Workspace preferences" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await fillLogin(page, ben);
  await expect(page.locator("#content")).toContainText("Ben's task");
  await expect(page.locator("#hello")).toBeVisible();
  await expect(page.locator("h1")).toContainText("Ben");
  await expect(page.locator("body")).not.toContainText("Ada");
  await addTask(page, "Added by Ben");
  await saved(page);
  expect(backend.record(ada.uid).data.tasks.map(({ title }) => title)).toEqual(["Added by Ada", "Ada's task"]);
  expect(backend.record(ben.uid).data.tasks.map(({ title }) => title)).toEqual(["Added by Ben", "Ben's task"]);
});

test("switching account in another tab closes the first account's workspace", async ({ newProfile, backend }) => {
  backend.seed(ada.uid, records({ tasks: [task(1, "Ada's task")] }));
  backend.seed(ben.uid, records({ tasks: [task(1, "Ben's task")] }));
  const profile = await newProfile();
  const first = await profile.newPage(), second = await profile.newPage();
  await signIn(first, ada);
  await second.goto("/workspace/");
  await expect(second.locator("#content")).toContainText("Ada's task");
  await second.getByRole("button", { name: "Workspace preferences" }).click();
  await second.getByRole("button", { name: "Sign out" }).click();
  await expect(first.locator("#login")).toBeEnabled();
  await fillLogin(second, ben);
  await expect(first.locator("#content")).toContainText("Ben's task");
  await expect(first.locator("body")).not.toContainText("Ada's task");
});

test("an account switch while the workspace is opening never shows the first account", async ({ newProfile, backend }) => {
  backend.seed(ada.uid, records({ tasks: [task(1, "Ada's task")] }));
  backend.seed(ben.uid, records({ tasks: [task(1, "Ben's task")] }));
  const profile = await newProfile();
  const page = await profile.newPage();
  let release;
  const released = new Promise((resolve) => { release = resolve; });
  let held = false;
  await profile.route("**/studio.css?*", async (route) => { if (!held) { held = true; await released; } await route.continue(); });
  await page.goto("/workspace/");
  await fillLogin(page, ada);
  await expect(page.locator("#message")).toHaveText("Opening your workspace…");
  await expect.poll(() => held).toBe(true);
  const other = await profile.newPage();
  await other.goto("/404.html");
  await other.evaluate((user) => localStorage.setItem("fake-firebase-user", JSON.stringify(user)),
    { uid: ben.uid, email: ben.email, displayName: ben.displayName });
  release();
  await expect(page.locator("#content")).toContainText("Ben's task");
  await expect(page.locator("body")).not.toContainText("Ada's task");
});

test("if the workspace fails to open, Try again opens it", async ({ page }) => {
  test.fail(true, "Known bug: the password was cleared but is still required, so the browser blocks Try again");
  let failed = false;
  await page.context().route("**/finance.css?*", (route) => failed ? route.continue() : (failed = true, route.abort()));
  await page.goto("/workspace/");
  await fillLogin(page, ada);
  await expect(page.locator("#message")).toContainText("Couldn’t open your workspace.");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(badge(page)).toBeVisible({ timeout: 2000 });
});

test("a failed first load offers a retry instead of an empty workspace", async ({ page, backend }) => {
  backend.seed(ada.uid, records({ tasks: [task(1, "Ada's task")] }));
  backend.failNext("get", "unavailable");
  await page.goto("/workspace/");
  await fillLogin(page, ada);
  await expect(page.locator("#sync-warning")).toContainText("Couldn’t open your private workspace.");
  await expect(page.getByRole("button", { name: "New task" })).toHaveCount(0);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.locator("#content")).toContainText("Ada's task");
  await refocus(page);
  await saved(page);
});
