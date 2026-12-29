// The planner at /planner/ has no build step. One mark on its files makes browsers fetch them again after a change.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";

const at = name => new URL(`../../planner/${name}`, import.meta.url);
const files = ["planner.css", "core.js", "ui.js", "planet.js", "app.js", "sync.js"];
const page = readFileSync(at("index.html"), "utf8");

test("every planner file carries the mark of what is in them now", () => {
  const hash = createHash("sha256");
  for (const name of files) hash.update(readFileSync(at(name)));
  const mark = hash.digest("hex").slice(0, 10);
  // app.js hands its own mark on to sync.js
  for (const name of files.filter(name => name !== "sync.js")) assert.ok(page.includes(`"${name}?v=${mark}"`), `planner/index.html should ask for ${name}?v=${mark}`);
});

test("everything the planner keeps for offline use exists", () => {
  const list = readFileSync(at("sw.js"), "utf8").match(/\[('\.\/'.*?)\]/)[1].split(",").map(name => name.slice(1, -1));
  assert.deepEqual(files.filter(name => !list.includes(name)), []);
  assert.deepEqual(list.filter(name => !existsSync(at(name))), []);
  const manifest = JSON.parse(readFileSync(at("manifest.webmanifest"), "utf8"));
  assert.deepEqual(manifest.icons.filter(icon => !existsSync(at(icon.src))), []);
});
