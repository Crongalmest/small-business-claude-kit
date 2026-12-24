import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { scanText, scanFolder } from "../skills/safe-to-publish/scripts/check.mjs";

const SCRIPT = fileURLToPath(new URL("../skills/safe-to-publish/scripts/check.mjs", import.meta.url));

// Fake values are joined at run time so no key-shaped text is stored in this repo.
const fake = (...parts) => parts.join("");
const rules = (text) => scanText(text).map((f) => f.rule);

function withFolder(files, run) {
  const dir = mkdtempSync(join(tmpdir(), "safe-to-publish-"));
  try {
    for (const [name, body] of Object.entries(files)) {
      mkdirSync(join(dir, name, ".."), { recursive: true });
      writeFileSync(join(dir, name), body);
    }
    return run(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const samples = {
  "private-key": fake("-----BEGIN RSA ", "PRIVATE KEY-----"),
  "anthropic-key": fake("sk-", "ant-", "a1".repeat(20)),
  "openai-key": fake("sk-", "proj-", "a1".repeat(20)),
  "stripe-key": fake("sk_", "live_", "a1".repeat(12)),
  "github-token": fake("gh", "p_", "a1".repeat(18)),
  "aws-key": fake("AK", "IA", "A1".repeat(8)),
  "google-key": fake("AI", "za", "a".repeat(35)),
  "slack-token": fake("xo", "xb-", "1234567890-abc"),
  "shopify-token": fake("shp", "at_", "a1".repeat(16)),
  "url-password": fake("postgres://admin:", "hunter2pass", "@db.internal/shop"),
  "assigned-secret": fake("pass", 'word = "', 'correcthorse9"'),
  "email": fake("jordan", "@", "somebakery.com"),
  "phone": fake("(555) ", "867-", "5309"),
};

for (const [rule, text] of Object.entries(samples)) {
  test(`finds ${rule}`, () => assert.deepEqual(rules(text), [rule]));
}

test("ignores placeholders and ordinary text", () => {
  for (const text of [
    'api_key = "your-key-here"',
    'password: "changeme123"',
    'secret = "${MY_SECRET}"',
    "Write to hello@example.com",
    "logo@2x.png",
    "Forgot your password? Reset it here.",
    "Version 1.2.3, order 2024-12-24",
  ]) assert.deepEqual(rules(text), [], text);
});

test("reports line numbers and never shows a secret in full", () => {
  const key = samples["anthropic-key"];
  const [finding] = scanText(`first\r\nkey: ${key}`);
  assert.equal(finding.line, 2);
  assert.ok(!JSON.stringify(finding).includes(key));
  const [short] = scanText(samples["assigned-secret"]);
  assert.ok(!short.preview.includes("corr"));
});

test("flags risky files but allows .env.example", () => {
  withFolder({ ".env": "A=1", ".env.example": "A=", "site/server.key": "x", "customers.csv": "name" }, (dir) => {
    const found = scanFolder(dir).findings.map((f) => `${f.rule} ${f.file}`).sort();
    assert.deepEqual(found, ["data-file customers.csv", "env-file .env", "key-file site/server.key"]);
  });
});

test("reads UTF-16 files saved by Windows tools", () => {
  const body = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(samples["stripe-key"], "utf16le")]);
  withFolder({ "notes.txt": body }, (dir) => assert.equal(scanFolder(dir).findings[0].rule, "stripe-key"));
});

test("says which files it did not check", () => {
  withFolder({ "photo.bin": Buffer.from([1, 0, 2]), "node_modules/a.js": "x" }, (dir) => {
    assert.deepEqual(scanFolder(dir).skipped.map((s) => s.file).sort(), ["node_modules/", "photo.bin"]);
  });
});

test("command exit codes: 0 clean, 1 found, 2 could not run", () => {
  const run = (...args) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: "utf8" });
  withFolder({ "a.txt": "hello" }, (dir) => assert.equal(run(dir).status, 0));
  withFolder({ "a.txt": samples["github-token"] }, (dir) => {
    const result = run(dir);
    assert.equal(result.status, 1);
    assert.ok(!result.stdout.includes(samples["github-token"]));
    assert.equal(JSON.parse(run(dir, "--json").stdout).findings.length, 1);
  });
  assert.equal(run(join(tmpdir(), "no-such-folder-here")).status, 2);
  assert.equal(run("--wrong").status, 2);
});
