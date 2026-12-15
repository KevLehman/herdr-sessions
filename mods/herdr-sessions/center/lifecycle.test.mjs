import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
const source=file=>readFileSync(new URL(file,import.meta.url),"utf8")
  .replace(/^import .*;$/gm,"").replace("export default class","class");
let starts=0;
class View {constructor(p){this.init?.(p,{})}}
const Center=vm.runInNewContext(source("./main.js")+";Center",{View});
Center.prototype.init=()=>starts++;
vm.runInNewContext(source("../main.js")+";new Sessions()",{
  View, Center, Launcher:null, Button:null, History:null, Restore:null, props:()=>({overlay:"test"})
});
assert.equal(starts,1,"Open the command center or restart preview only once");
