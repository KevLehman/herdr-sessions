const actions = [
  ['new','New agent…','Choose a folder and agent'],
  ['resume','Resume session…','Search Claude and Codex history'],
  ['restart','Reopen agent tabs…','Restart idle Codex and Claude sessions after updates'],
  ['review','Review changes','Open the changes panel for this tab'],
  ['goto','Go to a tab or space…','Search all workspaces'],
  ['commands','All commands…','Open the Herdr command palette']
];
export function rows(agents, panes, input, names, hidden) {
  const byPane = new Map(panes.map(p=>[p.pane,p]));
  const q=input.trim().toLowerCase(), command=q.startsWith('>');
  const words=(command?q.slice(1):q).trim().split(/\s+/).filter(Boolean);
  const rank={blocked:0,done:1,working:2,idle:3};
  const entries=command?[]:agents.map(a=>{
    const pane=byPane.get(a.pane);
    const manual = a.tab_name && a.tab_name !== a.program?.name && !/^\d+$/.test(a.tab_name);
    const title = a.pane_name || (manual && a.tab_name) || names?.[a.pane] || a.title || a.tab_name || a.address;
    return {id:'agent:'+a.address,pane:a.pane,title:hidden ? a.program?.name || 'Agent' : title,
      detail:hidden ? a.address : [a.space_name,pane?.branch,a.program?.name,a.address].filter(Boolean).join(' · '),
      status:a.status,search:[!hidden && a.tab_name,!hidden && a.title,!hidden && pane?.cwd,a.app,a.status==='blocked'?'needs input':''].filter(Boolean).join(' ')};
  }).sort((a,b)=>(rank[a.status]??4)-(rank[b.status]??4));
  const waiting=agents.filter(a=>a.status==='blocked').sort((a,b)=>(a.since??Infinity)-(b.since??Infinity));
  if(waiting.length)entries.push({id:'next-waiting',title:'Next waiting agent',detail:'Oldest request for input',pane:waiting[0].pane});
  for(const [id,title,detail] of actions)entries.push({id,title,detail});
  return entries.filter(r=>words.every(w=>[r.title,r.detail,r.search,r.status].join(' ').toLowerCase().includes(w)));
}
