export interface Email {
  sender: string;
  subject: string;
  body: string;
  links: string[];
  auth?: { spf?: string; dkim?: string; dmarc?: string }; // only when headers are available
}

export type Field = "subject" | "body" | "any";

export type Condition =
  | { type: "external_sender" }
  | { type: "keywords_any"; keywords: string[]; field?: Field }
  | { type: "regex_any"; patterns: string[]; field?: Field }
  | { type: "distinct_terms_gte"; terms: string[]; min: number; field?: Field }
  | { type: "institute_mentioned"; field?: Field }
  | { type: "student_id_present"; field?: Field }
  | { type: "brand_sender_mismatch" }
  | { type: "multiple_brands"; min: number }
  | { type: "links_only_to"; patterns: string[]; ignoreHosts: string[] }
  | { type: "sender_domain_in"; domains: string[] }
  | { type: "sender_domain_suffix_any"; suffixes: string[] }
  | { type: "styled_unicode"; minRatio: number }
  | { type: "auth_weak" };

export interface Rule {
  id: string;
  weight: number;            // 0 = gate (never shown, never scored)
  reason: string;            // may contain {brand}, {institute}, {terms}
  requires?: string[];       // all of these gates must have fired
  requiresAny?: string[];    // at least one of these must have fired
  condition: Condition;
}

export interface Brand {
  name: string;
  domains: string[];
}

export interface TenantConfig {
  institute: string;
  domains: string[];           // the institute's own mail domains
  aliases: string[];           // names and abbreviations students see
  studentIdPattern?: string;   // regex source
  brands: Brand[];
  trustedDomains: string[];    // official platforms that skip scoring entirely
  thresholds: { warn: number; high: number };
}

export interface Hit {
  ruleId: string;
  weight: number;
  reason: string;
}

export interface ScoreResult {
  score: number;
  level: "low" | "warn" | "high";
  hits: Hit[];
}