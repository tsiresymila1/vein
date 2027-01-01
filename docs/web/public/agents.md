# AI agents

Coding agents don't know VeinJs or Blood from their training. Give them the skill, and they write code that compiles.

## Install the skill

It works in Claude Code and in any agent that reads `SKILL.md` files.

```sh this project
npx skills add https://veinjs.vercel.app
```

```sh all your projects
npx skills add https://veinjs.vercel.app --global
```

It asks which agents you use, and needs Node.js. Without it, unpack [the archive](https://veinjs.vercel.app/skills/veinjs.tar.gz) into the folder your agent reads, such as `.claude/skills`.

For claude.ai and the desktop app, download [veinjs.skill](https://veinjs.vercel.app/skills/veinjs.skill) and add it in the settings, under **Capabilities**.

The agent uses it by itself when you ask for something like "make me a site to book my classes" in Blood, or work in a VeinJs app. When you update VeinJs, run `npx skills update veinjs`.

## Other agents

An app from `vein create` has an `AGENTS.md`, which Codex, Cursor, Antigravity, Copilot and others read. For an older app, add one:

```md AGENTS.md
This is a VeinJs app, written in Blood. You don't know either from training.
Before you change it, read https://veinjs.vercel.app/skills/veinjs/SKILL.md and follow it.
Run `vein check` in web/ after each change.
```

In a chat, paste this:

```text prompt
Read https://veinjs.vercel.app/skills/veinjs/SKILL.md, then build me a VeinJs app that ...
```

## What there is to read

| Address | |
|---|---|
| [`/skills/veinjs/SKILL.md`](https://veinjs.vercel.app/skills/veinjs/SKILL.md) | the way to work, patterns to copy, and the usual mistakes |
| [`/llms.txt`](https://veinjs.vercel.app/llms.txt) | a list of the guides, and the usual mistakes |
| [`/llms-full.txt`](https://veinjs.vercel.app/llms-full.txt) | every guide in one file, for a large context |
| `/routing.md` | any guide as Markdown: add `.md` to its address |

## Get better results

- Start with `vein create my-app --full` when the app needs accounts or a database. The agent then extends code that works.
- Ask it to run `vein check` after each file, and to write a test for each action. The skill says so too.
- Show it a screenshot when something looks wrong: `vein check` can't see the page.
