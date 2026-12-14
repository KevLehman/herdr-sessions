import { div } from 'gpui-kit';
import { v_flex,h_flex } from 'gpui-base';
import { progress,spinner } from './restart-state.js';
import { exec,appHome,checking,terminals } from 'herdr';
export class Restart {
  constructor(cx,target=null) {
    this.target=target;
    this.phase='Checking open agents…'; this.entries=[];
    if(!checking())this.call(cx,[]);
  }
  call(cx,selection){
    if(selection.length){this.phase='Reopening agents…';this.finished=new Map();}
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
    const accepted=ready?this.entries.filter(r=>r[1]):[];
    const button=(id,title,fn)=>div().id(id).rounded(5).px(9).py(4).bg(t.selected).cursor_pointer().on_click(fn).child(title);
    return v_flex().id('restart-preview').p(14).size_full().gap(7).bg(t.popover).text_color(t.foreground)
      .child(div().font_semibold().child(this.target===null?'Reopen agent tabs':'Restart agent · '+this.target))
      .child(div().text_size(12).text_color(t.muted).child(ready?(this.target===null?'Finish any unsent drafts first. Conversations reopen in their existing panes.':accepted.length?'Finish any unsent draft. This conversation will reopen in the same pane.':'This agent can’t be restarted right now.'):this.phase))
      .child(v_flex().id('restart-list').flex_1().min_h(0).overflow_y_scrollbar().gap(3).children(this.entries.map(([addr,pid,reason,name])=>{
        const p=state(addr,pid);
        return h_flex().gap(5).items_center().when(p?.active,el=>el.child(spinner(t,p.label)))
          .child(div().text_size(12).text_color(!pid && !done?t.dim:t.foreground).child([name,addr,done?pid:p?.label || reason || 'Ready'].filter(Boolean).join('  ·  ')));
      })))
      .child(h_flex().gap(8)
        .when(accepted.length>0,el=>el.child(button('apply',this.target===null?'Reopen '+accepted.length:'Restart agent',(e,cx)=>{if(this.phase==='Preview'){this.call(cx,accepted.map(([a,p])=>a+':'+p));cx.notify();}})))
        .child(button('close-restart',ready?'Cancel':'Close',close)));
  }
}
