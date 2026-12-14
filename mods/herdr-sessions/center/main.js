import { View, div } from 'gpui-kit';
import { v_flex,h_flex,InputState,Input } from 'gpui-base';
import { agents,panes,theme,props,run,openOverlay,closeOverlay,shared } from 'herdr';
import { Restart } from './restart.js';
import { rows } from './rows.js';
export default class Center extends View {
  init(_p,cx) {
    const p=props();
    if(p?.mode==='restart' || p?.mode==='restart-one'){
      this.restart=new Restart(cx,p.mode==='restart-one' ? String(p.address || '') : null);return;
    }
    this.at=0; this.offset=0; this.handle=cx.focus_handle();
    this.input=InputState.new({placeholder:'Search agents, projects, branches…   > for commands'});
    this.input.on('change',(_e,cx)=>{this.at=this.offset=0;cx.notify();});
    this.input.on('submit',()=>this.go(this.list()[this.at]));
    this.input.focus();
  }
  list(){return rows(agents(),panes(),this.input.value()||'',shared('agent.taskNames'),shared('names.hidden'));}
  close(){closeOverlay(props().overlay);}
  go(r){
    if(!r)return;
    this.close();
    if(r.pane)run('pane.focus',{pane:r.pane});
    else if(r.id==='new')openOverlay({mod:'herdr-sessions',props:{part:'launcher'},kind:'popup',width:260,height:512});
    else if(r.id==='restart')openOverlay({mod:'herdr-sessions',kind:'dialog',width:520,height:360,props:{mode:'restart'}});
    else if(r.id==='resume')openOverlay({mod:'herdr-sessions',kind:'dialog',width:920,height:560,props:{part:'history'}});
    else if(r.id==='review'){run('layout.select',{stack:'panel-body',child:'changes'});run('layout.show',{id:'panel'});}
    else if(r.id==='goto')run('mod.open',{name:'picker'});
    else if(r.id==='commands')run('app.palette');
  }
  render(cx){
    if(this.restart)return this.restart.render(theme(),()=>this.close(),cx);
    const list=this.list(), t=theme(), n=list.length, page=8;
    this.at=Math.max(0,Math.min(this.at,n-1));
    this.offset=Math.max(0,Math.min(this.at,Math.max(this.offset,this.at-page+1),Math.max(0,n-page)));
    const move=(step,cx)=>{if(n)this.at=(this.at+step+n)%n;cx.notify();};
    return v_flex().id('agent-center').track_focus(this.handle).w_full().p(14).gap(6).bg(t.popover).text_color(t.foreground)
      .on_key_down((e,cx)=>{if(e.key==='escape')this.close();else if(e.key==='down'||e.key==='up')move(e.key==='down'?1:-1,cx);else return;cx.stop_propagation();})
      .child(div().font_semibold().child('Command center'))
      .child(h_flex().h(36).px(8).rounded(6).border_1().border_color(t.accent).child(Input.new(this.input).flex_1().h_full().text_color(t.foreground)))
      .child(v_flex().id('agent-results').on_scroll_wheel((e,cx)=>{if(e.delta.y)move(e.delta.y<0?1:-1,cx);})
        .children(list.slice(this.offset,this.offset+page).map((r,i)=>h_flex().id(r.id).h(32).px(8).gap(8).items_center().rounded(5).cursor_pointer()
          .when(i+this.offset===this.at,el=>el.bg(t.selected)).hover(s=>s.bg(t.hover)).on_click(()=>this.go(r))
          .child(div().w(12).text_color(t[r.status]||t.accent).child(r.status?'●':'›'))
          .child(div().flex_1().min_w(0).truncate().child(r.title))
          .child(div().max_w(290).truncate().text_size(11).text_color(t.muted).child(r.detail)))))
      .when(!n,el=>el.child(div().p(8).text_color(t.dim).child('No matches')))
      .child(div().text_size(11).text_color(t.dim).child('↑ ↓  select     ↵  open     esc  close'));
  }
}
