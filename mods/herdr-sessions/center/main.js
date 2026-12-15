import { div } from 'gpui-kit';
import { v_flex,h_flex,InputState,Input } from 'gpui-base';
import { agents,appHome,checking,exec,panes,terminals,theme,props,run,openOverlay,closeOverlay,shared } from 'herdr';
import { Restart } from './restart.js';
import { rows } from './rows.js';
export default class Center {
  init(_p,cx) {
    const p=props();
    if(p?.mode==='restart' || p?.mode==='restart-one'){
      this.restart=new Restart(cx,p.mode==='restart-one' ? String(p.address || '') : null);return;
    }
    this.at=0; this.offset=0; this.handle=cx.focus_handle();
    this.input=InputState.new({placeholder:'Search agents, #PR, file, repo or pending reviews…'});
    this.input.on('change',(_e,cx)=>{this.at=this.offset=0;this.selected=null;this.wheel=0;cx.notify();});
    this.input.on('submit',()=>{
      const list=this.list();
      this.go(this.selected ? list.find(r=>r.id===this.selected) : list[this.at]);
    });
    this.input.focus();
    if(!checking() && !shared("names.hidden")){
      this.loading=true;
      cx.spawn(async cx=>{
        try {
          const result=await exec("/usr/bin/ruby",[appHome()+"/mods/herdr-sessions/center/search.rb"],{timeout:10000});
          if(result.code)throw Error();
          this.extra=JSON.parse(result.stdout);
        } catch { this.unavailable=true; }
        finally { this.loading=false; cx.notify(); }
      });
    }
  }
  list(){
    const pids=Object.fromEntries(terminals().map(t=>[t.address,t.foreground?.pid]));
    return rows(agents(),panes(),this.input.value()||'',shared('agent.taskNames'),shared('names.hidden'),
      shared('agent.pullRequests'),this.extra,pids);
  }
  close(){closeOverlay(props().overlay);}
  go(r){
    if(!r)return;
    this.close();
    if(r.review)openOverlay({mod:'herdr-collab',kind:'dialog',width:610,height:490,props:{part:'review',address:r.review}});
    else if(r.pane)run('pane.focus',{pane:r.pane});
    else if(r.id==='new')openOverlay({mod:'herdr-sessions',props:{part:'launcher'},kind:'popup',width:260,height:512});
    else if(r.id==='restart')openOverlay({mod:'herdr-sessions',kind:'dialog',width:520,height:360,props:{mode:'restart'}});
    else if(r.id==='resume')openOverlay({mod:'herdr-sessions',kind:'dialog',width:920,height:560,props:{part:'history',query:r.query || ''}});
    else if(r.id==='review'){run('layout.select',{stack:'panel-body',child:'changes'});run('layout.show',{id:'panel'});}
    else if(r.id==='goto')run('mod.open',{name:'picker'});
    else if(r.id==='commands')run('app.palette');
  }
  render(cx){
    if(this.restart)return this.restart.render(theme(),()=>this.close(),cx);
    const list=this.list(), t=theme(), n=list.length, page=6;
    const query=this.input.value().trimStart(), commands=query.startsWith('>');
    const selected=list.findIndex(r=>r.id===this.selected);
    this.at=selected>=0 ? selected : Math.max(0,Math.min(this.at,n-1));
    this.selected=list[this.at]?.id;
    this.offset=Math.max(0,Math.min(this.at,Math.max(this.offset,this.at-page+1),Math.max(0,n-page)));
    const move=(step,cx)=>{
      if(!n)return;
      this.at=((this.at+step)%n+n)%n;
      this.selected=list[this.at].id;
      cx.notify();
    };
    const status={blocked:'Needs you',done:'Done',working:'Working',idle:'Idle'};
    return v_flex().id('agent-center').track_focus(this.handle).w_full().p(14).gap(7).bg(t.popover).text_color(t.foreground)
      .on_key_down((e,cx)=>{
        if(e.key==='escape')this.close();
        else if(e.key==='down'||e.key==='up')move(e.key==='down'?1:-1,cx);
        else return;
        cx.stop_propagation();
      })
      .child(h_flex().items_center().gap(8)
        .child(div().text_size(16).font_semibold().child('Command center'))
        .child(div().flex_1())
        .child(div().id('history-command').px(9).py(4).rounded(6).bg(t.surface)
          .text_color(t.accent).text_size(12).cursor_pointer().hover(el=>el.bg(t.hover))
          .tooltip('Search session history · >history')
          .on_click(()=>this.go({id:'resume',query:list[0]?.query ?? (commands?'':query)})).child('Session history'))
        .child(div().id('command-mode').px(9).py(4).rounded(6).bg(commands?t.selected:t.surface)
          .text_color(commands?t.accent:t.muted).text_size(12).cursor_pointer().hover(el=>el.bg(t.hover))
          .tooltip('Type > to filter commands').on_click((_,cx)=>{
            this.input.set_value(commands?query.slice(1).trimStart():'>'+query);
            this.input.focus();cx.notify();
          }).child(commands?'Show all':'> Commands')))
      .child(Input.new(this.input).h(36).px(10).rounded(8).border_1().border_color(t.accent)
        .bg(t.surface).text_color(t.foreground).text_size(13))
      .child(v_flex().id('agent-results').on_scroll_wheel((e,cx)=>{
        this.wheel=(this.wheel||0)+(e.delta_lines?.y ?? e.delta.y/44);
        const steps=Math.trunc(this.wheel);
        if(steps){this.wheel-=steps;move(-steps,cx);}
      })
        .children(list.slice(this.offset,this.offset+page).map(r=>h_flex().id(r.id).h(44).px(10).gap(10)
          .items_center().rounded(7).cursor_pointer().when(r.id===this.selected,el=>el.bg(t.selected))
          .hover(el=>el.bg(t.hover)).on_click(()=>this.go(r))
          .child(r.status ? div().size(7).rounded(4).bg(t[r.status]||t.dim) : div().w(7).text_color(t.accent).child('›'))
          .child(v_flex().flex_1().min_w(0).gap(2)
            .child(div().truncate().text_size(13).font_medium().child(r.title))
            .child(div().truncate().text_size(11).text_color(t.muted).child(r.detail)))
          .when(Boolean(r.status),el=>el.child(div().text_size(11).text_color(t[r.status]||t.muted).child(status[r.status]||r.status)))
          .when(r.id===this.selected,el=>el.child(div().text_size(13).text_color(t.accent).child('↵'))))))
      .when(!n,el=>el.child(div().p(12).text_color(t.muted).child(this.loading?'Checking files and reviews…':'No matches. Try Session history or a shorter search.')))
      .child(h_flex().items_center().justify_between().text_size(11).text_color(t.muted)
        .child(div().child(this.unavailable?'Files and reviews unavailable':list[this.at]?.review?'Enter   Open peer review      Esc   Close':'↑ ↓   Navigate      Enter   Open      Esc   Close'))
        .child(div().child(n?(this.at+1)+' of '+n:'')));
  }
}
