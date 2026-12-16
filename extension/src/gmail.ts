import type { Email } from "../../core/src/types";

export interface OpenMessage {
  bodyEl: HTMLElement;
  email: Email;
}

const PERSONAL_DOMAINS = new Set(["gmail.com", "googlemail.com"]);

// A hostile mail must not be able to stall the Gmail tab with a huge body or thousands of links.
const MAX_BODY_CHARS = 50_000;
const MAX_LINKS = 200;

export function detectUserAccount(): { domain: string; institute: string } {
  // Gmail's account button carries the signed-in address in its aria-label.
  const accountEl = document.querySelector<HTMLElement>('a[aria-label*="@"]');
  const source = `${accountEl?.getAttribute("aria-label") ?? ""} ${document.title}`;
  const match = source.match(/[a-z0-9._%+-]+@([a-z0-9.-]+\.[a-z]{2,})/i);
  const domain = match?.[1]?.toLowerCase() ?? "";

  if (!domain || PERSONAL_DOMAINS.has(domain)) {
    return { domain: "", institute: "" };
  }

  // Workspace name from a title like "Inbox - user@college.edu - Example University Mail"
  const titleParts = document.title.split(" - ").map((s) => s.trim());
  const mailPart = titleParts.find((p) => /\bmail\b/i.test(p) && !/^gmail$/i.test(p));
  const institute = mailPart ? mailPart.replace(/\s+mail$/i, "").trim() : "";

  return { domain, institute };
}

function unwrapUrl(raw: string): string {
  try {
    const url = new URL(raw);
    if (
      (url.hostname === "www.google.com" || url.hostname === "google.com") &&
      url.pathname === "/url"
    ) {
      const target = url.searchParams.get("q") || url.searchParams.get("url");
      if (target && target.startsWith("http")) return target;
    }
  } catch {
    // ignore malformed URL
  }
  return raw;
}

function findSubjectFor(bodyEl: HTMLElement): string {
  const threadView = bodyEl.closest<HTMLElement>("div.if, div.bkK");
  const scoped = threadView?.querySelector<HTMLElement>("h2.hP");
  if (scoped?.textContent) return scoped.textContent.trim();

  for (const h2 of document.querySelectorAll<HTMLElement>("h2.hP")) {
    if (h2.offsetParent !== null && h2.textContent) {
      return h2.textContent.trim();
    }
  }
  return "";
}

export function findOpenMessages(): OpenMessage[] {
  const found: OpenMessage[] = [];

  document.querySelectorAll<HTMLElement>("div.a3s").forEach((bodyEl) => {
    if (bodyEl.offsetParent === null) return;

    const container = bodyEl.closest<HTMLElement>("div.adn");
    if (!container) return;

    const sender = container
      .querySelector<HTMLElement>("span.gD[email]")
      ?.getAttribute("email");
    if (!sender) return;

    const body = (bodyEl.innerText ?? "").slice(0, MAX_BODY_CHARS);
    if (!body.trim()) return;

    const subject = findSubjectFor(bodyEl);

    const links = Array.from(bodyEl.querySelectorAll<HTMLAnchorElement>("a[href]"))
      .slice(0, MAX_LINKS)
      .map((a) => unwrapUrl(a.getAttribute("data-saferedirecturl") || a.href))
      .filter((href) => href.startsWith("http"));

    found.push({ bodyEl, email: { sender, subject, body, links } });
  });

  return found;
}

function simulateClick(el: HTMLElement): void {
  const opts = { bubbles: true, cancelable: true, view: window };
  el.dispatchEvent(new MouseEvent("mousedown", opts));
  el.dispatchEvent(new MouseEvent("mouseup", opts));
  el.click();
}

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

// Gmail labels, lower case. Unverified outside English: add your Gmail language here if it fails.
const SPAM_LABELS = [
  "report spam", "report as spam", "spam melden", "signaler comme spam",
  "denunciar spam", "denunciar como spam", "स्पैम की रिपोर्ट करें", "स्पैम की शिकायत करें",
];

function labelOf(el: HTMLElement): string {
  return [
    el.getAttribute("aria-label"),
    el.getAttribute("data-tooltip"),
    el.getAttribute("title"),
    el.textContent,
  ].join(" ").toLowerCase();
}

const isUsable = (el: HTMLElement) =>
  el.offsetParent !== null && el.getAttribute("aria-disabled") !== "true";

function findSpamControl(selector: string): HTMLElement | null {
  for (const el of document.querySelectorAll<HTMLElement>(selector)) {
    const t = labelOf(el);
    if (isUsable(el) && SPAM_LABELS.some((l) => t.includes(l)) && !t.includes("not spam")) return el;
  }
  return null;
}

// Clicks Gmail's own "Report spam": first the toolbar button, then inside a "More" (⋮) menu.
export async function triggerGmailSpamReport(): Promise<boolean> {
  const direct = findSpamControl('[role="button"]');
  if (direct) {
    simulateClick(direct);
    return true;
  }

  const moreButtons = Array.from(document.querySelectorAll<HTMLElement>('[role="button"]'))
    .filter((el) => isUsable(el) && /^\s*more\b/.test(
      (el.getAttribute("aria-label") ?? el.getAttribute("data-tooltip") ?? "").toLowerCase()))
    .slice(0, 4);

  for (const more of moreButtons) {
    simulateClick(more);
    await wait(250);
    const item = findSpamControl('[role="menuitem"]');
    if (item) {
      simulateClick(item);
      return true;
    }
    simulateClick(more); // close the menu we opened and try the next one
    await wait(100);
  }

  console.warn("[Vaultline] Could not find Gmail's Report spam control.");
  return false;
}
