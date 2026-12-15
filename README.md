# Sessions for Herdr

Reopen the conversation you were working on, even when several agents share a repo. Start new agents in their project space and search the last 30 days of local sessions.

![Command Center and searchable session history](demo.gif)

*Herdr previews use fictional data. [View a still image](preview.png).*

## Install

Open Herdr once to create its default layout. Use Node.js 22 and the macOS system Ruby. The local restart and recovery helpers target Codex and Claude Code, macOS zsh or bash, SQLite and the default Herdr Core state directory. History also recognizes omo, omp and pi sessions.

From this repository, run

```sh
node install.mjs
herdr-app check "${HERDR_APP_HOME:-$HOME/.config/herdr-app}/mods/herdr-sessions"
```

Select **sessions** in Herdr if this is your first mod. When you install another of these three mods, select the combined layout printed by the installer. Agent Desk, Sessions and Collab work independently. The installer adds one mod and a separate layout based on the stock main layout. It leaves your current layout, keys and existing files alone.

## Use Sessions

- Open **Session command center** from the palette. Search by agent, project, branch or status. Combine filters like `repo:demo status:working`. Agent Desk adds session-linked PR numbers (`#891` or `pr:891`). With Collab installed, search recorded edits by filename or `file:avatar`. Type `pending reviews` to open a matching peer review. Results use the current process and load in the background. Choose **Commands** to filter actions. Typing `>` does the same thing. To use **⌘K**, merge the supplied `keys.json` binding into your global keys only if the shortcut is free.
- **New agent** reuses the matching project space or creates one. Open **Session history** in the command center or palette. Type `>history refund` to start with a search, or click **Session history** to carry the current query over. History shows up to 30 days of sessions with excerpts. Filter by project or branch, search transcript text with `/`, then resume or fork.
- Keep the layout active while working so Sessions can record the current agent panes. On reopening Herdr, verified candidates in matching shells start selected. Deselect any to skip. Regular terminals are excluded.
- **Reopen agent tabs** starts with all eligible agents checked. Deselect any you want to leave running before you reopen the rest in place. Finish drafts first. The restart action can close the current process before a resume succeeds. If startup cannot be confirmed, inspect that pane before retrying.

## Data and permissions

History reads local session logs, process metadata and project paths. The searchable index under the mod’s data folder contains conversation excerpts. Herdr keeps pane associations in local storage. The mod uses Git to resolve projects, directory and text utilities to read history, and Core to start or resume agents. Restart can send status, exit and resume commands. History can place an exchange into the focused prompt using the clipboard. Review it before submitting. Starting a provider uses that provider’s own settings and network connection.

Recovery requires an identifiable conversation, matching project and an empty, recognized shell prompt. A missing record, custom prompt or unavailable session can prevent recovery. Use History to resume manually.

## Remove or update

Switch to another layout. Move `mods/herdr-sessions` and the layout files generated for it outside the Herdr home. Keep `data/herdr-sessions` if you want the local cache. Reinstall to update. The installer stops if the mod or target layout already exists.

## Check a checkout

```sh
node --test install.test.mjs mods/herdr-sessions/*/*.test.mjs
for file in mods/herdr-sessions/*/*.test.rb; do /usr/bin/ruby "$file" || exit 1; done
herdr-app check "$PWD/mods/herdr-sessions"
```

Tested on macOS with Herdr 0.1.21 and Core 0.1.23. See the [build recipe](RECIPE.md) and [source notes](NOTICE.md).
