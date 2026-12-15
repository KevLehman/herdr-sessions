import { View } from "gpui-kit";
import { checking, nextCommand, openOverlay, props } from "herdr";
import Launcher from "./launcher/main.js";
import Button from "./button/main.js";
import History from "./history/main.js";
import Center from "./center/main.js";
import Restore from "./restore/main.js";

const parts = { launcher: Launcher, button: Button, history: History, center: Center, restore: Restore };
const commands = {
  history: {kind:"dialog", width:920, height:560, props:{part:"history"}},
  new: {kind:"popup", width:260, height:512, props:{part:"launcher"}},
  restart: {kind:"dialog", width:520, height:360, props:{mode:"restart"}}
};

export default class Sessions extends View {
  init(_, cx) {
    const p = props() || {};
    const part = p.part || (p.overlay ? "center" : "button");
    // Only the root extends View. Herdr would also initialize nested Views on construction.
    this.view = new parts[part]();
    this.view.init?.(p, cx);
    if (part !== "button") return;

    // One instance tracks startup even when no dialogs are open.
    this.restore = new Restore();
    this.restore.init(p, cx);
    if (!checking()) cx.spawn(async () => {
      for (;;) {
        const cmd = await nextCommand();
        if (Object.hasOwn(commands, cmd)) openOverlay({mod:"herdr-sessions", ...commands[cmd]});
      }
    });
  }

  render(cx) {
    this.restore?.track(cx);
    return this.view.render(cx);
  }
}
