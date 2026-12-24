# Small Business Claude Kit

Free Claude Code skills and a plain-language guide for people who run a small business and do not write code.

> Early release. This is an independent community project, not affiliated with or endorsed by Anthropic.

## What is inside

| Skill | What it does |
| - | - |
| `safe-to-publish` | Finds passwords, API keys and private files in a folder before you put it online |
| `website-checkup` | Reviews your website as a first-time customer and ranks the fixes |
| `product-listing` | Writes honest listings for Etsy, Shopify or your own shop |
| `customer-reply` | Drafts calm replies to questions, complaints and reviews |

New to Claude Code? Start with the [getting started guide](docs/getting-started.md).

## Install

In Claude Code, run these one at a time:

```
/plugin marketplace add Crongalmest/small-business-claude-kit
```

```
/plugin install small-business-kit@small-business-claude-kit
```

The first command needs [Git](https://git-scm.com/downloads). Without Git, choose **Code > Download ZIP** on this page, unzip it, and use the folder's location in the first command instead, such as `/plugin marketplace add C:\Users\you\Downloads\small-business-claude-kit-main`. Pick the folder that contains this README.

Then ask in your own words, such as "Is this folder safe to put on GitHub?", or type `/small-business-kit:safe-to-publish`.

## Use the checker on its own

The checker works without Claude. It needs [Node.js](https://nodejs.org) 22 or newer and has nothing else to install:

```
node skills/safe-to-publish/scripts/check.mjs path/to/your/folder
```

It reads files on your computer, sends nothing anywhere, changes nothing, and never prints a full secret. Example output:

```
Checked 3 text files.

FIX BEFORE PUBLISHING (2)
  .env  Settings file that usually holds secrets
  config.js:4  Stripe secret key  sk_l...(32 characters)

TAKE A LOOK (1)
  about.html:12  Email address  jordan@somebakery.example

Do not publish yet. Remove each item above, and replace any key that was ever shared.
```

### What it cannot do

- It looks for known patterns, so it can miss secrets and raise false alarms.
- It does not read Git history, images, PDFs, zip files or files over 5 MB. It lists the files it skipped.
- For Git history or a larger team, use a dedicated scanner such as [Gitleaks](https://github.com/gitleaks/gitleaks).

## Help improve it

Ideas, corrections and first-time contributors are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for small places to start.

## License

[MIT](LICENSE)
