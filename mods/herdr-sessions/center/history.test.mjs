import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
import { rows } from "./rows.js";
const source=readFileSync(new URL("./main.js",import.meta.url),"utf8")
  .replace(/^import .*;$/gm,"").replace("export default class","class");
let opened;
vm.runInNewContext(source+';new Center().go({id:"resume"})',{
  View:class {}, props:()=>({}), closeOverlay(){},openOverlay:o=>opened=[o.mod,o.props.part]
});
assert.deepEqual(opened,["herdr-sessions","history"]);
const agents=[{address:"t1",pane:"p1",title:"Codex",status:"done"}];
const names={p1:"Fix login #32"};
assert.equal(rows(agents,[],"#32",names)[0].title,names.p1);
assert.equal(rows(agents,[],"#32",names,true).length,0);

let results=Array.from({length:9},(_,i)=>({id:"agent:t"+i,pane:"p"+i,title:"Task "+i,status:"working",detail:"Project"}));
const clicks={};
function element(){
  let id;
  const el=new Proxy({},{get:(_,k)=>(a,b)=>{
    if(k==='id')id=a;
    if(k==='on_click')clicks[id]=a;
    if(k==='when' && a)b(el);
    return el;
  }});
  return el;
}
let query='',submit,focus;
const input={value:()=>query,focus(){},set_value:v=>query=v,on:(k,fn)=>{if(k==="submit")submit=fn}};
const cx={focus_handle:()=>({}),notify(){}};
const ui=vm.runInNewContext(source+';new Center()',{
  View:class {},InputState:{new:()=>input},Input:{new:element},props:()=>({}),theme:()=>({}),
  agents:()=>[],panes:()=>[],terminals:()=>[],checking:()=>true,shared(){},rows:()=>results,div:element,h_flex:element,v_flex:element,
  closeOverlay(){},openOverlay:r=>opened=r.props,run:(_,args)=>focus=args.pane
});
ui.init({},cx);ui.at=2;ui.render(cx);
results=[results[8],...results.slice(0,8)];
ui.render(cx);submit();
assert.equal(focus,"p2","A status change must not move the selected agent");
clicks['command-mode']({},cx);
assert.equal(query,">");
ui.render(cx);clicks['command-mode']({},cx);
assert.equal(query,"");

const extra={t1:{pid:42,files:["src/widgets/avatar.js"],review:"ready"}};
const links={p1:{pid:42,url:"https://github.com/acme/demo/pull/891"}};
const lookup=(q,pid=42,hidden=false)=>rows(agents,[{pane:"p1",cwd:"/src/demo"}],q,{},hidden,links,extra,{t1:pid});
for(const q of ["#891","891","demo avatar.js","pending review","repo:demo","file:avatar","pr:891"]) {
  assert.equal(lookup(q)[0]?.pane,"p1",q);
  assert.ok(!lookup(q,42,true).some(r=>r.pane),q);
}
assert.ok(!lookup("avatar.js",43).length);
assert.ok(!lookup("#891",43).length);
assert.equal(lookup(">history")[0].title,"Session history");
assert.equal(lookup(">history refund")[0].query,"refund");
assert.equal(lookup("pending reviews")[0]?.review,"t1");
assert.equal(lookup("status:done repo:demo")[0]?.pane,"p1");
assert.equal(lookup("review:pending")[0]?.review,"t1");
assert.equal(lookup("review:pending",43).length,0);
query=">history Refund";results=lookup(query);ui.render(cx);clicks['history-command']();
assert.equal(opened.part,"history");
assert.equal(opened.query,"Refund");
ui.go(lookup("pending reviews")[0]);
assert.equal(opened.part,"review");
assert.equal(opened.address,"t1");
