import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('./restart.js',import.meta.url),'utf8')
  .replace(/^import .*;$/gm,'').replace('export class','class');
let task, clicks, labels, hidden=false;
const calls=[];
function element(){
  let id;
  const el=new Proxy({},{get:(_,key)=>(a,b)=>{
    if(key==="child" && typeof a==="string")labels.push(a);
    if(key==="id")id=a;
    if(key==="on_click")clicks[id]=a;
    if(key==="when" && a)b(el);
    return el;
  }});
  return el;
}
const Restart=vm.runInNewContext(source+';Restart',{
  div:element,v_flex:element,h_flex:element,checking:()=>false,appHome:()=>'/demo',
  agents:()=>[{address:"t1",pane:"p1",program:{name:"Codex"}}],
  shared:k=>k==="names.hidden"?hidden:{p1:"Fix pagination"},
  terminals:()=>[],exec:async(_,args)=>{
    calls.push(Array.from(args.slice(1)));
    return {code:0,stdout:JSON.stringify([['t1',11,null,'Task'],['t2',22,null,'Other'],['t3',null,'Working']])};
  }
});
const cx={spawn:fn=>task=fn(cx),notify(){}};
const view=new Restart(cx);
await task;
function draw(){labels=[];clicks={};view.render({},()=>{},cx)}
draw();
assert.match(labels.join(" "),/Fix pagination/);
hidden=true;draw();
assert.doesNotMatch(labels.join(" "),/Fix pagination|Task|Other/);
hidden=false;draw();
assert.equal(typeof clicks['select-t1'],'function','Eligible agents must be selectable');
assert.equal(clicks['select-t3'],undefined);
clicks['select-t1']({},cx);draw();
clicks['select-t2']({},cx);draw();
assert.equal(clicks.apply,undefined);
clicks['select-t2']({},cx);draw();
clicks.apply({},cx);clicks.apply({},cx);
await task;
assert.deepEqual(calls,[[],['t2:22']]);
