// The editor's Help button turns every circled ? yellow. One mark on <html> does it (styles in onyx.css), so a (?) in a
// panel opened afterwards is yellow too.
export function setHelpHighlight(on, root = document.documentElement) {
  if (on) root.setAttribute("data-help-on", "");
  else root.removeAttribute("data-help-on");
}
