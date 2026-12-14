export const folderKey = machine => JSON.stringify(['agentMenu.recentFolders',machine || null]);
export const norm = path => typeof path === 'string' ? path.replace(/\/+$/,'') || (path ? '/' : '') : '';
export function recentList(previous, path) {
  return [...new Set([path,...previous].map(norm).filter(Boolean))].slice(0,5);
}
export function openFolders(agents, panes, machine) {
  const byId=new Map(panes.map(p=>[p.pane,p])), result=new Map();
  for (const a of agents) {
    const on=a.address.includes('/') ? a.address.split('/')[0] : null;
    if(on !== (machine || null)) continue;
    const p=byId.get(a.pane), dir=norm(p?.cwd);
    if(!dir) continue;
    const entry=result.get(dir) || {names:[],branch:null};
    entry.names.push(a.program?.name || 'Agent'); entry.branch ||= p.branch; result.set(dir,entry);
  }
  return result;
}
