const cardEl = document.getElementById("card") as HTMLDivElement;
const verdictEl = document.getElementById("verdict") as HTMLDivElement;
const senderEl = document.getElementById("sender") as HTMLDivElement;
const reasonsEl = document.getElementById("reasons") as HTMLUListElement;
const reportBtn = document.getElementById("reportBtn") as HTMLButtonElement;
const domainInput = document.getElementById("domainInput") as HTMLInputElement;
const saveBtn = document.getElementById("saveBtn") as HTMLButtonElement;

const LABELS: Record<string, string> = {
  low: "Safe",
  warn: "Be careful",
  high: "High risk",
};

function renderScan(scan: any): void {
  reasonsEl.innerHTML = "";
  reportBtn.hidden = true;

  if (!scan) {
    cardEl.className = "card";
    verdictEl.textContent = "Open an email in Gmail";
    senderEl.textContent = "Vaultline inspects messages locally as you read them.";
    return;
  }

  const level = scan.level as "low" | "warn" | "high";
  cardEl.className = `card ${level}`;
  verdictEl.textContent = `${LABELS[level]} · ${scan.score}/100`;
  senderEl.textContent = scan.senderDomain ? `From: ${scan.senderDomain}` : "";

  for (const reason of scan.reasons ?? []) {
    const li = document.createElement("li");
    li.textContent = reason;
    reasonsEl.appendChild(li);
  }

  if (level === "warn" || level === "high") {
    reportBtn.hidden = false;
  }
}

async function init(): Promise<void> {
  const data = await chrome.storage.local.get({
    lastScan: null,
    customDomain: "",
    detectedDomain: "",
  });

  renderScan(data.lastScan);
  domainInput.value = data.customDomain || data.detectedDomain || "";

  saveBtn.addEventListener("click", async () => {
    const val = domainInput.value.trim().toLowerCase().replace(/^.*@/, "");
    await chrome.storage.local.set({ customDomain: val });
    saveBtn.textContent = "Saved";
    setTimeout(() => {
      saveBtn.textContent = "Save";
    }, 1200);
  });

  reportBtn.addEventListener("click", async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id) {
      await chrome.tabs.sendMessage(tab.id, { type: "REPORT_SPAM" });
      reportBtn.textContent = "Reported to Gmail";
      reportBtn.disabled = true;
    }
  });
}

init();