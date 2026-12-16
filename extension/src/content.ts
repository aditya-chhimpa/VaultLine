import { scoreEmail } from "../../core/src/engine";
import type { Email } from "../../core/src/types";
import { buildTenantConfig, rules } from "./config";
import { detectUserAccount, findOpenMessages, triggerGmailSpamReport } from "./gmail";
import { clearBanner, showBanner } from "./banner";

const scanned = new WeakMap<HTMLElement, string>();

function fingerprint(email: Email, domainKey: string): string {
  return `${domainKey}|${email.sender}|${email.subject}|${email.body.length}|${email.links.join(",")}`;
}

function scan(): void {
  const detected = detectUserAccount();
  const tenant = buildTenantConfig(detected.domain, detected.institute);

  for (const { bodyEl, email } of findOpenMessages()) {
    const sig = fingerprint(email, tenant.domains[0] ?? "");
    if (scanned.get(bodyEl) === sig) continue;
    scanned.set(bodyEl, sig);

    clearBanner(bodyEl);

    const result = scoreEmail(email, rules, tenant);
    if (result.level === "low") continue;

    // The button only clicks Gmail's own "Report spam" button. Nothing is sent by Vaultline.
    showBanner(bodyEl, result, () => triggerGmailSpamReport());
  }
}

let timer: number | undefined;
function scheduleScan(): void {
  window.clearTimeout(timer);
  timer = window.setTimeout(scan, 300);
}

scan();
new MutationObserver(scheduleScan).observe(document.body, { childList: true, subtree: true });
window.addEventListener("hashchange", scheduleScan);
window.addEventListener("popstate", scheduleScan);
