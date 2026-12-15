import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import * as folders from "./folders.js";

const source = ["../projects.js","main.js"].map(file=>readFileSync(new URL(file, import.meta.url), "utf8")).join("\n")
  .replace(/^import .*;$/gm, "").replace(/^export /gm,"").replace("default class", "class");
const agent = { name: "Codex", run: ["codex", "--no-daemon"] };
const active = { id:"a", machine:null, active:true, folder:"/home", tabs:[{id:"first"},{id:"later"}] };
const other = { id:"b", machine:null, named:true, name:"api", folder:"/work/api", tabs:[{id:"third"}] };
const panes = [{tab:"first",cwd:"/work/site"}, {tab:"later",pane:"p2",cwd:"/work/tools"}, {tab:"third",cwd:"/work/site"}];

test("Herdr's one-shot checker does not schedule background agent discovery",()=>{
  const Menu=vm.runInNewContext(source+";AgentMenu",{ View:class {}, checking:()=>true });
  new Menu().init({}, {focus_handle:()=>({focus(){}}),spawn(){assert.fail("background task started in checker")}});
});

async function launch(folder, spaces = [active, other], from = active) {
  const calls = [];
  let task;
  const cx = { notify(){}, spawn(fn){ task = fn(cx); } };
  const Menu = vm.runInNewContext(source + ";AgentMenu", {
    ...folders, View:class {}, props:()=>({}), closeOverlay(){}, setShared(){}, shared(){},
    spaces:()=>spaces, panes:()=>panes, agents:()=>[{address:"t2",pane:"p2"}],
    exec:async (cmd,args,opts)=>{
      assert.equal(cmd, "git");
      assert.equal(opts.on ?? null, from.machine);
      const root = opts.cwd.replace(/\/(src|lib)$/, "");
      return {code:root === "/notes" ? 128 : 0, stdout:root+"\n"};
    },
    run:(cmd,args)=>calls.push([cmd, structuredClone(args)])
  });
  const menu = new Menu();
  menu.chooseFolder(agent,from,cx);
  menu.selectFolder(folder,cx);
  if (folder === "/work/tools") {
    assert.equal(menu.collision.folder,folder);
    assert.equal(calls.length,0);
    menu.launch(agent,from,folder,cx);
  }
  await task;
  assert.equal(calls.length,1);
  return calls[0];
}

test("a later tab in a mixed space does not own the project", async ()=>{
  assert.deepEqual(await launch("/work/tools"), ["space.new", {
    name:"tools", tab:agent.name, folder:"/work/tools", machine:"", argv:agent.run
  }]);
});
test("reuse a named project across spaces and keep the selected subfolder", async ()=>{
  assert.deepEqual(await launch("/work/api/src"), ["tab.new", {
    name:agent.name, folder:"/work/api/src", space:"b", argv:agent.run
  }]);
});
test("match unnamed spaces by their first terminal's checkout", async ()=>{
  assert.equal((await launch("/work/site/lib"))[1].space, "a");
  const sibling = {...other, folder:"/work/api/lib", name:"backend"};
  assert.equal((await launch("/work/api/src",[active,sibling]))[1].space, "b");
});
test("same names and nested checkouts are distinct, non-git folders work", async ()=>{
  for (const path of ["/other/api","/work/api/nested","/notes"])
    assert.equal((await launch(path))[0],"space.new");
});
test("never cross machines", async ()=>{
  const remote = {...active, id:"remote/a", machine:"remote"};
  const [,args] = await launch("/work/api",[remote,other],remote);
  assert.equal(args.machine,"remote");
});

test("A launch failure keeps the chosen agent and allows retry",async()=>{
  let task, error, closes=0;
  const cx={notify(){},spawn:fn=>task=fn(cx)};
  const Menu=vm.runInNewContext(source+";AgentMenu",{
    ...folders,View:class {},props:()=>({}),closeOverlay(){closes++},notify:n=>error=n,
    spaces:()=>[],panes:()=>[],exec:async()=>({code:1}),run(){throw Error("unavailable")}
  });
  const menu=new Menu();
  menu.chooseFolder(agent,active,cx);
  menu.launch(agent,active,"/work",cx);
  await task;
  assert.equal(menu.launching,false);
  assert.equal(menu.choice.agent,agent);
  assert.equal(closes,0);
  assert.equal(error.level,"error");
});
