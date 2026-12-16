import { describe, it, expect } from "vitest";
import { scoreEmail } from "../src/engine";
import { loadRules, loadTenant } from "../src/load";
import type { Email, TenantConfig } from "../src/types";

const rules = loadRules(new URL("../../rules/default.yaml", import.meta.url));

// The shipped default tenant is empty on purpose. Tests use a made-up institute on top of it.
const cfg: TenantConfig = {
  ...loadTenant(new URL("../../tenants/default.yaml", import.meta.url)),
  institute: "Example Institute",
  domains: ["eit.ac.in"],
  aliases: ["example institute", "eit"],
};

const mail = (m: Partial<Email>): Email => ({
  sender: "x@example.org", subject: "", body: "", links: [], ...m,
});
const ids = (e: Email) => scoreEmail(e, rules, cfg).hits.map((h) => h.ruleId);
const level = (e: Email) => scoreEmail(e, rules, cfg).level;

describe("scam patterns", () => {
  it("brand + fee + form + shortlisted offer is high risk", () => {
    const e = mail({
      sender: "team@trainco.example",
      subject: "Congratulations! You've Been Shortlisted for the Microsoft Summer Training & Internship Program",
      body: "IBM with Meta offers an ISO Certified program. A training fee is applicable. Scholarship Code: MICROSOFT@50.",
      links: ["https://forms.gle/EXAMPLE"],
    });
    expect(level(e)).toBe("high");
    expect(ids(e)).toEqual(expect.arrayContaining(["fee_demand", "form_only_links", "brand_sender_mismatch", "selection_claim"]));
  });

  it("outside college pitching mandatory internship at your institute is high risk", () => {
    const e = mail({
      sender: "placements@some-college.edu.in",
      subject: "Mandatory Internship & Placement Program for Example Institute students | Apply by 20 March",
      body: "Enroll via the form. Microsoft internship, AICTE approved.",
      links: ["https://forms.gle/EXAMPLE"],
    });
    expect(level(e)).toBe("high");
    expect(ids(e)).toEqual(expect.arrayContaining(["targets_your_institute", "foreign_academic_sender"]));
  });

  it("free-mail 'mandatory' internship with badges and only a form link is at least a warning", () => {
    const e = mail({
      sender: "hr.team@gmail.com",
      subject: "Mandatory Semester-End Internship | AICTE, NSDC & Skill India Certified",
      links: ["https://forms.gle/EXAMPLE"],
    });
    expect(level(e)).toBe("warn");
  });

  it("fake administrative notice with a reference number is at least a warning", () => {
    const e = mail({
      sender: "office@records-desk.example",
      subject: "Office Communication | Example Institute | File Ref. EIT/2026/486152",
      links: ["https://docs.google.com/forms/d/e/EXAMPLE"],
    });
    expect(scoreEmail(e, rules, cfg).score).toBeGreaterThanOrEqual(40);
  });

  it("lookalike letters do not hide keywords", () => {
    const e = mail({
      sender: "a@b.example",
      subject: "ᴍᴀɴᴅᴀᴛᴏʀʏ ɪɴᴛᴇʀɴꜱʜɪᴘ for EIT students",
      links: ["https://forms.gle/EXAMPLE"],
    });
    expect(ids(e)).toEqual(expect.arrayContaining(["mandatory_pressure", "styled_subject"]));
  });
});

describe("things that must stay quiet", () => {
  it("a job-board newsletter naming a big brand stays low", () => {
    const e = mail({
      sender: "news@jobboard.example",
      subject: "Microsoft internship alert: final call!",
      links: ["https://track.jobboard.example/c/1", "https://img.jobboard.example/a.png"],
    });
    expect(level(e)).toBe("low");
  });

  it("a promo with urgency stays low", () => {
    const e = mail({ sender: "deals@learn.example", subject: "Last chance: 30% off premium ends tonight" });
    expect(level(e)).toBe("low");
  });

  it("the institute's own mail with a form link stays low", () => {
    const e = mail({
      sender: "registrar@eit.ac.in",
      subject: "Mandatory registration for the Example Institute hackathon",
      links: ["https://forms.gle/EXAMPLE"],
    });
    expect(level(e)).toBe("low");
  });

  it("a genuine company mail stays low", () => {
    const e = mail({
      sender: "careers@microsoft.com",
      subject: "Your Microsoft internship application",
      links: ["https://careers.microsoft.com/apply"],
    });
    expect(level(e)).toBe("low");
  });

  it("works with the empty default tenant (personal Gmail)", () => {
    const empty = loadTenant(new URL("../../tenants/default.yaml", import.meta.url));
    const e = mail({ sender: "friend@example.org", subject: "Lunch tomorrow?" });
    expect(scoreEmail(e, rules, empty).level).toBe("low");
  });
});

describe("real-world miss", () => {
  const internNetra = mail({
    sender: "Hr InternNetra <hr@internnetra.example>",
    subject: "Internship Opportunity – Apply Now (Stipend up to ₹15,000)",
    body: `Dear Example Institute Students,

Internship Program applications are now open through the AICTE Portal for MNC stipend-based opportunities.
Students interested in a Work From Home Internship with a stipend ranging from ₹8,000 to ₹15,000 are encouraged to apply.
This internship program is certified and approved by AICTE, the Ministry of Corporate Affairs (MCA), and Startup India.
Internship Completion Certificate (Approved by Govt. of India – MCA & Startup India)
Check Your Eligibility & Apply Here
https://forms.gle/EXAMPLE
Referral Code: EIT@INT
Note: We kindly request you to share the above link and referral code in your respective class groups.
Best Regards, HR Department.`,
    links: ["https://forms.gle/EXAMPLE"],
  });

  it("is flagged as high risk", () => {
    expect(level(internNetra)).toBe("high");
    expect(ids(internNetra)).toEqual(expect.arrayContaining(["form_only_links", "spread_request", "credibility_stacking", "referral_code"]));
  });

  it("is still at least a warning when the institute name is unknown", () => {
    const noAlias = { ...cfg, aliases: [] };
    expect(scoreEmail(internNetra, rules, noAlias).level).not.toBe("low");
  });
});
