import { parse } from "yaml";
import type { Rule, TenantConfig } from "../../core/src/types";
import rulesText from "../../rules/default.yaml";
import defaultTenantText from "../../tenants/default.yaml";

export const rules: Rule[] = parse(rulesText).rules;
const baseTenant: TenantConfig = parse(defaultTenantText);

// Labels that say nothing about who owns the domain.
const GENERIC = new Set(["mail", "email", "webmail", "www", "smtp", "student", "students", "alumni"]);
// Common public-suffix pieces (a rough stand-in for the Public Suffix List).
const SUFFIX = new Set(["ac", "edu", "co", "com", "org", "net", "gov", "in", "uk", "au", "us"]);

function cleanDomain(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^.*@/, "")
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "");
}

// "student.nith.ac.in" -> "nith.ac.in", so staff and student addresses both count as internal.
function ownerDomain(domain: string): string {
  const parts = domain.split(".");
  while (parts.length > 2 && GENERIC.has(parts[0])) parts.shift();
  return parts.join(".");
}

// "nith.ac.in" -> "nith", "cs.stanford.edu" -> "stanford"
function brandLabel(domain: string): string {
  const parts = domain.split(".").filter((p) => !SUFFIX.has(p) && !GENERIC.has(p));
  return parts[parts.length - 1] ?? "";
}

export function buildTenantConfig(detectedDomain?: string, detectedInstitute?: string): TenantConfig {
  const raw = cleanDomain(detectedDomain || "");
  if (!raw) return baseTenant; // personal Gmail: every sender counts as external

  const domain = ownerDomain(raw);
  const label = brandLabel(domain);
  const aliases = new Set<string>(baseTenant.aliases);
  if (label.length >= 3) aliases.add(label);
  if (detectedInstitute?.trim()) aliases.add(detectedInstitute.trim());

  return {
    ...baseTenant,
    institute: detectedInstitute?.trim() || domain,
    domains: [domain],
    aliases: [...aliases],
  };
}
