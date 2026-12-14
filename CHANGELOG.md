# Changelog

## 0.1.0 · Local preview

- Open **Session command center** from the palette. Search by project, agent or branch, or type `>` for commands. To use **⌘K**, merge the supplied `keys.json` binding into your global keys only if the shortcut is free.
- **New agent** reuses the matching project space or creates one. **History** shows recent sessions with an excerpt. Filter by project or branch, search transcript text with `/`, then resume or fork.
- Keep the layout active while working so Sessions can record the current agent panes. On reopening Herdr, verified candidates in matching shells start selected. Deselect any to skip. Regular terminals are excluded.
- **Reopen agent tabs** restarts selected eligible agents in place. Finish drafts first. The restart action can close the current process before a resume succeeds. If startup cannot be confirmed, inspect that pane before retrying.
