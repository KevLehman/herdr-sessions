const toolOf = value => ({codex:'codex',claude:'claude','claude code':'claude','claude-code':'claude'})[String(value).toLowerCase()];

// Keep agent pane identities only, including an old agent slot now showing its shell.
export function snapshot(spaces, panes, previous = [], live = {}, pids = new Map()) {
  const tabs = new Map(spaces.filter(s=>!s.machine).flatMap(s=>s.tabs.map(t=>[t.id,{t,s}])));
  return panes.flatMap(p => {
    const ref=tabs.get(p.tab);
    if (!ref || !p.terminal || !p.cwd) return [];
    const old=previous.find(r=>r.id===p.tab && r.terminal===p.terminal && r.folder===p.cwd);
    const tool=toolOf(p.app) || toolOf(p.program?.key) || (p.program?.shell && (old?.tool || toolOf(ref.t.name)));
    if (!tool) return [];
    const row={id:p.tab,terminal:p.terminal,name:ref.t.name,space:ref.s.id,folder:p.cwd,tool};
    const pid=pids.get(p.terminal);
    if (p.program?.shell && old?.tool===tool) row.savedId=old.savedId;
    else if (pid) {
      row.pid=pid;
      row.savedId=Object.keys(live).find(id=>live[id].terminal===p.terminal && live[id].pid===pid)
        || (old?.pid===pid && old.tool===tool ? old.savedId : undefined);
    }
    return [row];
  });
}

// The first snapshot format stored tab names, including plain terminals.
export function candidates(rows) {
  return rows.flatMap(r=>{
    const tool=toolOf(r.tool) || toolOf(r.name);
    return tool && !r.machine && r.terminal && r.folder ? [{...r,tool}] : [];
  });
}

export function selection(rows, omitted = new Set()) {
  return rows.filter(r=>r.session && !omitted.has(r.session));
}
