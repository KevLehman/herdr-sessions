import { openProject } from "../projects.js";
import { div, svg, image } from "gpui-kit";
import { h_flex, v_flex, Input, InputState } from "gpui-base";
import { folderKey, norm, recentList, openFolders } from "./folders.js";
import { agents, checking, exec, theme, spaces, panes, knownAgents, pickFolder, notify, run, openOverlay, closeOverlay, props, window, shared, setShared } from "herdr";

// This mod's folder, for its own icons.
const DIR = "mods/herdr-sessions/launcher";
// Agent keys, persisted for every window, set under "Edit agents…".
// Agents that aren't installed never show in the menu; edit mode lists them folded.
const HIDDEN = "agentMenu.hidden";
const PINNED = "agentMenu.pinned";

/** @param {string} key @returns {string[]} */
function keys(key) {
  const v = shared(key);
  return Array.isArray(v) ? v.filter(k => typeof k === "string") : [];
}

/** @param {string} key @param {string} agent */
function toggle(key, agent) {
  const list = keys(key);
  setShared(key, list.includes(agent) ? list.filter(k => k !== agent) : [...list, agent]);
}

export default class AgentMenu {
  init(_props, cx) {
    this.agents = [];
    this.editing = false;
    this.showMissing = false;
    this.handle = cx.focus_handle();
    this.handle.focus();
    if (checking()) return;
    cx.spawn(async cx => {
      try { this.agents = await knownAgents({ on: spaces().find(s => s.active)?.machine }); }
      catch { this.failed = true; }
      cx.notify();
    });
  }
  launch(agent, space, folder, cx) {
    if (!folder || this.launching) return;
    this.launching = true;
    cx.notify();
    cx.spawn(async cx => {
      const machine = space?.machine ?? null;
      try {
        await openProject(folder, agent.name, agent.run, machine);
      } catch {
        this.launching = false;
        notify({title:"Couldn’t open " + agent.name, body:"Check the folder and try again.", level:"error"});
        cx.notify();
        return;
      }
      const key = folderKey(machine);
      setShared(key, recentList(keys(key), folder));
      closeOverlay(props().overlay);
    });
  }
  chooseFolder(agent, space, cx) {
    this.choice = {agent,space}; this.collision = null; cx.notify();
  }
  selectFolder(folder, cx) {
    const {agent,space}=this.choice;
    const entry=openFolders(agents(),panes(),space?.machine).get(norm(folder));
    if(entry){this.collision={folder,entry};this.remote=null;cx.notify();}
    else this.launch(agent,space,folder,cx);
  }
  checkRecent(folder,cx) {
    if(this.choosing)return;
    this.choosing=true;
    cx.spawn(async cx=>{
      try{
        const result=await exec("test",["-d",folder],{on:this.choice.space?.machine,timeout:4000});
        if(result.code===0)this.selectFolder(folder,cx);
        else if(result.code===1){const key=folderKey(this.choice.space?.machine);setShared(key,keys(key).filter(p=>p!==folder));notify({title:"Folder no longer exists",level:"warning"});}
        else notify({title:"Could not check that folder",level:"warning"});
      } catch {notify({title:"Could not reach that folder",level:"warning"});}
      finally{this.choosing=false;cx.notify();}
    });
  }
  browse(agent, space, cx) {
    if (this.choosing) return;
    this.choosing = true;
    if (space?.machine) {
      // The system picker can only select folders on this Mac.
      this.remote = InputState.new({ value: space.folder || "" });
      this.remote.on("submit", (_e, cx) => { this.choosing=false; if(this.remote.value())this.selectFolder(this.remote.value(),cx); });
      this.remote.focus();
      this.remoteAgent = agent;
      this.remoteSpace = space;
      cx.notify();
      return;
    }
    cx.spawn(async cx => {
      try {
        const folder = await pickFolder({ prompt: "Start " + agent.name + " here" });
        if (folder) { this.choosing=false; this.selectFolder(folder,cx); return; }
      } catch {
        notify({ title: "Could not open the folder picker", level: "error" });
      }
      this.choosing = false;
      cx.notify();
    });
  }
  /** @param {any} hint */
  row(id, icon, name, action, hint = "", enabled = true, { close = true, dim = !enabled } = {}) {
    const t = theme();
    return h_flex().id(id).h(31).px(9).gap(10).rounded(7).items_center().flex_none()
      .text_color(dim ? t.dim : t.foreground).when(enabled, el => el.cursor_pointer().hover(s => s.bg(t.selected)))
      .on_click((_e, cx) => {
        if (!enabled) return;
        if (close) closeOverlay(props().overlay);
        action(cx);
      })
      .child(icon).child(div().flex_1().child(name)).child(div().text_size(11).text_color(t.dim).child(hint));
  }
  // Edit mode: the row itself doesn't click; its buttons do.
  button(id, file, color, action) {
    const t = theme();
    return div().id(id).size(22).rounded(5).flex().items_center().justify_center()
      .hover(s => s.bg(t.selected)).on_click(() => action())
      .child(svg(`${DIR}/${file}`).size(13).text_color(color));
  }
  editRow(a, icon, pinned, hidden) {
    const t = theme();
    return h_flex().id(a.key).h(31).pl(9).pr(4).gap(10).rounded(7).items_center().flex_none()
      .text_color(hidden ? t.dim : t.foreground)
      .child(icon).child(div().flex_1().child(a.name))
      .child(this.button(`pin-${a.key}`, "pin.svg", pinned ? t.accent : t.dim, () => toggle(PINNED, a.key)))
      .child(this.button(`eye-${a.key}`, hidden ? "eye-off.svg" : "eye.svg", hidden ? t.dim : t.foreground, () => toggle(HIDDEN, a.key)));
  }
  render() {
    const t = theme();
    if (this.launching) return div().p(10).bg(t.popover).text_color(t.muted).child("Opening agent…");
    if (this.remote) {
      const agent = this.remoteAgent, space = this.remoteSpace;
      return v_flex().p(10).gap(8).bg(t.popover).text_color(t.foreground)
        .child(div().text_size(12).child("Folder on " + space.machine))
        .child(Input.new(this.remote).h(32).px(6).bg(t.background))
        .child(this.row("remote-start", div().w(14), "Start " + agent.name, cx => {this.choosing=false; if(this.remote.value())this.selectFolder(this.remote.value(),cx);}, "", true, { close: false }))
        .child(this.row("remote-cancel", div().w(14), "Cancel", () => {}));
    }
    if(this.choice){
      const {agent,space}=this.choice, {folder,entry}=this.collision || {};
      const open=openFolders(agents(),panes(),space?.machine), recent=keys(folderKey(space?.machine));
      const options=[...new Set([...recent,...open.keys()])].slice(0,5);
      const button=(id,label,action)=>this.row(id,div().w(4),label,action,"",!this.choosing,{close:false});
      const back=button("folder-back","‹ Back",cx=>{if(this.collision)this.collision=null;else this.choice=null;cx.notify();});
      const root=v_flex().w_full().p(6).gap(2).bg(t.popover).text_size(12.8).text_color(t.foreground)
        .child(h_flex().items_center().justify_between().child(back)
          .child(div().px(9).text_size(12).font_medium().text_color(t.accent).child(agent.name)))
        .child(div().px(9).py(6).font_semibold().child(folder ? [...new Set(entry.names)].join(", ")+" already here" : "Choose a project"));
      if(folder)return root.child(div().px(9).truncate().tooltip(folder).child(folder))
        .child(button("use-checkout","Use this folder",cx=>this.launch(agent,space,folder,cx)))
        .when(Boolean(entry.branch),el=>el.child(button("new-worktree","New worktree…",()=>{
          closeOverlay(props().overlay);openOverlay({mod:"worktree",kind:"dialog",width:460,height:280,props:{folder,machine:space?.machine,action:"new",tab:agent.name,argv:agent.run}});
        })));
      return root.children(options.map((p,i)=>v_flex().id("folder-"+i).rounded(7).px(9).py(6).bg(t.surface).gap(2).cursor_pointer().hover(s=>s.bg(t.selected))
        .tooltip(p).on_click((_e,cx)=>this.checkRecent(p,cx))
        .child(h_flex().gap(6).items_center()
          .child(div().flex_1().min_w(0).truncate().font_medium().child(p.split("/").filter(Boolean).pop()||"/"))
          .child(div().text_size(11).text_color(open.has(p)?t.working:t.muted).child(open.has(p)?"Open":"Recent")))
        .child(div().truncate().text_size(11).text_color(t.muted).child(p))))
        .child(button("browse-folder",space?.machine?"Enter remote path…":"Browse…",cx=>this.browse(agent,space,cx)));
    }
    const space = spaces().find(s => s.active);
    const hidden = new Set(keys(HIDDEN));
    const pinned = keys(PINNED);
    const rank = a => { const i = pinned.indexOf(a.key); return i < 0 ? pinned.length : i; };
    const ordered = [...this.agents].sort((a, b) => rank(a) - rank(b));
    const all = ordered.filter(a => a.installed);
    const missing = ordered.filter(a => !a.installed);
    const installed = all.filter(a => !hidden.has(a.key));
    const hiddenCount = all.length - installed.length;
    const mod = window()?.platform === "macos" ? "⌘" : "Ctrl";
    const icon = a => a.tint ? svg(a.icon).size(14).text_color(t.foreground) : image(a.icon).size(14);
    const missingRow = a => h_flex().id(a.key).h(31).px(9).gap(10).items_center().flex_none().text_color(t.dim)
      .child(icon(a)).child(div().flex_1().child(a.name));
    const rows = this.editing
      ? [...all.map(a => this.editRow(a, icon(a), pinned.includes(a.key), hidden.has(a.key))),
        ...(missing.length ? [h_flex().id("missing").h(31).px(9).pt(6).gap(6).rounded(7).items_center().flex_none().text_size(11).text_color(t.dim)
          .hover(s => s.bg(t.selected)).on_click((_e, cx) => { this.showMissing = !this.showMissing; cx.notify(); })
          .child(svg(`${DIR}/${this.showMissing ? "chevron-down.svg" : "chevron-right.svg"}`).size(12).text_color(t.dim))
          .child(`Not installed (${missing.length})`),
          ...(this.showMissing ? missing.map(missingRow) : [])] : [])]
      : installed.map((a, i) => this.row(a.key, icon(a), a.name, (cx) => this.chooseFolder(a, space, cx),
        i < 9 ? `${mod} ${i + 1}` : "", !this.choosing, { close: false }));
    // Sized by its content. The agent list shows up to 9 rows (⌘1–9) and scrolls past that; its
    // height is set from its rows, since a scroll area has no height of its own.
    return v_flex().min_h(0).w_full().bg(t.popover).p(5).text_size(12.8)
      .id("agent-menu").track_focus(this.handle)
      .on_key_down((e, cx) => {
        if (this.choosing) return;
        if (!e.modifiers.control && !e.modifiers.platform) return;
        // Digits follow the menu's numbering, which edit mode doesn't show.
        const agent = !this.editing && /^[1-9]$/.test(e.key) ? installed[Number(e.key) - 1] : null;
        if (!agent && e.key !== "t" && e.key !== "n") return;
        if (agent) { this.chooseFolder(agent, space, cx); return; }
        closeOverlay(props().overlay);
        if (e.key === "t") run("tab.new", { space: space?.id });
        else run("space.new");
      })
      .child(this.row("terminal", svg("icons/shell.svg").size(14), "Terminal", () => run("tab.new", { space: space?.id }), `${mod} T`))
      .child(div().px(9).pt(8).pb(4).text_size(11).text_color(t.dim).child(this.editing ? `Installed (${all.length}) · pin or hide` : "Start an agent"))
      .child(v_flex().flex_none().h(Math.min(9, Math.max(1, rows.length)) * 31).overflow_y_scrollbar()
        .children(rows)
        .when(this.agents.length === 0, el => el.child(div().px(9).py(6).text_color(t.dim).child(this.failed ? "Could not load agents" : "Checking installed agents…")))
        .when(this.agents.length > 0 && rows.length === 0, el => el.child(div().px(9).py(6).text_color(t.dim).child(all.length && !this.editing ? "All agents hidden" : "No agents installed"))))
      .child(this.row("edit-agents", svg(`${DIR}/${this.editing ? "check.svg" : "settings.svg"}`).size(14).text_color(t.dim),
        this.editing ? "Done" : "Edit agents\u2026", (cx) => { this.editing = !this.editing; cx.notify(); },
        this.editing || hiddenCount === 0 ? "" : `${hiddenCount} hidden`, this.agents.length > 0, { close: false, dim: true }))
      .child(div().h(1).mx(4).my(5).bg(t.border))
      .child(this.row("space", div().w(14).child("+"), "New space", () => run("space.new"), `${mod} N`))
      .child(this.row("worktree", svg("mods/workspace-chrome/branch.svg").size(14), "New worktree…", () => openOverlay({ mod: "worktree", kind: "dialog", width: 460, height: 280, props: { space: space?.id, folder: panes().find(p => p.focused)?.cwd, action: "new" } }), "", Boolean(space)))
      .child(this.row("worktree-open", svg("mods/workspace-chrome/branch.svg").size(14), "Open worktree\u2026", () => openOverlay({ mod: "worktree", kind: "dialog", width: 560, height: 480, props: { space: space?.id, folder: panes().find(p => p.focused)?.cwd, action: "open" } }), "", Boolean(space)));
  }
}
