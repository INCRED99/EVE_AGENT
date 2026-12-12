import contractsJson from "../data/contracts.json" with { type: "json" };
import { computeTermWindow, diffDays, getTodayIst, type TermWindow } from "./dates.js";

export type SeededContract = {
  id: string;
  name: string;
  vendor: string;
  category: string;
  status: "signed" | "to_sign" | "signed_disputed";
  vendorEmail: string;
  startDate: string | null;
  termMonths: number | null;
  noticeDays: number | null;
  autoRenews: boolean | null;
  monthlyFeeInr: number | null;
  annualFeeInr: number | null;
  depositInr: number | null;
  disputedAmountInr: number | null;
  liabilityCapInr: number | null;
  governingLaw: string | null;
  disputeResolution: string | null;
  dataAndIp: string | null;
  clauseQuote: string;
  clauseRef: string;
  isSubscription: boolean;
  ghostCandidateNote: string | null;
  lawyerTriggers: string[];
  notes: string;
};

const SEEDED_CONTRACTS: readonly SeededContract[] = contractsJson as SeededContract[];

export function getSeededContracts(): readonly SeededContract[] {
  return SEEDED_CONTRACTS;
}

export function findSeededContract(query: string): SeededContract | undefined {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return undefined;
  return SEEDED_CONTRACTS.find(
    (c) =>
      c.id.toLowerCase() === normalized ||
      c.name.toLowerCase() === normalized ||
      c.vendor.toLowerCase() === normalized ||
      c.name.toLowerCase().includes(normalized) ||
      c.vendor.toLowerCase().includes(normalized) ||
      normalized.includes(c.vendor.toLowerCase()),
  );
}

export type NoticeEvaluation = {
  contract: SeededContract;
  today: string;
  status: "closing_soon" | "open" | "missed" | "not_started" | "expired" | "missing_dates";
  daysUntilDeadline: number | null;
  daysPastDeadline: number | null;
  currentTerm: TermWindow | null;
  nextTerm: TermWindow | null;
  daysUntilNextDeadline: number | null;
  missingFields: string[];
};

export function evaluateContractNotice(
  contract: SeededContract,
  today: string,
  closingSoonDays: number = 45,
): NoticeEvaluation {
  const missingFields: string[] = [];
  if (contract.startDate === null) missingFields.push("startDate");
  if (contract.termMonths === null) missingFields.push("termMonths");
  if (contract.noticeDays === null) missingFields.push("noticeDays");

  if (
    contract.startDate === null ||
    contract.termMonths === null ||
    contract.noticeDays === null
  ) {
    return {
      contract,
      today,
      status: "missing_dates",
      daysUntilDeadline: null,
      daysPastDeadline: null,
      currentTerm: null,
      nextTerm: null,
      daysUntilNextDeadline: null,
      missingFields,
    };
  }

  const autoRenews = contract.autoRenews ?? true;
  let termIndex = 0;
  let currentTerm = computeTermWindow(
    contract.startDate,
    termIndex,
    contract.termMonths,
    contract.noticeDays,
  );

  if (diffDays(contract.startDate, today) >= 0) {
    while (diffDays(currentTerm.termEnd, today) > 0) {
      if (!autoRenews) {
        return {
          contract,
          today,
          status: "expired",
          daysUntilDeadline: null,
          daysPastDeadline: null,
          currentTerm,
          nextTerm: null,
          daysUntilNextDeadline: null,
          missingFields,
        };
      }
      termIndex += 1;
      currentTerm = computeTermWindow(
        contract.startDate,
        termIndex,
        contract.termMonths,
        contract.noticeDays,
      );
    }
  }

  const daysUntilDeadline = diffDays(today, currentTerm.lastNoticeDate);
  let nextTerm: TermWindow | null = null;
  let daysUntilNextDeadline: number | null = null;

  if (autoRenews) {
    let nextIndex = termIndex + 1;
    let candidate = computeTermWindow(
      contract.startDate,
      nextIndex,
      contract.termMonths,
      contract.noticeDays,
    );
    while (diffDays(today, candidate.lastNoticeDate) < 0) {
      nextIndex += 1;
      candidate = computeTermWindow(
        contract.startDate,
        nextIndex,
        contract.termMonths,
        contract.noticeDays,
      );
    }
    nextTerm = candidate;
    daysUntilNextDeadline = diffDays(today, candidate.lastNoticeDate);
  }

  if (diffDays(today, contract.startDate) > 0) {
    return {
      contract,
      today,
      status: "not_started",
      daysUntilDeadline,
      daysPastDeadline: null,
      currentTerm,
      nextTerm,
      daysUntilNextDeadline,
      missingFields,
    };
  }

  if (daysUntilDeadline >= 0) {
    return {
      contract,
      today,
      status: daysUntilDeadline <= closingSoonDays ? "closing_soon" : "open",
      daysUntilDeadline,
      daysPastDeadline: null,
      currentTerm,
      nextTerm,
      daysUntilNextDeadline,
      missingFields,
    };
  }

  return {
    contract,
    today,
    status: "missed",
    daysUntilDeadline: null,
    daysPastDeadline: Math.abs(daysUntilDeadline),
    currentTerm,
    nextTerm,
    daysUntilNextDeadline,
    missingFields,
  };
}

export function getClosingSoonReport(params?: {
  windowDays?: number;
  todayOverride?: string;
  includeUnsigned?: boolean;
}) {
  const windowDays = params?.windowDays ?? 45;
  const today = params?.todayOverride ?? getTodayIst();
  const includeUnsigned = params?.includeUnsigned ?? false;

  const targetContracts = SEEDED_CONTRACTS.filter((c) =>
    includeUnsigned ? true : c.status !== "to_sign",
  );

  const evaluations = targetContracts.map((c) => evaluateContractNotice(c, today, windowDays));

  return {
    today,
    windowDays,
    closingSoon: evaluations.filter((e) => e.status === "closing_soon"),
    missed: evaluations.filter((e) => e.status === "missed"),
    openLater: evaluations.filter((e) => e.status === "open"),
    missingDates: evaluations.filter((e) => e.status === "missing_dates"),
    all: evaluations,
  };
}
