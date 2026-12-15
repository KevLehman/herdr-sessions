const actions = [
  ['resume','Session history','Search, resume or fork a past conversation'],
  ['new','New agent…','Choose a folder and agent'],
  ['restart','Reopen agent tabs…','Restart idle Codex and Claude sessions after updates'],
  ['review','Review changes','Open the changes panel for this tab'],
  ['goto','Go to a tab or space…','Search all workspaces'],
  ['commands','All commands…','Open the Herdr command palette']
];
const reviews={running:'Review running',question:'Review question',answer:'Review reply',ready:'Review ready'};
export function rows(agents, panes, input, names, hidden, links={}, extra={}, pids={}) {
  const byPane = new Map(panes.map(p=>[p.pane,p]));
  const q=input.trim(), command=q.startsWith('>');
  const query=(command?q.slice(1):q).trim();
  const history=query.match(/^(?:session\s+history|history|resume)(?:\s+(.+))?$/i);
  if(history)return [{id:'resume',title:actions[0][1],detail:history[1] || actions[0][2],query:history[1] || ''}];
  const words=query.toLowerCase().split(/\s+/).filter(Boolean);
  const rank={blocked:0,done:1,working:2,idle:3};
  const entries=command?[]:agents.flatMap(a=>{
    const pane=byPane.get(a.pane), pid=pids[a.address];
    const manual = a.tab_name && a.tab_name !== a.program?.name && !/^\d+$/.test(a.tab_name);
    const title=hidden ? a.program?.name || 'Agent' : a.pane_name || (manual && a.tab_name) || names?.[a.pane] || a.title || a.tab_name || a.address;
    const link=links?.[a.pane], meta=extra?.[a.address];
    const pr=!hidden && pid && link?.pid===pid && link.url?.match(/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/pull\/(\d+)$/)?.[1];
    const info=!hidden && pid && meta?.pid===pid ? meta : {};
    const review=reviews[info.review], files=info.files || [];
    const fields={pr:pr?'#'+pr:'',repo:hidden?'':[a.space_name,pane?.cwd].join(' '),file:files.join(' '),
      status:a.status,review:review?'pending reviews '+review:''};
    const search=[title,a.address,a.app,a.program?.name,a.status==='blocked'?'needs input needs you':'',
      !hidden && a.tab_name,!hidden && a.title,!hidden && pane?.branch,...Object.values(fields)].filter(Boolean).join(' ').toLowerCase();
    if(!words.every(w=>{
      const match=w.match(/^(pr|repo|file|status|review):(.+)$/);
      return match ? String(fields[match[1]] || '').toLowerCase().includes(match[2]) : search.includes(w);
    }))return [];
    const file=files.find(path=>words.some(w=>path.toLowerCase().includes(w.replace(/^file:/,''))));
    const detail=hidden ? a.address : [pr && '#'+pr,review,file,a.space_name,pane?.branch,a.program?.name,a.address].filter(Boolean).join(' · ');
    return [{id:'agent:'+a.address,pane:a.pane,title,detail,status:a.status,
      review:review && words.some(w=>/^(?:reviews?$|review:)/.test(w) || w==='pending') ? a.address : null}];
  }).sort((a,b)=>(rank[a.status]??4)-(rank[b.status]??4));
  const waiting=agents.filter(a=>a.status==='blocked').sort((a,b)=>(a.since??Infinity)-(b.since??Infinity));
  const commands=actions.map(([id,title,detail])=>({id,title,detail}));
  if(waiting.length)commands.unshift({id:'next-waiting',title:'Next waiting agent',detail:'Oldest request for input',pane:waiting[0].pane});
  return entries.concat(commands.filter(r=>words.every(w=>(r.title+' '+r.detail).toLowerCase().includes(w))));
}
