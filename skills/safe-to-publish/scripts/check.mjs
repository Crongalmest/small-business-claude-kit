#!/usr/bin/env node
// Looks for passwords, keys and personal details in a folder before it goes public.
// No dependencies, no network access, and it never changes a file.
//
// Usage: node check.mjs [folder] [--json]
// Exit codes: 0 = nothing serious found, 1 = something must be fixed, 2 = could not run

import { readdirSync, readFileSync, statSync, realpathSync } from "node:fs";
import { join, relative, basename, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const SKIP_DIRS = new Set([".git", "node_modules", ".venv", "venv", "__pycache__"]);
const MAX_BYTES = 5 * 1024 * 1024;

// To add a rule: add an entry here and a case in tests/check.test.mjs.
// level "fix" means do not publish; "review" means a person should look.
export const CONTENT_RULES = [
  { id: "private-key", level: "fix", label: "Private key", re: /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY(?: BLOCK)?-----/g },
  { id: "anthropic-key", level: "fix", label: "Anthropic API key", re: /\bsk-ant-[A-Za-z0-9_-]{20,}/g },
  { id: "openai-key", level: "fix", label: "OpenAI-style API key", re: /\bsk-(?!ant-)(?:proj-|svcacct-)?[A-Za-z0-9_-]{32,}/g },
  { id: "stripe-key", level: "fix", label: "Stripe secret key", re: /\b[sr]k_(?:live|test)_[A-Za-z0-9]{16,}/g },
  { id: "github-token", level: "fix", label: "GitHub token", re: /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{40,})/g },
  { id: "aws-key", level: "fix", label: "AWS access key ID", re: /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g },
  { id: "google-key", level: "fix", label: "Google API key", re: /\bAIza[A-Za-z0-9_-]{35}/g },
  { id: "slack-token", level: "fix", label: "Slack token", re: /\bxox[abprs]-[A-Za-z0-9-]{10,}/g },
  { id: "shopify-token", level: "fix", label: "Shopify token", re: /\bshp(?:at|ca|pa|ss)_[a-fA-F0-9]{32}\b/g },
  { id: "url-password", level: "fix", label: "Password inside a web or database address", re: /\b[a-z][a-z0-9+.-]*:\/\/[^\s:/@"'<>]+:([^\s/@"'<>]+)@/gi },
  { id: "assigned-secret", level: "fix", label: "Password or key written in a file", re: /(?:password|passwd|secret|api[_-]?key|access[_-]?token|auth[_-]?token)["']?\s*[:=]\s*["']([^"'\s]{8,})["']/gi },
  { id: "email", level: "review", label: "Email address", re: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}\b/g },
  { id: "phone", level: "review", label: "US-style phone number", re: /(?<![\w.-])(?:\+1[ .-]?)?(?:\(\d{3}\) ?|\d{3}[.-])\d{3}[.-]\d{4}(?![\w-])/g },
];

export const FILE_RULES = [
  { id: "env-file", level: "fix", label: "Settings file that usually holds secrets", test: (n) => /^\.env(\..+)?$/i.test(n) && !/\.(example|sample|template)$/i.test(n) },
  { id: "key-file", level: "fix", label: "Key or certificate file", test: (n) => /\.(pem|key|p12|pfx|ppk)$/i.test(n) || /^id_(rsa|dsa|ecdsa|ed25519)$/i.test(n) },
  { id: "data-file", level: "review", label: "File that may hold customer data", test: (n) => /\.(csv|tsv|xlsx?|sqlite3?|db|sql|bak)$/i.test(n) },
];

const PLACEHOLDER = /^(?:x+|\*+|\.+)$|your[_-]|example|placeholder|change[_-]?me|replace[_-]?me|<[^>]+>|\$\{|\{\{|process\.env|os\.environ/i;

export function mask(value) {
  // Show just enough to find it again. Short values are hidden completely.
  return value.length >= 16 ? `${value.slice(0, 4)}...(${value.length} characters)` : `(hidden, ${value.length} characters)`;
}

export function scanText(text, file = "") {
  const findings = [];
  text.split(/\r?\n/).forEach((line, index) => {
    const taken = [];
    for (const rule of CONTENT_RULES) {
      for (const match of line.matchAll(rule.re)) {
        const start = match.index;
        const end = start + match[0].length;
        if (taken.some(([a, b]) => start < b && end > a)) continue;
        const value = match[1] ?? match[0];
        if ((rule.id === "assigned-secret" || rule.id === "url-password") && PLACEHOLDER.test(value)) continue;
        if (rule.id === "email" && /@(?:[\w-]+\.)*(?:example\.(?:com|org|net)|[\w-]+\.(?:png|jpe?g|gif|svg|webp))$/i.test(value)) continue;
        taken.push([start, end]);
        findings.push({
          level: rule.level,
          rule: rule.id,
          label: rule.label,
          file,
          line: index + 1,
          preview: rule.level === "fix" ? mask(value) : value,
        });
      }
    }
  });
  return findings;
}

export function scanFolder(root) {
  const findings = [];
  const skipped = [];
  let filesChecked = 0;

  const walk = (dir) => {
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch (error) {
      if (dir === root) throw error;
      skipped.push({ file: relative(root, dir), reason: "could not open folder" });
      return;
    }
    for (const entry of entries) {
      const path = join(dir, entry.name);
      const name = relative(root, path).split(sep).join("/");
      if (entry.isSymbolicLink()) {
        skipped.push({ file: name, reason: "link to another location" });
        continue;
      }
      if (entry.isDirectory()) {
        if (SKIP_DIRS.has(entry.name)) skipped.push({ file: `${name}/`, reason: "not scanned" });
        else walk(path);
        continue;
      }
      if (!entry.isFile()) continue;

      for (const rule of FILE_RULES) {
        if (rule.test(basename(path))) {
          findings.push({ level: rule.level, rule: rule.id, label: rule.label, file: name, line: null, preview: null });
        }
      }
      try {
        if (statSync(path).size > MAX_BYTES) {
          skipped.push({ file: name, reason: "larger than 5 MB" });
          continue;
        }
        const data = readFileSync(path);
        const utf16 = data[0] === 0xff && data[1] === 0xfe;
        if (!utf16 && data.includes(0)) {
          skipped.push({ file: name, reason: "not a text file" });
          continue;
        }
        filesChecked += 1;
        findings.push(...scanText(data.toString(utf16 ? "utf16le" : "utf8"), name));
      } catch {
        skipped.push({ file: name, reason: "could not be read" });
      }
    }
  };

  walk(root);
  return { filesChecked, findings, skipped };
}

function printReport({ filesChecked, findings, skipped }) {
  const show = (title, items) => {
    if (!items.length) return;
    console.log(`\n${title} (${items.length})`);
    for (const f of items) {
      console.log(`  ${f.file}${f.line ? `:${f.line}` : ""}  ${f.label}${f.preview ? `  ${f.preview}` : ""}`);
    }
  };
  const fix = findings.filter((f) => f.level === "fix");
  console.log(`Checked ${filesChecked} text files.`);
  show("FIX BEFORE PUBLISHING", fix);
  show("TAKE A LOOK", findings.filter((f) => f.level === "review"));
  if (skipped.length) {
    console.log(`\nNOT CHECKED (${skipped.length})`);
    for (const s of skipped) console.log(`  ${s.file}  ${s.reason}`);
  }
  console.log(
    fix.length
      ? "\nDo not publish yet. Remove each item above, and replace any key that was ever shared."
      : "\nNo known secret patterns found. This check cannot catch everything, so look through the files yourself too."
  );
}

function main(args) {
  const json = args.includes("--json");
  const unknown = args.filter((a) => a.startsWith("--") && a !== "--json");
  const folders = args.filter((a) => !a.startsWith("--"));
  if (unknown.length || folders.length > 1) {
    console.error("Usage: node check.mjs [folder] [--json]");
    return 2;
  }
  try {
    const result = scanFolder(resolve(folders[0] ?? "."));
    if (json) console.log(JSON.stringify(result, null, 2));
    else printReport(result);
    return result.findings.some((f) => f.level === "fix") ? 1 : 0;
  } catch (error) {
    console.error(`Could not check that folder: ${error.message}`);
    return 2;
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  process.exitCode = main(process.argv.slice(2));
}
