import { readFileSync } from "node:fs";
import { parse } from "csv-parse/sync";
import { scoreEmail } from "../src/engine";
import { loadRules, loadTenant } from "../src/load";
import type { Email } from "../src/types";

const rules = loadRules(new URL("../../rules/default.yaml", import.meta.url));
const cfg = loadTenant(new URL("../../tenants/default.yaml", import.meta.url));
const useAuth = !process.argv.includes("--no-auth"); // --no-auth simulates the extension

const rows: Record<string, string>[] = parse(readFileSync(process.argv[2], "utf8"), {
  columns: true, skip_empty_lines: true, relax_quotes: true, bom: true,
});

const levels = { low: 0, warn: 0, high: 0 };
const ruleCounts = new Map<string, number>();
const flagged: string[] = [];
const possibleMisses: string[] = [];

for (const r of rows) {
  const links = (r.link_domains ?? "").split(" ").filter(Boolean).map((h) =>
    h === "docs.google.com" && r.has_form_link === "True"
      ? "https://docs.google.com/forms/x"
      : `https://${h}/`
  );
  const email: Email = {
    sender: `x@${r.sender_domain}`,
    subject: r.subject ?? "",
    body: "",
    links,
    auth: useAuth ? { spf: r.spf, dkim: r.dkim, dmarc: r.dmarc } : undefined,
  };
  const res = scoreEmail(email, rules, cfg);
  levels[res.level]++;
  res.hits.forEach((h) => ruleCounts.set(h.ruleId, (ruleCounts.get(h.ruleId) ?? 0) + 1));

  const line = `${res.level.padEnd(4)} ${String(res.score).padStart(3)}  ${(r.subject ?? "").replace(/\s+/g, " ").slice(0, 70)}  [${res.hits.map((h) => h.ruleId).join(",")}]`;
  if (res.level !== "low") flagged.push(line);
  else if (r.has_form_link === "True" && r.internal !== "True") possibleMisses.push(line);
}

console.log(`Rows: ${rows.length}  high: ${levels.high}  warn: ${levels.warn}  low: ${levels.low}`);
console.log("\nRule hit counts:");
[...ruleCounts].sort((a, b) => b[1] - a[1]).forEach(([id, n]) => console.log(`  ${String(n).padStart(4)}  ${id}`));
console.log(`\nFLAGGED (${flagged.length}). Review for false positives:`);
flagged.forEach((l) => console.log("  " + l));
console.log(`\nLOW but external with a form link (${possibleMisses.length}). Review for misses:`);
possibleMisses.slice(0, 60).forEach((l) => console.log("  " + l));