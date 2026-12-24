# Contributing

You do not need to be a developer to help. Clearer wording and reports of confusing steps are as welcome as code.

## Good first contributions

- Add a detection rule to `safe-to-publish` for a service small businesses use, such as Square, Mailchimp or Twilio.
- Report a false alarm from the checker. Replace the real value with a made-up one first.
- Translate `docs/getting-started.md`.
- Add a request to the guide that worked for your business, and say what it did.
- Propose a new skill for a job small business owners do often.

## Adding a detection rule

1. Add an entry to `CONTENT_RULES` in `skills/safe-to-publish/scripts/check.mjs`. Link the service's documentation for the key format in your pull request.
2. Add a sample to `tests/check.test.mjs`. Build it with `fake(...)` so no key-shaped text is saved in the repo.
3. Run `node --test`.

## Adding a skill

Create `skills/<name>/SKILL.md` with a `name` and a `description` that says when to use it. Keep it short, use plain language, and never let it invent facts, send messages or publish anything on its own. Then run `claude plugin validate .`

## Pull requests

Keep each one to a single change, and say what you tested. Never include real keys or customer details, even in an example.
