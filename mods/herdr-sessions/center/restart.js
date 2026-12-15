import { div } from 'gpui-kit';
import { v_flex,h_flex } from 'gpui-base';
import { progress,spinner } from './restart-state.js';
import { exec,appHome,checking,terminals,agents,shared } from 'herdr';
export class Restart {
  constructor(cx,target=null) {
    this.target=target; this.omitted=new Set();
    this.phase='Checking open agents…'; this.entries=[];
    if(!checking())this.call(cx,[]);
  }
  call(cx,selection){
    if(selection.length){
      this.phase='Reopening agents…';this.finished=new Map();
      this.entries=this.entries.filter(([addr,pid])=>pid && !this.omitted.has(addr));
    }
    cx.spawn(async cx=>{
      try{
        const args=!selection.length && this.target!==null?['--preview-one',this.target]:selection;
        const r=await exec('/usr/bin/ruby',[appHome()+'/mods/herdr-sessions/center/restart.rb',...args],{timeout:600000});
        if(r.code)throw Error(r.stderr.trim()||'Could not contact Herdr');
        const entries=JSON.parse(r.stdout);
        this.entries=this.target===null?entries:entries.filter(([addr])=>addr===this.target);
        if(this.target!==null && this.entries.length!==1)throw Error('Selected agent is unavailable');
        this.phase=selection.length?'Results':'Preview';
      }catch(e){this.phase='Unavailable';this.entries=[['',null,String(e.message||e)]];}
      cx.notify();
    });
  }
  render(t,close,cx){
    const ready=this.phase==='Preview',done=this.phase==='Results';
    const running=this.phase==='Reopening agents…';
    const current=new Map((running?terminals():[]).map(t=>[t.address,progress(t)]));
    const state=(addr,pid)=>{
      const p=current.get(addr);
      if(!running || !pid)return null;
      if(p?.pid===pid){if(!p.active)this.finished.set(addr,p);return p;}
      return this.finished.get(addr) || {label:'Queued',active:false};
    };
    const hidden=shared('names.hidden');
    const byAddress=new Map(agents().map(a=>[a.address,a]));
    const names=hidden?null:shared('agent.taskNames');
    const batch=this.target===null;
    const eligible=ready?this.entries.filter(r=>r[1]):[];
    const selected=eligible.filter(([addr])=>!this.omitted.has(addr));
    const canStart=selected.length>0;
    const button=(id,title,fn,primary=false)=>h_flex().id(id).rounded(7).px(10).h(30).items_center()
      .bg(primary?t.solid:t.raised).text_color(primary?t.solid_foreground:t.foreground).text_size(12)
      .cursor_pointer().hover(s=>s.bg(primary?t.accent:t.hover)).on_click(fn).child(title);
    const hint=batch?'Finish unsent drafts first. Selected agents reopen in their current panes.'
      :canStart?'Finish any unsent draft first. This agent will reopen in the same pane.':'This agent can’t restart right now.';
    return v_flex().id('restart-preview').p(14).size_full().gap(9).bg(t.popover).text_color(t.foreground)
      .child(div().text_size(16).font_semibold().child(batch?'Reopen agent tabs':'Restart agent · '+this.target))
      .child(div().text_size(12).text_color(t.muted).child(ready?hint:this.phase))
      .child(v_flex().id('restart-list').flex_1().min_h(0).rounded(8).bg(t.surface).p(5).overflow_y_scrollbar()
        .when(ready && !this.entries.length,el=>el.child(div().p(8).text_size(12).text_color(t.muted).child('No Codex or Claude agents are open.')))
        .children(this.entries.map(([addr,pid,reason,name])=>{
          const p=state(addr,pid), included=!this.omitted.has(addr);
          const agent=byAddress.get(addr);
          const title=!hidden && (agent?.pane_name || names?.[agent?.pane] || agent?.title);
          const detail=[hidden?agent?.program?.name:name,addr].filter(Boolean).join(' · ');
          const label=done?pid:p?.label || reason || 'Ready';
          return h_flex().gap(8).px(8).py(7).rounded(6).flex_none().items_center()
            .when(Boolean(batch && ready && pid),el=>el.id('select-'+addr).cursor_pointer().hover(s=>s.bg(t.hover))
              .on_click((_,cx)=>{
                if(this.phase!=='Preview')return;
                if(this.omitted.has(addr))this.omitted.delete(addr);else this.omitted.add(addr);
                cx.notify();
              })
              .child(h_flex().size(15).flex_none().rounded(4).border_1().border_color(included?t.accent:t.input)
                .bg(included?t.accent:t.surface).items_center().justify_center().text_size(11).text_color(t.accent_foreground)
                .child(included?'✓':'')))
            .when(Boolean(p?.active),el=>el.child(spinner(t,p.label)))
            .child(v_flex().flex_1().min_w(0).gap(2)
              .when(Boolean(title),el=>el.child(div().truncate().text_size(13).font_medium().tooltip(title).child(title)))
              .child(div().truncate().text_size(12).text_color(title || (!pid && !done)?t.muted:t.foreground)
                .child(detail || 'Unavailable')))
            .child(div().max_w(280).truncate().text_size(12).tooltip(String(label)).text_color(done && pid!=='reopened'?t.blocked:t.muted).child(String(label)));
        })))
      .child(h_flex().gap(8).items_center()
        .when(batch && eligible.length>0,el=>el.child(button('toggle-all',selected.length===eligible.length?'Clear all':'Select all',(_,cx)=>{
          this.omitted=selected.length===eligible.length?new Set(eligible.map(r=>r[0])):new Set();
          cx.notify();
        })))
        .child(div().flex_1())
        .child(button('close-restart',ready?'Cancel':'Close',close))
        .when(canStart,el=>el.child(button('apply',batch?'Reopen '+selected.length:'Restart agent',(_,cx)=>{
          if(this.phase!=='Preview')return;
          this.call(cx,selected.map(([a,p])=>a+':'+p));cx.notify();
        },true))));
  }
}
