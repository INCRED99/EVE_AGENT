import { defineTool } from "eve/tools";
import { z } from "zod";
import { evaluateContractNotice, findSeededContract, type SeededContract } from "../lib/contracts.js";
import { addMonths, diffDays, getTodayIst, parseIsoDate } from "../lib/dates.js";

export default defineTool({
  description:
    "MANDATORY for any 'What if we shut down [contract] in N months?' question (default 3 months). Automatically looks up seeded contracts (CloudLedger, StreamNest, PayEase, Codecraft, MailRocket, Sparkle, Vijay Nagar Lease) and computes notice cutoff, money payable, deposits lost, data/IP impact, and missing terms.",
  inputSchema: z.object({
    contractName: z
      .string()
      .optional()
      .describe("Contract or vendor name (matched against seeded contracts if available)."),
    monthsFromToday: z
      .number()
      .int()
      .min(1)
      .max(60)
      .optional()
      .default(3)
      .describe("Months from today until planned shutdown. Defaults to 3."),
    todayOverride: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format.")
      .optional()
      .describe("Optional YYYY-MM-DD reference date for tests or demos. Omit for real today."),
    startDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    termMonths: z.number().int().positive().optional(),
    noticeDays: z.number().int().min(0).optional(),
    autoRenews: z.boolean().optional(),
    monthlyFeeInr: z.number().nonnegative().optional(),
    annualFeeInr: z.number().nonnegative().optional(),
    depositInr: z.number().nonnegative().optional(),
    dataAndIp: z.string().optional(),
    earlyExitNote: z.string().optional(),
  }),
  async execute(input) {
    const today = input.todayOverride ?? getTodayIst();
    parseIsoDate(today);
    const months = input.monthsFromToday ?? 3;
    const shutdownTargetDate = addMonths(today, months);

    const seeded = input.contractName ? findSeededContract(input.contractName) : undefined;
    if (!seeded && !input.contractName && input.startDate === undefined && input.annualFeeInr === undefined && input.monthlyFeeInr === undefined) {
      return {
        needsClarification: true,
        today,
        shutdownTargetDate,
        question: "Which contract are you considering shutting down?",
      };
    }

    const merged: SeededContract = {
      id: seeded?.id ?? "custom-contract",
      name: seeded?.name ?? input.contractName ?? "Uploaded / Pasted Contract",
      vendor: seeded?.vendor ?? input.contractName ?? "Unknown vendor",
      category: seeded?.category ?? "Vendor contract",
      status: seeded?.status ?? "signed",
      vendorEmail: seeded?.vendorEmail ?? "",
      startDate: input.startDate ?? seeded?.startDate ?? null,
      termMonths: input.termMonths ?? seeded?.termMonths ?? null,
      noticeDays: input.noticeDays ?? seeded?.noticeDays ?? null,
      autoRenews: input.autoRenews ?? seeded?.autoRenews ?? null,
      monthlyFeeInr: input.monthlyFeeInr ?? seeded?.monthlyFeeInr ?? null,
      annualFeeInr: input.annualFeeInr ?? seeded?.annualFeeInr ?? null,
      depositInr: input.depositInr ?? seeded?.depositInr ?? null,
      disputedAmountInr: seeded?.disputedAmountInr ?? null,
      liabilityCapInr: seeded?.liabilityCapInr ?? null,
      governingLaw: seeded?.governingLaw ?? null,
      disputeResolution: seeded?.disputeResolution ?? null,
      dataAndIp: input.dataAndIp ?? seeded?.dataAndIp ?? null,
      clauseQuote: seeded?.clauseQuote ?? "",
      clauseRef: seeded?.clauseRef ?? "Not specified",
      isSubscription: seeded?.isSubscription ?? false,
      ghostCandidateNote: seeded?.ghostCandidateNote ?? null,
      lawyerTriggers: seeded?.lawyerTriggers ?? [],
      notes: input.earlyExitNote ?? seeded?.notes ?? "",
    };

    const notice = evaluateContractNotice(merged, today);
    const whatContractDoesNotSay: string[] = [];

    if (merged.startDate === null) whatContractDoesNotSay.push("Contract start date is not stated.");
    if (merged.termMonths === null) whatContractDoesNotSay.push("Term / lock-in length is not stated.");
    if (merged.noticeDays === null) whatContractDoesNotSay.push("Required notice period is not stated.");
    if (merged.monthlyFeeInr === null && merged.annualFeeInr === null) {
      whatContractDoesNotSay.push("Fee / pricing amount is not stated.");
    }
    if (merged.depositInr === null) {
      whatContractDoesNotSay.push("Security deposit amount (if any) is not stated.");
    }
    if (merged.dataAndIp === null) {
      whatContractDoesNotSay.push("What happens to your data, exports, and IP upon termination is not stated.");
    }
    whatContractDoesNotSay.push("Whether unused prepaid fees are refunded or prorated on early shutdown is not stated (unless separately agreed).");

    let lastDateToGiveNotice: string | null = null;
    let noticeSummary: string;

    if (notice.status === "missing_dates" || !notice.currentTerm) {
      noticeSummary = `Cannot calculate exact notice deadline because ${notice.missingFields.join(", ")} is missing.`;
    } else if (notice.status === "missed") {
      lastDateToGiveNotice = notice.nextTerm?.lastNoticeDate ?? null;
      noticeSummary = `Current term's notice deadline (${notice.currentTerm.lastNoticeDate}) was already MISSED (${notice.daysPastDeadline} day(s) ago). Current term runs until ${notice.currentTerm.termEnd} and auto-renews on ${notice.currentTerm.renewalDate}. Next term's last notice date is ${lastDateToGiveNotice ?? "not applicable"}.`;
    } else if (notice.status === "expired") {
      noticeSummary = `Current term ended on ${notice.currentTerm.termEnd} and does not auto-renew.`;
    } else {
      lastDateToGiveNotice = notice.currentTerm.lastNoticeDate;
      const daysUntilShutdown = diffDays(today, shutdownTargetDate);
      const noticeBeforeShutdown =
        diffDays(notice.currentTerm.lastNoticeDate, shutdownTargetDate) >= 0;
      noticeSummary = noticeBeforeShutdown
        ? `Last date to give notice for the current term is ${notice.currentTerm.lastNoticeDate} (${notice.daysUntilDeadline} day(s) from ${today}), which falls BEFORE the 3-month target (${shutdownTargetDate}, ${daysUntilShutdown} days away).`
        : `Last date to give notice for the current term is ${notice.currentTerm.lastNoticeDate} (${notice.daysUntilDeadline} day(s) from ${today}). Note that the 3-month shutdown date (${shutdownTargetDate}) comes BEFORE the term ends on ${notice.currentTerm.termEnd}.`;
    }

    let moneyStillPayable: string;
    if (merged.id === "payease-payment-gateway") {
      moneyStillPayable =
        "Ambiguous due to conflicting clauses: under Clause 12 (30 days' notice), only 30 days of fees apply; under Clause 19, the Minimum Commitment Fee is payable for the full Term regardless of termination (exact ₹ amount is missing from excerpt).";
    } else if (merged.id === "codecraft-studio") {
      moneyStillPayable =
        "₹1,50,000 is currently withheld/disputed over bugs; Codecraft's IP clause withholds IP vesting until full and final payment.";
    } else if (merged.monthlyFeeInr !== null) {
      const threeMonthEstimate = merged.monthlyFeeInr * months;
      moneyStillPayable = `At ₹${merged.monthlyFeeInr.toLocaleString("en-IN")}/month, ${months} months of service until ${shutdownTargetDate} is ₹${threeMonthEstimate.toLocaleString("en-IN")} (plus any notice-period or lock-in obligations if applicable).`;
    } else if (merged.annualFeeInr !== null) {
      moneyStillPayable =
        notice.status === "missed" && (merged.autoRenews ?? true)
          ? `Annual fee is ₹${merged.annualFeeInr.toLocaleString("en-IN")}/year. Because the current notice deadline was missed, another full-year renewal of ₹${merged.annualFeeInr.toLocaleString("en-IN")} is at risk unless the vendor agrees to waive auto-renewal.`
          : `Annual fee is ₹${merged.annualFeeInr.toLocaleString("en-IN")}/year (exact refund/proration on mid-term exit is not specified).`;
    } else {
      moneyStillPayable = "I am not sure — the contract excerpt does not state the fee amount.";
    }

    let moneyOrDepositLost: string;
    if (merged.id === "office-lease-vijay-nagar") {
      moneyOrDepositLost =
        "Early exit during the 24-month lock-in forfeits the security deposit (exact deposit amount in ₹ is not stated in the excerpt), plus separate maintenance charges rising 10% yearly.";
    } else if (merged.depositInr !== null) {
      moneyOrDepositLost = `Up to ₹${merged.depositInr.toLocaleString("en-IN")} security deposit (depending on lock-in/early-exit terms).`;
    } else if (merged.annualFeeInr !== null) {
      moneyOrDepositLost = `Any unused portion of the ₹${merged.annualFeeInr.toLocaleString("en-IN")} annual fee (and if auto-renewal notice is missed, an additional ₹${merged.annualFeeInr.toLocaleString("en-IN")} year).`;
    } else {
      moneyOrDepositLost =
        "I am not sure — no deposit or prepaid fee amount is specified in the available text.";
    }

    const dataAndIpImpact =
      merged.dataAndIp ??
      "Not specified in the contract excerpt — confirm data export format, retention window, and IP ownership before giving notice.";

    const nextAction =
      merged.lawyerTriggers.length > 0
        ? `Get a lawyer in this case before giving notice or withholding payment (${merged.lawyerTriggers.join(" ")}).`
        : lastDateToGiveNotice
          ? `Send written non-renewal / termination notice before ${lastDateToGiveNotice} (draft via send_vendor_message and confirm data export before cutover).`
          : "Ask the vendor for the missing signed schedule (start date, fee, term, notice period, and data export terms) before acting.";

    return {
      needsClarification: false,
      contract: {
        id: merged.id,
        name: merged.name,
        status: merged.status,
        clauseRef: merged.clauseRef,
        clauseQuote: merged.clauseQuote || null,
      },
      today,
      monthsFromToday: months,
      shutdownTargetDate,
      lastDateToGiveNotice,
      noticeStatus: notice.status,
      noticeSummary,
      currentTerm: notice.currentTerm,
      nextTerm: notice.nextTerm,
      moneyStillPayable,
      moneyOrDepositLost,
      dataAndIpImpact,
      whatContractDoesNotSay,
      nextAction,
    };
  },
});
