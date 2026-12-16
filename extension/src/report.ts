import type { Email, ScoreResult } from "../../core/src/types";
import { domainOf } from "../../core/src/engine";

export interface ReportPayload {
  senderDomain: string;
  linkDomains: string[];
  ruleIds: string[];
  score: number;
  timestamp: string;
}

export function buildReport(email: Email, result: ScoreResult): ReportPayload {
  const linkDomains = new Set<string>();
  for (const link of email.links) {
    try {
      linkDomains.add(new URL(link).hostname.toLowerCase());
    } catch {
      // ignore malformed links
    }
  }
  return {
    senderDomain: domainOf(email.sender),
    linkDomains: [...linkDomains],
    ruleIds: result.hits.map((h) => h.ruleId),
    score: result.score,
    timestamp: new Date().toISOString(),
  };
}