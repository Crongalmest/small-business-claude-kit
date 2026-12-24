---
name: safe-to-publish
description: Checks a folder for passwords, API keys, private files and customer details before it is made public. Use when the user is about to publish, share, zip, upload or open-source a project, or asks whether a folder is safe to put on GitHub.
---

# Safe to publish

Help someone who may not be a developer find anything private in a folder before other people can see it.

## Steps

1. Confirm which folder will be published. If it is clear from the conversation, use it without asking.
2. Run the checker. It only reads files and does not use the network:

   ```
   node "${CLAUDE_SKILL_DIR}/scripts/check.mjs" "<folder>"
   ```

   Exit code 0 means no known secrets were found, 1 means something must be fixed, and 2 means it could not run.
   If Node.js is missing, say so, then search the folder yourself for the patterns listed in `scripts/check.mjs`.
3. Look at what the checker cannot judge: client names, contracts, invoices, private notes, screenshots, and files listed under "NOT CHECKED".
4. If the folder has a `.git` directory, explain that deleted secrets can remain in its history, which this checker does not read. Suggest a history scanner such as Gitleaks, or publishing a fresh copy without the old history.

## Report

Start with one line: **Not ready to publish** or **No known problems found**. Then list each problem with its file and line, why it matters, and the fix.

- Never repeat a full secret in the reply.
- A key that has been shared or uploaded must be replaced at the service that issued it. Deleting it from the file is not enough.
- `.gitignore` protects files only when Git does the upload. It does nothing when files are dragged into GitHub's website.
- Never promise that a folder is completely safe. Say what was checked and what was not.
- Ask before editing or deleting anything, and do not publish the folder yourself.
