import { exec, panes, run, spaces } from "herdr";

const normalize = path => path?.replace(/\/+$/, "") || (path ? "/" : "");

export async function checkout(cwd, on = null) {
  try {
    const r = await exec("git", ["rev-parse", "--show-toplevel"], { cwd, on, timeout: 4000 });
    if (r.code === 0) return normalize(r.stdout.replace(/\n$/, ""));
  } catch { /* Git may be unavailable on this machine. */ }
  return normalize(cwd);
}

export async function openProject(folder, name, argv, machine = null) {
  const root = await checkout(folder, machine);
  const ps = panes();
  for (const s of spaces()) {
    if (s.machine !== machine) continue;
    // Unnamed spaces follow their first terminal, even when later tabs use other repos.
    const tabs = new Set(s.tabs.map(t => t.id));
    const first = ps.find(p => tabs.has(p.tab) && p.cwd);
    const path = normalize((s.named && s.folder) || first?.cwd || s.folder);
    if (path === root || path === normalize(folder) ||
        (path.startsWith(root + "/") && await checkout(path, machine) === root)) {
      return run("tab.new", { space:s.id, name, folder, argv });
    }
  }
  return run("space.new", { machine:machine ?? "", name:root.split("/").pop() || "/", tab:name, folder, argv });
}
