import { test as base, expect } from "@playwright/test";
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { FakeBackend } from "./fakes/backend.mjs";

const siteRoot = fileURLToPath(new URL("../../../", import.meta.url)).replace(/[\\/]$/, "");
const fakes = fileURLToPath(new URL("./fakes/", import.meta.url));
const types = {
  ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".png": "image/png",
  ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".ttf": "font/ttf", ".woff2": "font/woff2"
};

async function serve(request, response) {
  try {
    let path = resolve(siteRoot, `.${decodeURIComponent(new URL(request.url, "http://localhost").pathname)}`);
    if (path !== siteRoot && !path.startsWith(siteRoot + sep)) throw new Error("Outside the site");
    if ((await stat(path)).isDirectory()) path = resolve(path, "index.html");
    const body = await readFile(path);
    response.writeHead(200, { "content-type": types[extname(path)] ?? "application/octet-stream" }).end(body);
  } catch {
    response.writeHead(404).end();
  }
}

export const NOW = new Date("2026-03-10T10:00:00Z");
export const ada = { uid: "uid-ada", email: "ada@example.test", password: "ada-password", displayName: "Ada Example" };
export const ben = { uid: "uid-ben", email: "ben@example.test", password: "ben-password", displayName: "Ben Example" };
export const task = (id, title, fields = {}) =>
  ({ id, title, status: "To do", phase: "Product", priority: "Recommended", ...fields });
export const records = (fields = {}) => ({ tasks: [], notes: [], expenses: [], compact: false, historyLog: [], ...fields });

export const test = base.extend({
  site: [async ({}, use) => {
    const server = createServer(serve);
    await new Promise((done) => server.listen(0, "localhost", done));
    await use(`http://localhost:${server.address().port}`);
    server.closeAllConnections();
    await new Promise((done) => server.close(done));
  }, { scope: "worker" }],

  backend: async ({}, use) => {
    const backend = new FakeBackend();
    backend.addAccount(ada);
    backend.addAccount(ben);
    await use(backend);
  },

  /** Opens separate browser profiles. Only the local site and the fakes are reachable. */
  newProfile: async ({ browser, site, backend, contextOptions }, use) => {
    const contexts = [], unexpected = [], errors = [];
    await use(async () => {
      const context = await browser.newContext({ ...contextOptions, baseURL: site });
      contexts.push(context);
      await context.clock.install({ time: NOW });
      await context.exposeFunction("fakeFirebase", (request) => backend.handle(request));
      await context.route((url) => url.origin !== site && !["blob:", "data:"].includes(url.protocol), (route) => {
        const module = route.request().url().match(/^https:\/\/www\.gstatic\.com\/firebasejs\/[\d.]+\/(firebase-(?:app|auth|firestore-lite)\.js)$/);
        if (module) return route.fulfill({
          path: resolve(fakes, module[1]), contentType: "text/javascript", headers: { "access-control-allow-origin": "*" }
        });
        unexpected.push(route.request().url());
        return route.abort();
      });
      context.on("weberror", (event) => errors.push(event.error()));
      return context;
    });
    await Promise.all(contexts.map((context) => context.close()));
    expect(unexpected, "tests must never contact a live service").toEqual([]);
    expect(errors, "the page must not throw").toEqual([]);
  },

  page: async ({ newProfile }, use) => {
    await use(await (await newProfile()).newPage());
  }
});

export async function signIn(page, account = ada, hash = "") {
  await page.goto(`/workspace/${hash}`);
  await fillLogin(page, account);
  await expect(page.locator("#save-badge")).toBeVisible();
}
export async function fillLogin(page, { email, password }) {
  await expect(page.locator("#login")).toBeEnabled();
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.locator("#login").click();
}
export const badge = (page) => page.locator("#save-badge");
export const saved = (page) => expect(badge(page)).toHaveText("Synced");
export const warning = (page) => page.locator("#sync-warning");
export const dialog = (page) => page.locator("#panel");

/** What the workspace does when its tab regains focus. */
export const refocus = (page) => page.evaluate(() => { window.dispatchEvent(new Event("focus")); });

export async function addTask(page, title) {
  await page.getByRole("button", { name: "New task" }).click();
  await dialog(page).getByLabel("Task name").fill(title);
  await dialog(page).getByRole("button", { name: "Add task" }).click();
}

export { expect };
