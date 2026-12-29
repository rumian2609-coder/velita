import { test, expect, signIn, ada, ben, refocus } from "./harness.mjs";
import { gunzipSync } from "node:zlib";
import { readFile } from "node:fs/promises";

// The clock starts on Tuesday 10 March 2026, 10:00.
test.use({ timezoneId: "Europe/London" });
const TODAY = "2026-03-10", TOMORROW = "2026-03-11";
const sheet = (page) => page.locator("dialog#sheet");
const say = (page) => page.getByLabel("What’s the plan?");
const toast = (page) => page.locator("#toast.on");
const undo = (page) => page.locator("#toast.on").getByRole("button", { name: "Undo" });
const row = (page, title) => page.locator("#main .row", { hasText: title });
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("personal-planner-1")));
const tab = (page, name) => page.locator("#tabs").getByRole("button", { name, exact: true }).click();
const plan = (title, fields = {}) =>
  ({ id: title.toLowerCase().replace(/\W+/g, "-"), title, date: TODAY, time: null, dur: 60, cat: "me", rep: "", star: false, done: {}, skip: {}, ...fields });
const planner = (fields = {}) =>
  ({ v: 1, name: "Ada", look: "plum", sample: false, goal: 8, show: { water: true, sleep: true, mood: true }, tasks: [], habits: [], log: {}, lists: [], goals: [], ...fields });

async function open(page, data = {}, hash = "") {
  await page.addInitScript(([key, value]) => { if (!localStorage.getItem(key)) localStorage.setItem(key, value); }, ["personal-planner-1", JSON.stringify(planner(data))]);
  await page.goto(`/planner/${hash}`);
  await expect(page.locator("#main.in")).toBeVisible();
}
async function add(page, text) {
  await page.keyboard.press("n");
  await say(page).fill(text);
  await say(page).press("Enter");
  await expect(sheet(page)).toBeHidden();
}
/** The planner saved in the account, as other devices would read it. */
function shared(backend, account = ada) {
  const body = backend.documents.get(`velitaStaff/${account.uid}/attachments/planner-0`)?.data.body.base64;
  if (!body) return null;
  const bytes = Buffer.from(body, "base64");
  return JSON.parse(bytes[0] === 0x1f ? gunzipSync(bytes) : bytes);
}
const sharedTitles = (backend) => (shared(backend)?.tasks ?? []).map(({ title }) => title).sort();
async function connect(page, account = ada) {
  await page.locator("#you").click();
  await sheet(page).getByRole("button", { name: "Sign in" }).click();
  await sheet(page).getByLabel("Email").fill(account.email);
  await sheet(page).getByLabel("Password").fill(account.password);
  await sheet(page).getByRole("button", { name: "Sign in" }).click();
  await expect(sheet(page)).toBeHidden();
}

test("a first visit asks for a name and opens an empty day that is kept", async ({ page }) => {
  await page.goto("/planner/");
  await page.getByLabel("What should I call you?").fill("Ada");
  await page.getByRole("radio", { name: "Beige" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-look", "beige");
  await expect(page.getByLabel("What should I call you?")).toHaveValue("Ada");
  await page.getByRole("button", { name: "Start planning" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Good morning, Ada");
  await expect(page.getByText("Nothing here yet.")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Good morning, Ada");
  await expect(page.locator("html")).toHaveAttribute("data-look", "beige");
});

test("the example day can be left for an empty planner, and brought back", async ({ page }) => {
  await page.goto("/planner/");
  await page.getByRole("button", { name: "Show me an example day" }).click();
  await expect(row(page, "Finish the homepage draft")).toBeVisible();
  await page.getByRole("button", { name: "Start my own" }).click();
  await expect(page.locator("#main .row")).toHaveCount(0);
  await undo(page).click();
  await expect(row(page, "Finish the homepage draft")).toBeVisible();
});

test("a sentence becomes a plan, and one press takes it back", async ({ page }) => {
  await open(page);
  await page.locator("#tabs").getByRole("button", { name: "Add a plan" }).click();
  await expect(say(page)).toBeFocused();
  await expect(sheet(page).getByRole("button", { name: "Add plan" })).toBeDisabled();
  await say(page).fill("gym at 6pm for 90 min");
  await expect(page.locator("#reads")).toHaveText("Gym today at 18:00");
  await expect(sheet(page).getByLabel("Time", { exact: true })).toHaveValue("18:00");
  await expect(sheet(page).getByRole("radio", { name: "Sport" })).toBeChecked();
  await sheet(page).getByRole("radio", { name: "Me", exact: true }).click();
  await sheet(page).getByRole("button", { name: "Important" }).click();
  await sheet(page).getByRole("button", { name: "Add plan" }).click();
  await expect(row(page, "Gym")).toContainText("18:00");
  expect((await saved(page)).tasks).toMatchObject([{ title: "Gym", date: TODAY, time: 1080, dur: 90, cat: "me", star: true }]);
  await undo(page).click();
  await expect(row(page, "Gym")).toHaveCount(0);
  expect((await saved(page)).tasks).toEqual([]);
});

test("one line can hold several things", async ({ page }) => {
  await open(page);
  await page.keyboard.press("n");
  await say(page).fill("dentist tomorrow 4pm, buy oat milk, eggs, drank 2 glasses, slept 7h 30, note: paint the hall");
  await expect(page.locator("#reads li")).toHaveCount(6);
  await sheet(page).getByRole("button", { name: "Add all 6" }).click();
  const data = await saved(page);
  expect(data.tasks).toMatchObject([{ title: "Dentist", date: TOMORROW, time: 960 }]);
  expect(data.lists.find(({ title }) => title === "Groceries").items.map(({ t }) => t)).toEqual(["Oat milk", "Eggs"]);
  expect(data.lists.find(({ kind }) => kind === "note").text).toBe("Paint the hall");
  expect(data.log[TODAY]).toMatchObject({ water: 2, sleep: [1410, 420] });
});

test("a plan can be ticked, changed, moved and deleted, each with undo", async ({ page }) => {
  await open(page, { tasks: [plan("Call the bank", { time: 870, dur: 30 })] });
  await row(page, "Call the bank").getByRole("checkbox").click();
  await expect(page.getByText("1 of 1 done")).toBeVisible();
  await row(page, "Call the bank").getByRole("checkbox").click();
  await row(page, "Call the bank").getByRole("button").click();
  await sheet(page).getByLabel("Plan", { exact: true }).fill("Call the <b>new</b> bank");
  await sheet(page).getByLabel("Time", { exact: true }).fill("16:15");
  await sheet(page).getByLabel("Note").fill("Ask about the card\nhttps://example.test/card?a=1&b=2");
  await expect(sheet(page).getByLabel("Note")).toBeFocused();
  await sheet(page).getByRole("button", { name: "Done" }).last().click();
  await expect(row(page, "Call the <b>new</b> bank")).toContainText("16:15");
  await undo(page).click();
  await expect(row(page, "Call the bank")).toContainText("14:30");
  await row(page, "Call the bank").getByRole("button").click();
  await sheet(page).getByRole("button", { name: "Tomorrow", exact: true }).click();
  await sheet(page).press("Escape");
  await expect(row(page, "Call the bank")).toHaveCount(0);
  await page.keyboard.press("ArrowRight");
  await row(page, "Call the bank").getByRole("button").click();
  await sheet(page).getByRole("button", { name: "Delete" }).click();
  await expect(row(page, "Call the bank")).toHaveCount(0);
  await undo(page).click();
  await expect(row(page, "Call the bank")).toBeVisible();
});

test("a repeating plan can change once, end, or go completely", async ({ page }) => {
  const days = (title) => page.evaluate((t) => Array.from({ length: 5 }, (_, i) => add(today(), i)).filter((k) => on(k).some((x) => x.title === t)), title);
  await open(page, { tasks: [plan("Water the plants", { rep: "day", time: 1140 })] });
  await page.keyboard.press("ArrowRight");
  await row(page, "Water the plants").getByRole("button").click();
  await sheet(page).getByRole("button", { name: "Change only tomorrow" }).click();
  await sheet(page).getByLabel("Plan", { exact: true }).fill("Water the roses");
  await sheet(page).getByRole("button", { name: "Done" }).last().click();
  expect(await days("Water the roses")).toEqual([TOMORROW]);
  expect(await days("Water the plants")).toEqual([TODAY, "2026-03-12", "2026-03-13", "2026-03-14"]);
  await page.keyboard.press("ArrowRight");
  await row(page, "Water the plants").getByRole("button").click();
  await sheet(page).getByRole("button", { name: "Delete" }).click();
  await sheet(page).getByRole("button", { name: "This and later" }).click();
  expect(await days("Water the plants")).toEqual([TODAY]);
  await undo(page).click();
  expect(await days("Water the plants")).toHaveLength(4);
});

test("leftovers move to today, and running late moves the rest of the day", async ({ page }) => {
  await open(page, { tasks: [plan("Old thing", { date: "2026-03-08" }), plan("Call", { time: 660, dur: 30 }), plan("Lunch", { time: 750 }), plan("Breakfast", { time: 480, dur: 30 })] });
  await expect(page.getByText("1 plan left from before")).toBeVisible();
  await page.getByRole("button", { name: "Move to today" }).click();
  await expect(row(page, "Old thing")).toBeVisible();
  await page.getByRole("button", { name: /^Running late/ }).click();
  await sheet(page).getByRole("button", { name: "30 min" }).click();
  await expect(toast(page)).toContainText("Moved 2 plans by 30 min");
  const time = async (title) => (await saved(page)).tasks.find((t) => t.title === title).time;
  expect([await time("Breakfast"), await time("Call"), await time("Lunch")]).toEqual([480, 690, 780]);
  await undo(page).click();
  expect(await time("Call")).toBe(660);
});

test("lists and notes keep what is typed, and items can become plans", async ({ page }) => {
  await open(page, {}, "#lists");
  await page.getByRole("button", { name: "List", exact: true }).click();
  await sheet(page).getByLabel("Title").fill("Trip");
  await sheet(page).getByLabel("Title").press("Enter");
  const item = sheet(page).getByLabel("Add something");
  await expect(item).toBeFocused();
  await item.fill("Passport");
  await item.press("Enter");
  await expect(item).toBeFocused();
  await item.fill("Maps, Camera");
  await item.press("Enter");
  await expect(sheet(page).locator(".it")).toHaveCount(3);
  await sheet(page).getByRole("checkbox", { name: "Passport" }).click();
  await expect(sheet(page).getByRole("heading", { name: "Done" })).toBeVisible();
  await sheet(page).getByRole("button", { name: "Plan Maps for today" }).click();
  await sheet(page).getByRole("button", { name: "Remove Camera" }).click();
  await undo(page).click();
  await sheet(page).getByRole("button", { name: "Clear" }).click();
  await expect(sheet(page).locator(".it")).toHaveCount(1);
  await sheet(page).getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.locator(".ls")).toContainText("1 left of 1");
  await page.getByRole("button", { name: "Note", exact: true }).click();
  await sheet(page).getByLabel("Title").fill("Ideas");
  await sheet(page).getByLabel("Note", { exact: true }).fill("One\nTwo");
  await sheet(page).getByRole("button", { name: "Done", exact: true }).click();
  await page.reload();
  await expect(page.locator(".ls.note")).toContainText("One Two");
  await tab(page, "Today");
  await expect(row(page, "Maps")).toBeVisible();
  await page.goBack();
  await page.locator(".ls", { hasText: "Trip" }).click();
  await sheet(page).getByRole("button", { name: "Delete" }).click();
  await expect(page.locator(".ls", { hasText: "Trip" })).toHaveCount(0);
  await undo(page).click();
  await expect(page.locator(".ls", { hasText: "Trip" })).toHaveCount(1);
});

test("an empty new list leaves nothing behind", async ({ page }) => {
  await open(page, {}, "#lists");
  await page.getByRole("button", { name: "List", exact: true }).click();
  await sheet(page).press("Escape");
  await expect(page.getByText("Nothing written down")).toBeVisible();
  expect((await saved(page)).lists).toEqual([]);
});

test("habits count days in a row and skip the days they are not for", async ({ page }) => {
  // Monday to Friday only; done Thursday, Friday and Monday, so the weekend does not break the row
  await open(page, { habits: [{ id: "h1", name: "Tidy desk", icon: "home", days: [1, 2, 3, 4, 5], log: { "2026-03-05": 1, "2026-03-06": 1, "2026-03-09": 1 } }] });
  await expect(page.locator(".hb")).toContainText("3 days in a row");
  await page.locator(".hb").click();
  await expect(page.locator(".hb")).toContainText("4 days in a row");
  await tab(page, "Progress");
  await page.getByRole("button", { name: "Add a habit" }).click();
  await sheet(page).getByLabel("Name").fill("Read 10 pages");
  await sheet(page).getByRole("button", { name: "Sunday" }).click();
  await sheet(page).getByRole("button", { name: "Add habit" }).click();
  await expect(page.locator(".hwr", { hasText: "Read 10 pages" })).toContainText("Mo Tu We Th Fr Sa");
  await page.getByRole("checkbox", { name: "Read 10 pages, yesterday" }).click();
  await expect(page.locator(".hwr", { hasText: "Read 10 pages" })).toContainText("1 day");
  await page.getByRole("button", { name: "Change Read 10 pages" }).click();
  await sheet(page).getByRole("button", { name: "Delete" }).click();
  await expect(page.locator(".hwr")).toHaveCount(1);
  await undo(page).click();
  await expect(page.locator(".hwr")).toHaveCount(2);
});

test("goals count up to the target and can be changed", async ({ page }) => {
  await open(page, { goals: [{ id: "g1", name: "Books", n: 18, of: 20, icon: "book" }] }, "#progress");
  await page.getByRole("button", { name: "One more" }).click();
  await expect(page.locator(".goal")).toContainText("1 to go");
  await page.getByRole("button", { name: "One more" }).click();
  await expect(page.locator(".goal")).toContainText("Reached");
  await page.getByRole("button", { name: "Change Books" }).click();
  await sheet(page).getByLabel("Goal", { exact: true }).fill("30");
  await sheet(page).getByRole("button", { name: "Save" }).click();
  await expect(page.locator(".goal")).toContainText("10 to go");
});

test("water, sleep and mood are kept per day and can be hidden", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "One glass more" }).click();
  await page.getByRole("button", { name: "One glass more" }).click();
  await page.getByRole("button", { name: "One glass less" }).click();
  await page.getByRole("radio", { name: "Rainy" }).click();
  await page.locator(".feel").getByRole("button", { name: "Add", exact: true }).click();
  await sheet(page).getByLabel("To bed").fill("22:30");
  await sheet(page).getByLabel("Up").fill("06:15");
  await sheet(page).getByRole("button", { name: "Save" }).click();
  await expect(page.locator(".feel")).toContainText("7 h 45");
  expect((await saved(page)).log).toEqual({ [TODAY]: { water: 1, sleep: [1350, 375], mood: 4 } });
  await page.locator("#you").click();
  await sheet(page).getByRole("switch", { name: "Sleep" }).click();
  await sheet(page).getByRole("button", { name: "Close" }).click();
  await expect(page.locator(".feel")).not.toContainText("Sleep");
});

test("focus keeps time through a pause and a reload, then marks the plan done", async ({ page }) => {
  await open(page, { tasks: [plan("Write", { dur: 25 })] });
  await page.getByRole("button", { name: "Focus on Write" }).click();
  await expect(page.getByRole("timer")).toHaveAccessibleName(/2[45]:\d\d left/);
  await page.clock.fastForward("10:00");
  await expect(page.getByRole("timer")).toHaveAccessibleName(/1[45]:\d\d left/);
  await page.getByRole("button", { name: "Pause" }).click();
  await page.clock.fastForward("05:00");
  await page.reload();
  await expect(page.getByRole("timer")).toHaveAccessibleName(/1[45]:\d\d left/);
  await page.getByRole("button", { name: "Carry on" }).click();
  await page.getByRole("button", { name: "+5 min" }).click();
  await expect(page.getByRole("timer")).toHaveAccessibleName(/(19|20):\d\d left/);
  await page.clock.fastForward("21:00");
  await expect(page.getByText("Time is up")).toBeVisible();
  await page.getByRole("button", { name: "Mark as done" }).click();
  await expect(page.getByText("1 of 1 done")).toBeVisible();
  await expect(page).toHaveTitle("Orbit planner");
});

test("search finds plans, list items, habits and goals", async ({ page }) => {
  await open(page, {
    tasks: [plan("Paris train", { date: "2026-04-02", note: "Platform 4" })], habits: [{ id: "h1", name: "French", icon: "book", log: {} }],
    lists: [{ id: "l1", kind: "list", title: "Trip", items: [{ id: "i1", t: "Paris map", d: false }] }]
  });
  await page.keyboard.press("/");
  await page.getByRole("searchbox", { name: "Search" }).fill("paris");
  await expect(sheet(page).locator(".res li")).toHaveCount(2);
  await page.getByRole("searchbox", { name: "Search" }).fill("platform");
  await sheet(page).getByRole("button", { name: /Paris train/ }).click();
  await expect(sheet(page).getByLabel("Day", { exact: true })).toHaveValue("2026-04-02");
  await sheet(page).press("Escape");
  await page.keyboard.press("/");
  await page.getByRole("searchbox", { name: "Search" }).fill("<img src=x>");
  await expect(sheet(page).getByText("Nothing found for “<img src=x>”.")).toBeVisible();
});

test("the week and month let plans be dragged, stretched and added", async ({ page }) => {
  await open(page, { tasks: [plan("Client call", { time: 660, dur: 60, cat: "work" })] }, "#calendar");
  await page.getByRole("button", { name: "Week", exact: true }).click();
  const event = page.locator(".ev", { hasText: "Client call" }), friday = page.locator('[data-col="2026-03-13"]');
  const drag = async (from, to) => { await page.mouse.move(...from); await page.mouse.down(); await page.mouse.move((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, { steps: 4 }); await page.mouse.move(...to, { steps: 4 }); await page.mouse.up(); };
  let a = await event.boundingBox(), b = await friday.boundingBox();
  await drag([a.x + 30, a.y + 10], [b.x + 30, a.y + 10 + 104]);
  await expect(toast(page)).toContainText("Client call moved to Fri 13 Mar at 13:00");
  await expect(sheet(page)).toBeHidden();
  expect((await saved(page)).tasks[0]).toMatchObject({ date: "2026-03-13", time: 780, dur: 60 });
  a = await event.boundingBox();
  await drag([a.x + 40, a.y + a.height - 4], [a.x + 40, a.y + a.height - 4 + 52]);
  expect((await saved(page)).tasks[0]).toMatchObject({ time: 780, dur: 120 });
  b = await friday.boundingBox();
  await page.mouse.click(b.x + 60, b.y + 52 * 10 + 5);
  await expect(sheet(page).getByLabel("Time", { exact: true })).toHaveValue("10:00");
  await say(page).fill("Tea");
  await say(page).press("Enter");
  expect((await saved(page)).tasks[1]).toMatchObject({ title: "Tea", date: "2026-03-13", time: 600 });
  await page.getByRole("button", { name: "Month", exact: true }).click();
  a = await page.locator(".chip", { hasText: "Tea" }).boundingBox();
  b = await page.locator('[data-cell="2026-03-25"]').boundingBox();
  await drag([a.x + 10, a.y + 8], [b.x + 40, b.y + 40]);
  expect((await saved(page)).tasks[1]).toMatchObject({ title: "Tea", date: "2026-03-25", time: 600 });
});

test("a press right after a drag still counts, however slow the device", async ({ page }) => {
  await open(page, { tasks: [plan("Client call", { time: 660, dur: 60 })] }, "#calendar");
  await page.getByRole("button", { name: "Week", exact: true }).click();
  const a = await page.locator(".ev", { hasText: "Client call" }).boundingBox(), b = await page.locator('[data-col="2026-03-13"]').boundingBox();
  // timers that never get their turn stand in for a busy phone
  await page.evaluate(() => { window.setTimeout = () => 0; });
  await page.mouse.move(a.x + 40, a.y + a.height - 4);
  await page.mouse.down();
  await page.mouse.move(a.x + 40, a.y + a.height + 48, { steps: 6 });
  await page.mouse.up();
  await expect(sheet(page)).toBeHidden();
  await page.mouse.click(b.x + 60, b.y + 52 * 10 + 5);
  await expect(sheet(page).getByLabel("Time", { exact: true })).toHaveValue("10:00");
});

test("an item can be removed while it is still being typed in", async ({ page }) => {
  await open(page, { lists: [{ id: "l1", kind: "list", title: "Trip", items: [{ id: "i1", t: "Map", d: false }, { id: "i2", t: "Socks", d: false }] }] }, "#lists");
  await page.getByRole("button", { name: /Trip/ }).click();
  await sheet(page).locator('[data-it="i1"]').fill("Old map");
  // on an iPhone a press on a button leaves the cursor where it was
  await sheet(page).getByRole("button", { name: "Remove Map" }).evaluate(button => button.click());
  await expect(sheet(page).locator("[data-it]")).toHaveCount(1);
  expect((await saved(page)).lists[0].items.map(({ t }) => t)).toEqual(["Socks"]);
});

test("the day turns over at midnight", async ({ page }) => {
  await open(page, { tasks: [plan("Tomorrow's plan", { date: TOMORROW })] });
  await expect(row(page, "Tomorrow's plan")).toHaveCount(0);
  await page.clock.fastForward("14:01:00");
  await expect(row(page, "Tomorrow's plan")).toBeVisible();
  await expect(page.locator(".head")).toContainText("Wednesday 11 March");
});

test("a copy can be saved and opened again, and damaged files are refused", async ({ page }) => {
  await open(page, { tasks: [plan("Keep me", { time: 600 })] });
  await page.locator("#you").click();
  const [download] = await Promise.all([page.waitForEvent("download"), sheet(page).getByRole("button", { name: "Save a copy" }).click()]);
  expect(download.suggestedFilename()).toBe(`planner-${TODAY}.json`);
  const copy = await readFile(await download.path());
  await sheet(page).getByRole("button", { name: "Start over" }).click();
  await sheet(page).getByRole("button", { name: "Delete everything" }).click();
  await expect(row(page, "Keep me")).toHaveCount(0);
  await page.locator("#you").click();
  await sheet(page).locator("[name=restore]").setInputFiles({ name: "x.json", mimeType: "application/json", buffer: Buffer.from("{\"v\":7}") });
  await expect(toast(page)).toContainText("isn’t a planner copy");
  await sheet(page).locator("[name=restore]").setInputFiles({ name: "copy.json", mimeType: "application/json", buffer: copy });
  await expect(row(page, "Keep me")).toBeVisible();
});

test("two devices share one planner, and neither loses a change", async ({ newProfile, backend }) => {
  const laptop = await (await newProfile()).newPage(), phone = await (await newProfile()).newPage();
  await open(laptop, { tasks: [plan("Gym", { time: 1080 }), plan("Dinner", { time: 1200 })] });
  await connect(laptop);
  await expect.poll(() => sharedTitles(backend)).toEqual(["Dinner", "Gym"]);
  await phone.goto("/planner/");
  await phone.getByRole("button", { name: "I already use it on another device" }).click();
  await sheet(phone).getByLabel("Email").fill(ada.email);
  await sheet(phone).getByLabel("Password").fill("wrong");
  await sheet(phone).getByRole("button", { name: "Sign in" }).click();
  await expect(sheet(phone).getByRole("alert")).toHaveText(/don’t match/);
  await sheet(phone).getByLabel("Password").fill(ada.password);
  await sheet(phone).getByRole("button", { name: "Sign in" }).click();
  await expect(row(phone, "Gym")).toBeVisible();
  await expect(phone.getByRole("heading", { level: 1 })).toHaveText("Good morning, Ada");

  // each changes something different before hearing from the other
  await row(phone, "Gym").getByRole("checkbox").click();
  await add(laptop, "Bank at 3pm");
  await expect.poll(() => shared(backend).tasks.length).toBe(3);
  await expect.poll(() => shared(backend).tasks.find(({ title }) => title === "Gym").done).toEqual({ [TODAY]: 1 });
  await refocus(laptop);
  await refocus(phone);
  await expect(row(laptop, "Gym").getByRole("checkbox")).toBeChecked();
  await expect(row(phone, "Bank")).toBeVisible();

  // a deletion travels too
  await row(phone, "Dinner").getByRole("button").click();
  await sheet(phone).getByRole("button", { name: "Delete" }).click();
  await expect.poll(() => sharedTitles(backend)).toEqual(["Bank", "Gym"]);
  await refocus(laptop);
  await expect(row(laptop, "Dinner")).toHaveCount(0);
});

test("changes made offline are shared once the connection is back", async ({ newProfile, backend }) => {
  const context = await newProfile(), page = await context.newPage();
  await open(page);
  await connect(page);
  await expect.poll(() => shared(backend)).not.toBeNull();
  await context.setOffline(true);
  await add(page, "Made offline");
  await page.locator("#you").click();
  await expect(sheet(page).getByText("Waiting for a connection")).toBeVisible();
  await sheet(page).press("Escape");
  expect(sharedTitles(backend)).toEqual([]);
  await context.setOffline(false);
  await expect.poll(() => sharedTitles(backend)).toEqual(["Made offline"]);
});

test("the first sign-in on a device adds to what the account already has", async ({ newProfile, backend }) => {
  const first = await (await newProfile()).newPage(), second = await (await newProfile()).newPage();
  await open(first, { name: "Ada", look: "midnight", tasks: [plan("From the laptop")] });
  await connect(first);
  await expect.poll(() => sharedTitles(backend)).toEqual(["From the laptop"]);
  await open(second, { name: "Someone", tasks: [plan("From the phone")] });
  await connect(second);
  await expect.poll(() => sharedTitles(backend)).toEqual(["From the laptop", "From the phone"]);
  expect(shared(backend)).toMatchObject({ name: "Ada", look: "midnight" });
  await expect(second.locator("html")).toHaveAttribute("data-look", "midnight");
});

test("years of plans still fit in the shared record", async ({ newProfile, backend }) => {
  const first = await (await newProfile()).newPage(), second = await (await newProfile()).newPage();
  const tasks = Array.from({ length: 4000 }, (_, i) => plan(`Plan ${i}`, { date: new Date(Date.UTC(2020, 0, 1 + i % 2000)).toISOString().slice(0, 10), note: "Something to remember" }));
  await open(first, { tasks });
  await connect(first);
  await expect.poll(() => shared(backend)?.tasks.length).toBe(4000);
  await second.goto("/planner/");
  await second.getByRole("button", { name: "Start planning" }).click();
  await connect(second);
  await expect.poll(async () => (await saved(second)).tasks.length).toBe(4000);
});

test("the example day is never shared and never mixes with real plans", async ({ newProfile, backend }) => {
  const page = await (await newProfile()).newPage();
  await page.goto("/planner/");
  await page.getByRole("button", { name: "Show me an example day" }).click();
  await connect(page);
  await page.locator("#you").click();
  await expect(sheet(page).getByText("Signed in")).toBeVisible();
  await sheet(page).press("Escape");
  await add(page, "Extra");
  await refocus(page);
  await page.waitForTimeout(1500);
  expect(shared(backend)).toBeNull();
});

test("signing out keeps the copy on this device, and another account starts apart", async ({ page, backend }) => {
  await open(page, { tasks: [plan("Private plan")] });
  await connect(page);
  await expect.poll(() => sharedTitles(backend)).toEqual(["Private plan"]);
  await page.locator("#you").click();
  await sheet(page).getByRole("button", { name: "Sign out" }).click();
  await sheet(page).press("Escape");
  await add(page, "After signing out");
  await page.waitForTimeout(1500);
  expect(sharedTitles(backend)).toEqual(["Private plan"]);
  expect(shared(backend, ben)).toBeNull();
});

test("the workspace opens the planner in its own tab, already signed in", async ({ page, backend, context }) => {
  await signIn(page, ada, "#links");
  const link = page.locator("#rail").getByRole("link", { name: /Planner/ });
  await expect(link).toHaveAttribute("href", "/planner/");
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(page.getByRole("link", { name: "Planner velita.co/planner/" })).toBeVisible();
  const [planner] = await Promise.all([page.context().waitForEvent("page"), link.click()]);
  await expect(planner.getByRole("heading", { level: 1 })).toHaveText("Your day,in orbit.");
  await planner.getByRole("button", { name: "Start planning" }).click();
  await expect.poll(() => shared(backend)).not.toBeNull();
});

for (const [name, viewport] of [["small phone", { width: 320, height: 568 }], ["phone", { width: 390, height: 844 }], ["tablet", { width: 820, height: 1180 }], ["laptop", { width: 1440, height: 900 }]]) {
  test(`every page fits a ${name}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/planner/");
    await page.getByLabel("What should I call you?").fill("Wolfeschlegelsteinhausenbergerdorff");
    await page.getByRole("button", { name: "Show me an example day" }).click();
    const fits = () => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    for (const name of ["Today", "Calendar", "Lists", "Progress"]) { await tab(page, name); await fits(); }
    await tab(page, "Calendar");
    await page.getByRole("button", { name: "Week", exact: true }).click();
    await fits();
  });
}
