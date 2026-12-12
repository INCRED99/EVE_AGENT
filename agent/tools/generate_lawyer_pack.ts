import { defineTool } from "eve/tools";
import { z } from "zod";
import { evaluateContractNotice, findSeededContract, type SeededContract } from "../lib/contracts.js";
import { getTodayIst, parseIsoDate } from "../lib/dates.js";

function defaultThreeQuestions(contract: SeededContract): [string, string, string] {
  switch (contract.id) {
    case "codecraft-studio":
      return [
        "Can we put the disputed ₹1.5 lakh into escrow or tie final payment to an agreed bug-fix acceptance checklist so IP in already-paid milestones vests in us immediately?",
        "Does our agreement or Indian copyright law give us an implied license to keep running the already-delivered code in production while the bug dispute is unresolved?",
        "What written cure notice and termination notice do we need to send now to limit further claims and preserve our IP rights?",
      ];
    case "office-lease-vijay-nagar":
      return [
        "Is the handwritten Hindi addendum ('Maintenance charges alag se, har saal 10% badhega') legally binding if initialed only on the copy or not registered with the lease?",
        "Under the 24-month lock-in, is full security deposit forfeiture enforceable if the landlord fails to maintain basic premises or if we negotiate a replacement tenant?",
        "Can we execute a short bilateral addendum capping annual maintenance escalation and clarifying the exact exit notice period after lock-in?",
      ];
    case "payease-payment-gateway":
      return [
        "Because Clause 12 grants 30-day termination for convenience while Clause 19 makes the Minimum Commitment Fee payable for the full Term, which clause controls if we exit early?",
        "What redline to Clause 19 cleanly limits post-termination fees to usage before the termination effective date?",
        "If PayEase insists on keeping the full-term minimum fee, can we add a material breach / SLA downtime exit exception without penalty?",
      ];
    case "mailrocket":
      return [
        "Since Singapore law and Singapore arbitration would cost far more than the ₹60,000 annual fee to contest, should we insist on Indian law and Indore/Bengaluru courts before signing?",
        "If MailRocket refuses to change governing law, what practical disputes (like refunds or DPDP data deletion) are realistic at ₹60,000, and is there a small-claims or informal escalation carve-out?",
        "Does our data protection addendum comply with India's DPDP Act when email lists are processed outside India?",
      ];
    case "sparkle-facility-services":
      return [
        "Given Sparkle staff hold physical office keys, what carve-outs should we add so theft, property damage, and gross negligence are NOT capped at 1 month's fee (₹8,000)?",
        "Can we require Sparkle to carry third-party commercial liability / fidelity insurance and provide background-verified staff records?",
        "What indemnity wording protects us if a Sparkle employee loses keys or causes damage to landlord property under our Vijay Nagar lease?",
      ];
    default:
      return [
        `What is our exact maximum financial liability and lock-in exposure under "${contract.name}"?`,
        "Which single clause redline gives us the fastest risk reduction without stalling the deal?",
        "What written notice or documentation should we preserve before signing or terminating?",
      ];
  }
}

export default defineTool({
  description:
    "Generate a concise one-page Lawyer Pack with clause, page, timeline, money at stake, reason for lawyer review (or why a lawyer is not needed), and 3 concrete questions for the lawyer.",
  inputSchema: z.object({
    contractName: z
      .string()
      .min(1)
      .describe("Contract or vendor name (matched against seeded contracts or labeled for custom input)."),
    todayOverride: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format.")
      .optional()
      .describe("Optional YYYY-MM-DD reference date for tests or demos. Omit for real today."),
    clauseQuote: z.string().optional(),
    clauseRef: z.string().optional(),
    moneyAtStake: z.string().optional(),
    reason: z.string().optional(),
    questions: z.array(z.string()).length(3).optional(),
  }),
  async execute(input) {
    const today = input.todayOverride ?? getTodayIst();
    parseIsoDate(today);

    const seeded = findSeededContract(input.contractName);
    const contract: SeededContract = seeded ?? {
      id: "custom-contract",
      name: input.contractName,
      vendor: input.contractName,
      category: "Vendor contract",
      status: "to_sign",
      vendorEmail: "",
      startDate: null,
      termMonths: null,
      noticeDays: null,
      autoRenews: null,
      monthlyFeeInr: null,
      annualFeeInr: null,
      depositInr: null,
      disputedAmountInr: null,
      liabilityCapInr: null,
      governingLaw: null,
      disputeResolution: null,
      dataAndIp: null,
      clauseQuote: input.clauseQuote ?? "Not provided",
      clauseRef: input.clauseRef ?? "Page/clause not specified",
      isSubscription: false,
      ghostCandidateNote: null,
      lawyerTriggers: input.reason ? [input.reason] : [],
      notes: "",
    };

    const notice = evaluateContractNotice(contract, today);
    const clauseQuote = input.clauseQuote ?? contract.clauseQuote;
    const clauseAndPage = input.clauseRef ?? contract.clauseRef;
    const needsLawyer = contract.lawyerTriggers.length > 0 || Boolean(input.reason);
    const verdict = needsLawyer
      ? "Get a lawyer in this case"
      : "A lawyer is probably not needed for this";

    const timeline =
      notice.status === "missing_dates" || !notice.currentTerm
        ? `As of ${today}: key dates missing (${notice.missingFields.join(", ")}).`
        : notice.status === "missed"
          ? `As of ${today}: current term (${notice.currentTerm.termStart} to ${notice.currentTerm.termEnd}) notice deadline ${notice.currentTerm.lastNoticeDate} was MISSED (${notice.daysPastDeadline}d ago). Next notice deadline: ${notice.nextTerm?.lastNoticeDate ?? "N/A"}.`
          : `As of ${today}: term ${notice.currentTerm.termStart} to ${notice.currentTerm.termEnd}; last notice date ${notice.currentTerm.lastNoticeDate} (${notice.daysUntilDeadline}d left).`;

    const moneyAtStake =
      input.moneyAtStake ??
      (contract.disputedAmountInr !== null
        ? `₹${contract.disputedAmountInr.toLocaleString("en-IN")} currently withheld/disputed (plus full ownership of Deliverables IP).`
        : contract.annualFeeInr !== null && contract.liabilityCapInr !== null
          ? `Annual spend ₹${contract.annualFeeInr.toLocaleString("en-IN")}/yr; vendor liability capped at ₹${contract.liabilityCapInr.toLocaleString("en-IN")} while holding office keys.`
          : contract.annualFeeInr !== null
            ? `₹${contract.annualFeeInr.toLocaleString("en-IN")}/year (plus foreign dispute costs if litigated abroad).`
            : contract.monthlyFeeInr !== null
              ? `₹${contract.monthlyFeeInr.toLocaleString("en-IN")}/month.`
              : "Exact ₹ exposure not fully stated in excerpt (e.g., security deposit / minimum commitment fee missing).");

    const reasonText = needsLawyer
      ? (input.reason ?? contract.lawyerTriggers.join(" "))
      : "Low-stakes commercial terms with no live dispute, foreign arbitration, or hidden deposit/IP trap detected in the excerpt.";

    const questions = input.questions ?? defaultThreeQuestions(contract);

    const onePageMarkdown = [
      `# Lawyer Pack — ${contract.name}`,
      `**Decision:** ${verdict}`,
      `**Status:** ${contract.status} | **Reference Date:** ${today}`,
      `**Why:** ${reasonText}`,
      ``,
      `## Clause & Page`,
      `- **Citation:** ${clauseAndPage}`,
      `- **Quote:** "${clauseQuote}"`,
      ``,
      `## Timeline`,
      `- ${timeline}`,
      ``,
      `## Money at Stake`,
      `- ${moneyAtStake}`,
      ``,
      `## 3 Questions for the Lawyer`,
      `1. ${questions[0]}`,
      `2. ${questions[1]}`,
      `3. ${questions[2]}`,
      ``,
      `_Note: This brief prepares Aditi for a lawyer call and is not legal advice._`,
    ].join("\n");

    return {
      contractName: contract.name,
      status: contract.status,
      verdict,
      reason: reasonText,
      clauseAndPage,
      clauseQuote,
      timeline,
      moneyAtStake,
      questionsForLawyer: questions,
      missingDetails: notice.missingFields,
      onePageMarkdown,
    };
  },
});
