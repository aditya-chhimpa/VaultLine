import type { Brand, Condition, Email, Field, Hit, Rule, ScoreResult, TenantConfig } from "./types";

// ---------- Text helpers ----------

// Lookalike "small capital" letters that NFKC does not convert.
const SMALL_CAPS: Record<string, string> = {
  "ᴀ": "a", "ʙ": "b", "ᴄ": "c", "ᴅ": "d", "ᴇ": "e", "ꜰ": "f", "ɢ": "g", "ʜ": "h", "ɪ": "i",
  "ᴊ": "j", "ᴋ": "k", "ʟ": "l", "ᴍ": "m", "ɴ": "n", "ᴏ": "o", "ᴘ": "p", "ʀ": "r", "ꜱ": "s",
  "ᴛ": "t", "ᴜ": "u", "ᴠ": "v", "ᴡ": "w", "ʏ": "y", "ᴢ": "z",
};

// Makes styled or invisible-character tricks match plain keywords.
function normalize(s: string): string {
  const plain = s
    .normalize("NFKC")                              // math-bold, fullwidth, etc. -> plain
    .replace(/[\u200B-\u200D\u2060\uFEFF]/g, "");   // zero-width characters
  return Array.from(plain).map((ch) => SMALL_CAPS[ch] ?? ch).join("").toLowerCase();
}

function styledRatio(s: string): number {
  let styled = 0;
  let letters = 0;
  for (const ch of s) {
    const cp = ch.codePointAt(0)!;
    const isStyled =
      (cp >= 0x1d400 && cp <= 0x1d7ff) || // mathematical alphanumerics
      (cp >= 0xff21 && cp <= 0xff5a) ||   // fullwidth Latin
      (cp >= 0x24b6 && cp <= 0x24e9) ||   // circled letters
      ch in SMALL_CAPS;
    if (isStyled) { styled++; letters++; }
    else if (/\p{L}/u.test(ch)) letters++;
  }
  return letters === 0 ? 0 : styled / letters;
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const wordRe = (s: string) => new RegExp(`\\b${escapeRegex(normalize(s))}\\b`, "u");

function safeTest(pattern: string, text: string): boolean {
  try { return new RegExp(pattern, "iu").test(text); } catch { return false; }
}

// ---------- Domain helpers ----------

export function domainOf(sender: string): string {
  const m = sender.match(/<([^>]+)>/);
  const address = (m ? m[1] : sender).trim();
  const at = address.lastIndexOf("@");
  return at === -1 ? "" : address.slice(at + 1).toLowerCase();
}

export function domainMatches(domain: string, base: string): boolean {
  return domain === base || domain.endsWith("." + base);
}

function hostOf(link: string): string {
  try { return new URL(link).hostname.toLowerCase(); } catch { return ""; }
}

function brandsMentioned(text: string, brands: Brand[]): Brand[] {
  return brands.filter((b) => wordRe(b.name).test(text));
}

// ---------- Evaluating one condition ----------

interface Ctx {
  email: Email;
  cfg: TenantConfig;
  senderDomain: string;
  external: boolean;
  subject: string;   // normalized
  body: string;      // normalized
  mentioned: Brand[];
}

function textOf(ctx: Ctx, field: Field = "any"): string {
  if (field === "subject") return ctx.subject;
  if (field === "body") return ctx.body;
  return `${ctx.subject}\n${ctx.body}`;
}

type Vars = Record<string, string>;

// null = did not match. An object = matched (values fill {placeholders} in the reason).
function evaluate(c: Condition, ctx: Ctx): Vars | null {
  switch (c.type) {
    case "external_sender":
      return ctx.external ? {} : null;

    case "keywords_any": {
      const t = textOf(ctx, c.field);
      return c.keywords.some((k) => t.includes(normalize(k))) ? {} : null;
    }

    case "regex_any": {
      const t = textOf(ctx, c.field);
      return c.patterns.some((p) => safeTest(p, t)) ? {} : null;
    }

    case "distinct_terms_gte": {
      const t = textOf(ctx, c.field);
      const found = c.terms.filter((term) => wordRe(term).test(t));
      return found.length >= c.min ? { terms: found.join(", ") } : null;
    }

    case "institute_mentioned": {
      const t = textOf(ctx, c.field);
      const alias = ctx.cfg.aliases.find((a) => wordRe(a).test(t));
      return alias ? { institute: alias } : null;
    }

    case "student_id_present": {
      const p = ctx.cfg.studentIdPattern;
      return p && safeTest(p, textOf(ctx, c.field)) ? {} : null;
    }

    case "brand_sender_mismatch": {
      const fake = ctx.mentioned.find(
        (b) => !b.domains.some((d) => domainMatches(ctx.senderDomain, d))
      );
      return fake ? { brand: fake.name } : null;
    }

    case "multiple_brands":
      return ctx.mentioned.length >= c.min ? {} : null;

    case "links_only_to": {
      // Every meaningful link must be a form/chat link, and there must be at least one.
      let formLinks = 0;
      for (const link of ctx.email.links) {
        const host = hostOf(link);
        if (!host) continue;
        if (c.patterns.some((p) => link.toLowerCase().includes(p.toLowerCase()))) {
          formLinks++;
        } else if (c.ignoreHosts.some((h) => domainMatches(host, h))) {
          continue; // boilerplate host, ignore
        } else {
          return null; // a link to somewhere else: not "only forms"
        }
      }
      return formLinks > 0 ? {} : null;
    }

    case "sender_domain_in":
      return c.domains.some((d) => domainMatches(ctx.senderDomain, d.toLowerCase())) ? {} : null;

    case "sender_domain_suffix_any":
      return ctx.external && c.suffixes.some((s) => ctx.senderDomain.endsWith(s.toLowerCase()))
        ? {}
        : null;

    case "styled_unicode":
      return styledRatio(ctx.email.subject) >= c.minRatio ? {} : null;

    case "auth_weak": {
      const a = ctx.email.auth;
      if (!a) return null; // no headers available (the extension): rule stays silent
      const ok = (v?: string) => (v ?? "").toLowerCase() === "pass";
      return ok(a.spf) && ok(a.dkim) && ok(a.dmarc) ? null : {};
    }
  }
}

// ---------- The main function ----------

export function scoreEmail(email: Email, rules: Rule[], cfg: TenantConfig): ScoreResult {
  const senderDomain = domainOf(email.sender);

  if (cfg.trustedDomains.some((d) => domainMatches(senderDomain, d))) {
    return { score: 0, level: "low", hits: [] };
  }

  const subject = normalize(email.subject);
  const body = normalize(email.body);
  const ctx: Ctx = {
    email,
    cfg,
    senderDomain,
    external: !cfg.domains.some((d) => domainMatches(senderDomain, d)),
    subject,
    body,
    mentioned: brandsMentioned(`${subject}\n${body}`, cfg.brands),
  };

  const fired = new Set<string>();
  const hits: Hit[] = [];

  const run = (rule: Rule) => {
    const vars = evaluate(rule.condition, ctx);
    if (!vars) return;
    fired.add(rule.id);
    if (rule.weight > 0) {
      const reason = rule.reason.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? "");
      hits.push({ ruleId: rule.id, weight: rule.weight, reason });
    }
  };

  // Phase 1: rules with no dependencies (the gates). Phase 2: rules that need them.
  rules.filter((r) => !r.requires && !r.requiresAny).forEach(run);
  rules
    .filter((r) => r.requires || r.requiresAny)
    .filter((r) => (r.requires ?? []).every((id) => fired.has(id)))
    .filter((r) => !r.requiresAny || r.requiresAny.some((id) => fired.has(id)))
    .forEach(run);

  hits.sort((a, b) => b.weight - a.weight); // most important reason first in the banner

  const score = Math.min(100, hits.reduce((sum, h) => sum + h.weight, 0));
  const level =
    score >= cfg.thresholds.high ? "high" : score >= cfg.thresholds.warn ? "warn" : "low";

  return { score, level, hits };
}