import type { ScoreResult } from "../../core/src/types";

const COLORS = {
  high: { bg: "#fdecea", border: "#d93025", text: "#7a1810", label: "High risk" },
  warn: { bg: "#fff4e0", border: "#f29900", text: "#6b4400", label: "Be careful" },
} as const;

export function clearBanner(before: HTMLElement): void {
  const prev = before.previousElementSibling;
  if (prev?.classList.contains("vaultline-host")) {
    prev.remove();
  }
}

// onReport clicks Gmail's own "Report spam" control and resolves to whether it found one.
export function showBanner(
  before: HTMLElement,
  result: ScoreResult,
  onReport: () => Promise<boolean>
): void {
  clearBanner(before);

  const c = COLORS[result.level as "high" | "warn"];

  const host = document.createElement("div");
  host.className = "vaultline-host";
  const root = host.attachShadow({ mode: "open" });

  const style = document.createElement("style");
  style.textContent = `
    .box { font: 14px/1.5 Arial, sans-serif; margin: 8px 0 12px; padding: 12px 14px;
           border-left: 5px solid ${c.border}; background: ${c.bg}; color: ${c.text};
           border-radius: 4px; }
    .title { font-weight: bold; margin-bottom: 4px; }
    ul { margin: 4px 0 8px 18px; padding: 0; }
    button { cursor: pointer; border: 1px solid ${c.border}; background: white;
             color: ${c.text}; border-radius: 4px; padding: 4px 10px; font-size: 13px; }
    button:disabled { cursor: default; opacity: .7; }
    .note { margin-top: 6px; font-size: 12px; }
  `;

  const box = document.createElement("div");
  box.className = "box";

  const title = document.createElement("div");
  title.className = "title";
  title.textContent = `Vaultline: ${c.label} (score ${result.score})`;

  const list = document.createElement("ul");
  for (const hit of result.hits) {
    const li = document.createElement("li");
    li.textContent = hit.reason; // textContent only: mail-derived text is never parsed as HTML
    list.appendChild(li);
  }

  const note = document.createElement("div");
  note.className = "note";

  const button = document.createElement("button");
  button.textContent = "Report spam (Gmail)";
  button.addEventListener("click", async () => {
    button.disabled = true;
    const ok = await onReport();
    if (ok) {
      button.textContent = "Reported through Gmail";
      note.textContent = "";
    } else {
      button.disabled = false;
      note.textContent =
        "Could not find Gmail's Report spam control. Use the Report spam icon in Gmail's toolbar or the \u22EE menu.";
    }
  });

  box.append(title, list, button, note);
  root.append(style, box);
  before.parentElement?.insertBefore(host, before);
}
