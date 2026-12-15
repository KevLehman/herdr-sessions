import { div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { appHome, checking, closeOverlay, exec, machines, notify, openOverlay, panes, props, spaces, terminals, theme, window } from "herdr";
import { live } from "../history/sessions.js";
import { candidates, selection, snapshot } from "./tabs.js";

const STORE="previous-tabs-v1";
let checkedStartup=false;
async function recovery(action,rows) {
  const result=await exec("/usr/bin/ruby",[appHome()+"/mods/herdr-sessions/restore/recover.rb",action,JSON.stringify(rows)],{timeout:120000});
  if(result.code!==0) throw Error(result.stderr.trim() || "Recovery failed");
  return JSON.parse(result.stdout);
}

export default class PreviousTabs {
  init(_props,cx) {
    this.handle=cx.focus_handle();
    this.omitted=new Set();
    if(props()?.overlay) this.handle.focus();
    else if (!checking()) cx.timer.every(10000, cx=>cx.notify());
  }
  track(cx) {
    if(checking() || !window() || !machines().some(m=>m.name===null && m.layout==="ready")) return;
    const raw=localStorage.getItem(STORE);
    let old=[];
    try {old=candidates(JSON.parse(raw || "[]"));} catch {}
    const pids=new Map(terminals().map(t=>[t.address,t.foreground?.pid]));
    const current=snapshot(spaces(),panes(),old,this.live,pids);
    const key=JSON.stringify(current.map(r=>[r.terminal,r.pid]));
    if (!this.reading && current.length && (this.key!==key || Date.now()>=this.nextSample)) {
      this.reading=true;
      this.key=key;
      this.nextSample=Date.now()+10000;
      cx.spawn(async cx=>{
        try { this.live=await live(); } catch { this.live={}; }
        finally { this.reading=false; cx.notify(); }
      });
    }
    if(!checkedStartup) {
      checkedStartup=true;
      if(old.length) cx.spawn(async()=>{
        try {
          const rows=await recovery("list",old);
          if(rows.length) openOverlay({mod:"herdr-sessions",kind:"dialog",width:660,height:410,props:{part:"restore",rows}});
        } catch(e) {notify({title:"Could not check saved sessions",body:String(e),level:"error"});}
      });
    }
    const next=JSON.stringify(current);
    if(raw!==next) localStorage.setItem(STORE,next);
  }
  restore(cx,rows) {
    const selected=selection(rows,this.omitted);
    if(this.busy || !selected.length) return;
    this.busy=true; cx.notify();
    cx.spawn(async cx=>{
      try {
        const results=await recovery("restore",selected);
        this.done=[...(this.done || []),...results.filter(r=>r.ok).map(r=>r.session)];
        const failed=results.filter(r=>!r.ok);
        if(failed.length) this.error=failed.map(r=>(rows.find(s=>s.session===r.session)?.terminal || "Session")+": "+r.error).join("; ");
        else {
          notify({title:selected.length===1?"Restored 1 agent session":"Restored "+selected.length+" agent sessions",level:"success"});
          closeOverlay(props().overlay);
        }
      } catch(e) {this.error=String(e);}
      finally {this.busy=false; cx.notify();}
    });
  }
  render(cx) {
    if(!props()?.overlay) {this.track(cx); return div();}
    const t=theme(), rows=(props().rows || []).filter(r=>!(this.done || []).includes(r.session));
    const count=selection(rows,this.omitted).length;
    const button=(id,text,act,enabled=true,primary=false)=>h_flex().id(id).h(31).px(11).items_center().rounded(6)
      .bg(primary?t.solid:t.raised).text_color(primary?t.solid_foreground:t.foreground).opacity(enabled?1:0.5)
      .cursor_pointer().on_click((_e,c)=>{if(enabled)act(c);}).child(text);
    return v_flex().id("restore-sessions").track_focus(this.handle).size_full().p(16).gap(9).bg(t.popover).text_color(t.foreground).text_size(13)
      .on_key_down((e,c)=>{if(e.key==="enter")this.restore(c,rows);else if(e.key==="escape" && !this.busy)closeOverlay(props().overlay);else return;c.stop_propagation();})
      .child(div().text_size(17).font_semibold().child("Restore agent sessions"))
      .child(div().text_color(t.muted).child("Choose the conversations to reopen in their previous panes."))
      .child(h_flex().gap(8).items_center().child(div().flex_1().child(count+" of "+rows.length+" selected"))
        .child(button("select-all","Select all",c=>{this.omitted.clear();c.notify();},!this.busy && count<rows.length))
        .child(button("select-none","Select none",c=>{this.omitted=new Set(rows.map(r=>r.session));c.notify();},!this.busy && count>0)))
      .child(v_flex().id("session-list").flex_1().min_h(0).p(5).bg(t.surface).rounded(9).overflow_y_scrollbar().children(rows.map(r=>
        h_flex().id(r.session).h(46).gap(10).px(8).rounded(6).items_center().flex_none().cursor_pointer().hover(s=>s.bg(t.hover))
          .on_click((_e,c)=>{if(this.busy)return;if(this.omitted.has(r.session))this.omitted.delete(r.session);else this.omitted.add(r.session);c.notify();})
          .child(h_flex().size(15).flex_none().rounded(4).border_1().border_color(this.omitted.has(r.session)?t.input:t.accent)
            .bg(this.omitted.has(r.session)?t.surface:t.accent).items_center().justify_center()
            .text_color(t.accent_foreground).text_size(11).font_semibold().child(this.omitted.has(r.session)?"":"✓"))
          .child(v_flex().flex_1().min_w(0).child(div().truncate().child(r.title || r.session))
            .child(div().truncate().text_size(11).text_color(t.muted).child((r.tool==="claude"?"Claude Code":"Codex")+" · "+r.folder+" · "+r.terminal))))))
      .child(div().text_color(t.blocked).child(this.error || ""))
      .child(h_flex().justify_end().gap(8).child(button("cancel","Not now",()=>closeOverlay(props().overlay),!this.busy))
        .child(button("resume",this.busy?"Restoring…":"Restore selected ("+count+")",c=>this.restore(c,rows),!this.busy && count>0,true)));
  }
}
