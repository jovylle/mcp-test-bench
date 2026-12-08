import { h } from "../dom";

/** A button that copies text and says so. Falls back to a message if the clipboard is blocked. */
export function copyButton(label: string, getText: () => string, cls = "small"): HTMLButtonElement {
  const b = h("button", { type: "button", class: cls }, label);
  b.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(getText());
      b.textContent = "Copied";
    } catch {
      b.textContent = "Copy failed";
    }
    setTimeout(() => (b.textContent = label), 1500);
  });
  return b;
}
