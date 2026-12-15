import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import vm from "node:vm";

const read = file => readFileSync(new URL(file,import.meta.url),"utf8").replace(/^import .*;$/gm,"");
const source=read("./main.js").replace("export default class","class");
const data=vm.runInNewContext(read("./sessions.js").replace(/^export /gm,"")+";({history,match,tilde,basename})",{home:()=>"/home"});
const clicks = {};
function element() {
  let id;
  const el=new Proxy({}, {get:(_,key)=>(a,b)=>{
    if(key==="id")id=a;
    if(key==="on_click")clicks[id]=a;
    if(key==="when" && a)b(el);
    return el;
  }});
  return el;
}
const ui=vm.runInNewContext(source+";new Sessions()",{
  View:class {},data,div:element,h_flex:element,v_flex:element,ScrollHandle:{new:()=>({scroll_to_item(){}})}
});
const cx={notify(){},timer:{after(){}}};
const dirs=["/work/api","/work/api/src","/other/api"];
Object.assign(ui,{all:dirs.map((cwd,i)=>({cwd,id:i,path:cwd,branch:i===0?"main":"fix"})),
  roots:new Map(dirs.map(cwd=>[cwd,cwd.replace(/\/src$/,"")])),at:0,n:0,
  liveIds:{},query:"",previews:{},input:{focus(){}}});
function pick(key,i){
  ui.filterButton(key,{});
  clicks["filter-"+key]({},cx);
  ui.choices({});
  clicks[key+"-"+i]({},cx);
}
pick("project",1);
assert.equal(ui.rows.length,2);
pick("branch",2);
assert.equal(ui.rows.length,1);
assert.equal(ui.current().cwd,dirs[1]);
pick("project",2);
assert.equal(ui.current().cwd,dirs[2]);
assert.equal(ui.branch,null);
pick("project",0);
assert.equal(ui.rows.length,3);
ui.filterButton("project",{});
clicks["filter-project"]({},cx);
const key = key=>ui.key({key,modifiers:{}},{...cx,stop_propagation(){}});
key("down");
assert.equal(ui.at,0,"the hidden session selection should not move while choosing a project");
ui.submit("tab",cx);
assert.equal(ui.project,dirs[0]);

ui.picker=null;ui.project=null;ui.branch=null;ui.at=1;
ui.update(cx);
const picked=ui.current();
ui.all=[{path:"new",id:"new",cwd:"/other"},...ui.all];
ui.update(cx,true);
assert.equal(ui.current(),picked,"Refreshing the index should keep the selected session");

let fail, job;
data.searchText=()=>new Promise((_,reject)=>{fail=reject});
const search={notify(){},timer:{after:(_,fn)=>fn(search)},spawn:fn=>job=fn(search)};
ui.query="/old";
ui.update(search);
ui.query="/current";
ui.update(cx);
fail(Error("Superseded"));
await job;
assert.equal(ui.searching,true,"A stale error cannot stop a newer search");

const reload=[];
data.preview=()=>new Promise(resolve=>reload.push(resolve));
ui.rows=[{path:"session",mtime:1}];ui.at=0;
ui.select(search);
const earlier=job;
ui.rows=[{path:"session",mtime:2}];
ui.select(search);
reload[1]([{text:"latest"}]);await job;
reload[0]([{text:"old"}]);await earlier;
assert.equal(ui.previews.session.items[0].text,"latest","Late reads must not replace newer previews");
