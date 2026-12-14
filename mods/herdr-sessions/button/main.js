import { View, div, svg } from "gpui-kit";
import { h_flex } from "gpui-base";
import { layout, openOverlay, theme } from "herdr";

export default class SidebarLauncher extends View {
  render() {
    const t = theme();
    const width = layout()?.children?.find(c => c.id === "sidebar")?.size?.px ?? 300;
    return h_flex().size_full().px(8).items_center().child(
      h_flex().id("sidebar-new-agent").flex_1().h(28).gap(6).items_center().justify_center()
        .rounded(6).bg(t.surface).border(1).border_color(t.border).text_color(t.accent)
        .hover(s => s.bg(t.hover)).cursor_pointer().tooltip("Start a new agent in its project space")
        .on_click(() => openOverlay({ mod: "herdr-sessions", props: {part:"launcher"}, kind: "popup", width: 260, height: 512 }))
        .child(svg("mods/workspace-chrome/plus.svg").size(14).flex_none())
        .when(width >= 160, el => el.child(div().text_size(12).font_medium().child("New agent")))
    );
  }
}
