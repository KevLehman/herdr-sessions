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
