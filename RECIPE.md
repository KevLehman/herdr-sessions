# Sessions

Reopen the conversation you were working on, even when several agents share a repo. Start new agents in their project space and search the last 30 days of local sessions.

![Sessions](preview.png)

## What you see

Keep a 36px New agent control above the lists and offer Session history as a command. Use the current theme. The 640×410 command popup has a search field, six visible results and a small key hint. The 920×560 history dialog places filters and results beside a preview.

## How it behaves

Show waiting agents first, then done, working and idle. Arrow keys move selection, Enter opens and Escape closes. The command list includes the oldest waiting agent. History defaults to closed sessions. Include only 30 days of sessions with excerpts. Enter resumes, Shift+Enter splits and Ctrl+O forks. Offer a checkbox per recoverable session on startup. Restart shows individual progress and only accepts eligible agents.

## Built from

Register herdr-sessions once. Its button part tracks startup, history opens the browser with the optional query, launcher handles new agents, center handles the default popup and restart modes, and restore handles the selection dialog. Use props(), nextCommand(), agents(), terminals(), spaces(), panes(), knownAgents(), hc, tab.new, space.new and openOverlay(). Use the built-in changes panel. Share a Git checkout resolver across launcher and history. Keep history icons and its MIT notice.

## Watch out

Use a focus handle from the view context. Do not infer the conversation from a branch. Match active processes and IDs. Recheck terminal identity, folder, shell and selection before sending resume commands. Skip unverified and remote panes for automatic recovery. Clear inherited sender identity for Core input. The launcher and command center must also work without the other two mods.

## Done when

Install on a fresh main layout and open each palette command. An agent on an existing checkout joins its space. Another checkout with the same leaf name gets its own space. An ordinary terminal and a blank excerpt never appear as recovery and history candidates respectively. Exercise the restart and restore tests with fake terminals.
