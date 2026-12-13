import { getSeededContracts } from "./contracts";

export type AgreementStatus = "signed" | "ignored" | "to_sign" | "signed_disputed";
export type SignVerdict = "can_sign" | "push_back" | "do_not_sign" | "already_signed" | "ignored";
export type WorryLevel = "high" | "moderate" | "low";

export type StoredAgreement = {
  id: string;
  name: string;
  vendor: string;
  category: string;
  status: AgreementStatus;
  signVerdict: SignVerdict;
  worryLevel: WorryLevel;
  annualFeeInr: number | null;
  monthlyFeeInr: number | null;
  disputedAmountInr: number | null;
  liabilityCapInr: number | null;
  clauseRef: string;
  decisionReason: string;
  notes: string;
  lawyerNeeded: boolean;
  source: "seeded" | "chat" | "manual";
  updatedAt: string;
};

const GLOBAL_STORE_KEY = "__finePrintAgreementsStore";

type GlobalWithStore = typeof globalThis & {
  [GLOBAL_STORE_KEY]?: Map<string, StoredAgreement>;
};

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function buildInitialRecords(): Map<string, StoredAgreement> {
  const map = new Map<string, StoredAgreement>();
  const now = new Date().toISOString();

  for (const c of getSeededContracts()) {
    const signVerdict: SignVerdict =
      c.status === "signed" || c.status === "signed_disputed"
        ? "already_signed"
        : c.lawyerTriggers.length > 0
          ? "do_not_sign"
          : "push_back";
    const worryLevel: WorryLevel =
      c.status === "signed_disputed" || c.lawyerTriggers.length > 0
        ? "high"
        : c.annualFeeInr && c.annualFeeInr >= 100_000
          ? "moderate"
          : "low";

    map.set(c.id, {
      id: c.id,
      name: c.name,
      vendor: c.vendor,
      category: c.category,
      status: c.status,
      signVerdict,
      worryLevel,
      annualFeeInr: c.annualFeeInr,
      monthlyFeeInr: c.monthlyFeeInr,
      disputedAmountInr: c.disputedAmountInr,
      liabilityCapInr: c.liabilityCapInr,
      clauseRef: c.clauseRef,
      decisionReason: c.lawyerTriggers[0] ?? c.notes,
      notes: c.notes,
      lawyerNeeded: c.lawyerTriggers.length > 0,
      source: "seeded",
      updatedAt: now,
    });
  }

  // Seed one ignored draft example? Keep seeded contracts authentic; allow user/agent to mark ignored anytime.
  return map;
}

function getStore(): Map<string, StoredAgreement> {
  const g = globalThis as GlobalWithStore;
  if (!g[GLOBAL_STORE_KEY]) {
    g[GLOBAL_STORE_KEY] = buildInitialRecords();
  }
  return g[GLOBAL_STORE_KEY];
}

export function listStoredAgreements(): {
  agreements: StoredAgreement[];
  summary: {
    total: number;
    signed: number;
    ignored: number;
    toSign: number;
    disputed: number;
    totalSignedAnnualInr: number;
    totalDisputedInr: number;
  };
} {
  const store = getStore();
  const agreements = Array.from(store.values()).sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt),
  );

  let signed = 0;
  let ignored = 0;
  let toSign = 0;
  let disputed = 0;
  let totalSignedAnnualInr = 0;
  let totalDisputedInr = 0;

  for (const item of agreements) {
    if (item.status === "signed") {
      signed++;
      if (item.annualFeeInr) totalSignedAnnualInr += item.annualFeeInr;
      else if (item.monthlyFeeInr) totalSignedAnnualInr += item.monthlyFeeInr * 12;
    } else if (item.status === "signed_disputed") {
      disputed++;
      if (item.annualFeeInr) totalSignedAnnualInr += item.annualFeeInr;
      else if (item.monthlyFeeInr) totalSignedAnnualInr += item.monthlyFeeInr * 12;
    } else if (item.status === "ignored") {
      ignored++;
    } else if (item.status === "to_sign") {
      toSign++;
    }
    if (item.disputedAmountInr) totalDisputedInr += item.disputedAmountInr;
  }

  return {
    agreements,
    summary: {
      total: agreements.length,
      signed,
      ignored,
      toSign,
      disputed,
      totalSignedAnnualInr,
      totalDisputedInr,
    },
  };
}

export type UpsertAgreementInput = {
  id?: string;
  name: string;
  vendor?: string;
  category?: string;
  status: AgreementStatus;
  signVerdict?: SignVerdict;
  worryLevel?: WorryLevel;
  annualFeeInr?: number | null;
  monthlyFeeInr?: number | null;
  disputedAmountInr?: number | null;
  liabilityCapInr?: number | null;
  clauseRef?: string;
  decisionReason?: string;
  notes?: string;
  lawyerNeeded?: boolean;
  source?: "seeded" | "chat" | "manual";
};

export function upsertAgreement(input: UpsertAgreementInput): StoredAgreement {
  const store = getStore();
  const existing =
    (input.id ? store.get(input.id) : undefined) ??
    Array.from(store.values()).find(
      (a) =>
        a.name.toLowerCase() === input.name.trim().toLowerCase() ||
        (input.vendor && a.vendor.toLowerCase() === input.vendor.trim().toLowerCase()),
    );

  const id = existing?.id ?? (input.id?.trim() || slugify(input.name) || `agr-${Date.now()}`);
  const inferredVerdict: SignVerdict =
    input.signVerdict ??
    (input.status === "ignored"
      ? "ignored"
      : input.status === "signed" || input.status === "signed_disputed"
        ? "already_signed"
        : input.lawyerNeeded
          ? "do_not_sign"
          : "push_back");

  const next: StoredAgreement = {
    id,
    name: input.name.trim(),
    vendor: input.vendor?.trim() || existing?.vendor || input.name.trim(),
    category: input.category?.trim() || existing?.category || "Vendor agreement",
    status: input.status,
    signVerdict: inferredVerdict,
    worryLevel: input.worryLevel ?? existing?.worryLevel ?? (input.lawyerNeeded ? "high" : "moderate"),
    annualFeeInr: input.annualFeeInr !== undefined ? input.annualFeeInr : (existing?.annualFeeInr ?? null),
    monthlyFeeInr:
      input.monthlyFeeInr !== undefined ? input.monthlyFeeInr : (existing?.monthlyFeeInr ?? null),
    disputedAmountInr:
      input.disputedAmountInr !== undefined
        ? input.disputedAmountInr
        : (existing?.disputedAmountInr ?? null),
    liabilityCapInr:
      input.liabilityCapInr !== undefined
        ? input.liabilityCapInr
        : (existing?.liabilityCapInr ?? null),
    clauseRef: input.clauseRef?.trim() || existing?.clauseRef || "Reviewed in chat",
    decisionReason:
      input.decisionReason?.trim() || existing?.decisionReason || existing?.notes || "Recorded in memory",
    notes: input.notes?.trim() || existing?.notes || input.decisionReason?.trim() || "",
    lawyerNeeded: input.lawyerNeeded ?? existing?.lawyerNeeded ?? false,
    source: input.source ?? existing?.source ?? "chat",
    updatedAt: new Date().toISOString(),
  };

  store.set(id, next);
  return next;
}
