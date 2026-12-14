import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {readFileSync} from "node:fs";
const read = file => readFileSync(new URL(file,import.meta.url),"utf8")
  .replace(/^import .*;$/gm,"").replace(/^export /gm,"");
const session={agent:"codex",id:"test",cwd:"/work/api/src",title:"Fix tabs"};
const spaces=[{id:"s1",active:true,machine:null,named:true,folder:"/work/site",tabs:[]},
  {id:"s2",machine:null,named:true,folder:"/work/api",tabs:[]}];
async function open(s,place="tab",fork=false) {
  const calls=[];
  const resume=vm.runInNewContext(read("../projects.js")+"\n"+read("./sessions.js")+";resume",{
    panes:()=>[],spaces:()=>spaces,exec:async(cmd,args,{cwd})=>({code:0,stdout:cwd.replace(/\/src$/,"")+"\n"}),
    run:(cmd,args)=>calls.push([cmd,structuredClone(args)])
  });
  await resume(s,place,fork);
  assert.equal(calls.length,1);
  return calls[0];
}
test("History resumes into the matching space",async()=>{
  assert.deepEqual(await open(session),["tab.new",{space:"s2",name:"Fix tabs",folder:session.cwd,argv:["codex","--no-daemon","resume","test"]}]);
});
test("fork creates a new local space for a different checkout with the same name",async()=>{
  assert.deepEqual(await open({...session,cwd:"/other/api",agent:"claude"},"tab",true),
    ["space.new",{name:"api",machine:"",folder:"/other/api",tab:"fork: Fix tabs",argv:["claude","--resume","test","--fork-session"]}]);
});
test("explicit split stays in the active pane",async()=>{
  assert.equal((await open(session,"right"))[1].place,"right");
});
