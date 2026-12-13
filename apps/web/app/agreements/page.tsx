"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  BanIcon,
  CheckCircle2Icon,
  ClockIcon,
  FolderKanbanIcon,
  PlusIcon,
  ScaleIcon,
  ShieldAlertIcon,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type AgreementStatus = "signed" | "ignored" | "to_sign" | "signed_disputed";
type SignVerdict = "can_sign" | "push_back" | "do_not_sign" | "already_signed" | "ignored";
type WorryLevel = "high" | "moderate" | "low";

type StoredAgreement = {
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

type AgreementsResponse = {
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
};

const LOCAL_STORAGE_KEY = "fine_print_agreements_v1";
const QUEUED_PROMPT_KEY = "fine_print_queued_prompt";

function formatInr(amount: number): string {
  return `₹${amount.toLocaleString("en-IN")}`;
}

function mergeWithLocalCache(serverList: StoredAgreement[]): StoredAgreement[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return serverList;
    const localList = JSON.parse(raw) as StoredAgreement[];
    if (!Array.isArray(localList)) return serverList;
    const merged = new Map<string, StoredAgreement>();
    for (const item of serverList) merged.set(item.id, item);
    for (const local of localList) {
      const prev = merged.get(local.id);
      if (!prev || local.updatedAt > prev.updatedAt) {
        merged.set(local.id, local);
      }
    }
    return Array.from(merged.values()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch {
    return serverList;
  }
}

function persistLocalCache(list: StoredAgreement[]) {
  try {
    const custom = list.filter((a) => a.source !== "seeded" || a.status === "ignored");
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(custom));
  } catch {
    // Ignore storage quota errors
  }
}

export default function AgreementsMemoryPage() {
  const router = useRouter();
  const [agreements, setAgreements] = useState<StoredAgreement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [filter, setFilter] = useState<"all" | AgreementStatus>("all");
  const [showAddForm, setShowAddForm] = useState(false);

  const [newName, setNewName] = useState("");
  const [newVendor, setNewVendor] = useState("");
  const [newCategory, setNewCategory] = useState("SaaS");
  const [newStatus, setNewStatus] = useState<AgreementStatus>("ignored");
  const [newAnnualInr, setNewAnnualInr] = useState("");
  const [newReason, setNewReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const fetchAgreements = useCallback(async () => {
    try {
      const res = await fetch("/api/agreements");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as AgreementsResponse;
      const merged = mergeWithLocalCache(data.agreements);
      setAgreements(merged);
      setError(undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load agreements ledger.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchAgreements();
  }, [fetchAgreements]);

  const updateAgreementStatus = async (item: StoredAgreement, nextStatus: AgreementStatus) => {
    const updated: StoredAgreement = {
      ...item,
      status: nextStatus,
      signVerdict:
        nextStatus === "ignored"
          ? "ignored"
          : nextStatus === "signed" || nextStatus === "signed_disputed"
            ? "already_signed"
            : item.lawyerNeeded
              ? "do_not_sign"
              : "push_back",
      source: item.source === "seeded" && nextStatus === "ignored" ? "manual" : item.source,
      updatedAt: new Date().toISOString(),
    };
    setAgreements((prev) => {
      const next = prev.map((a) => (a.id === item.id ? updated : a));
      persistLocalCache(next);
      return next;
    });

    await fetch("/api/agreements", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: item.id,
        name: item.name,
        vendor: item.vendor,
        status: nextStatus,
        signVerdict: updated.signVerdict,
      }),
    }).catch(() => {});
  };

  const handleAddAgreement = async (e: FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || submitting) return;
    setSubmitting(true);
    try {
      const parsedAnnual = Number.parseFloat(newAnnualInr);
      const res = await fetch("/api/agreements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName.trim(),
          vendor: newVendor.trim() || newName.trim(),
          category: newCategory.trim() || "Vendor agreement",
          status: newStatus,
          annualFeeInr: Number.isFinite(parsedAnnual) && parsedAnnual >= 0 ? parsedAnnual : null,
          decisionReason: newReason.trim() || `Marked as ${newStatus} from Agreements Ledger.`,
          notes: newReason.trim() || `Stored in memory as ${newStatus}.`,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { saved: StoredAgreement; agreements: StoredAgreement[] };
      const merged = mergeWithLocalCache(data.agreements);
      const withSaved = merged.some((a) => a.id === data.saved.id)
        ? merged
        : [data.saved, ...merged];
      setAgreements(withSaved);
      persistLocalCache(withSaved);
      setNewName("");
      setNewVendor("");
      setNewAnnualInr("");
      setNewReason("");
      setShowAddForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save agreement.");
    } finally {
      setSubmitting(false);
    }
  };

  const reviewInChat = (item: StoredAgreement) => {
    try {
      window.sessionStorage.setItem(
        QUEUED_PROMPT_KEY,
        `Review ${item.name} (current stored status: ${item.status}). Tell me directly in 2nd person ("you should...") whether I can sign or should exit, why, and whether I should be worried considering the contracts I have already signed.`,
      );
    } catch {
      // Ignore storage error
    }
    router.push("/s");
  };

  const summary = useMemo(() => {
    let signed = 0;
    let ignored = 0;
    let toSign = 0;
    let disputed = 0;
    let totalSignedAnnualInr = 0;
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
    }
    return {
      total: agreements.length,
      signed,
      ignored,
      toSign,
      disputed,
      totalSignedAnnualInr,
    };
  }, [agreements]);

  const filtered = useMemo(
    () => (filter === "all" ? agreements : agreements.filter((a) => a.status === filter)),
    [agreements, filter],
  );

  return (
    <main className="min-h-dvh bg-background text-foreground">
      <header className="sticky top-0 z-30 h-14 border-b bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex h-full w-full max-w-4xl items-center justify-between gap-2 px-4 sm:px-6">
          <div className="flex items-center gap-2">
            <Button asChild size="sm" variant="outline">
              <Link href="/">
                <ArrowLeftIcon className="size-3.5" />
                <span>Dashboard</span>
              </Link>
            </Button>
            <div className="flex items-center gap-2 pl-1">
              <div className="hidden size-7 items-center justify-center rounded-lg bg-gradient-to-br from-violet-600 to-indigo-600 text-white sm:flex">
                <FolderKanbanIcon className="size-3.5" />
              </div>
              <span className="text-sm font-semibold tracking-tight">
                Agreements Memory Ledger
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              onClick={() => setShowAddForm((prev) => !prev)}
              size="sm"
              type="button"
              variant={showAddForm ? "secondary" : "outline"}
            >
              <PlusIcon className="size-3.5" />
              <span className="text-xs sm:text-sm">Log Agreement</span>
            </Button>
            <Button asChild size="sm">
              <Link href="/s">
                <ScaleIcon className="size-3.5" />
                <span className="hidden text-xs sm:inline sm:text-sm">New Review</span>
              </Link>
            </Button>
          </div>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 px-4 py-6 sm:px-6">
        <section className="rounded-2xl border border-indigo-500/25 bg-gradient-to-br from-indigo-500/[0.10] via-card to-emerald-500/[0.08] p-5 shadow-xs">
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
            Signed, Ignored &amp; Pending Agreements in Memory
          </h1>
          <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
            Every agreement reviewed, signed, or ignored stays tracked here so Fine Print weighs
            your existing commitments before advising on a new contract.
          </p>

          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
            <div className="rounded-xl border bg-card/80 p-3">
              <p className="text-[11px] text-muted-foreground">Total Tracked</p>
              <p className="mt-0.5 font-mono text-lg font-bold tabular-nums">{summary.total}</p>
            </div>
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/[0.08] p-3">
              <p className="text-[11px] text-emerald-800 dark:text-emerald-300">Signed</p>
              <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
                {summary.signed}
              </p>
            </div>
            <div className="rounded-xl border border-slate-500/30 bg-slate-500/[0.08] p-3">
              <p className="text-[11px] text-muted-foreground">Ignored / Skipped</p>
              <p className="mt-0.5 font-mono text-lg font-bold tabular-nums">{summary.ignored}</p>
            </div>
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/[0.08] p-3">
              <p className="text-[11px] text-rose-800 dark:text-rose-300">Disputed</p>
              <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-rose-700 dark:text-rose-300">
                {summary.disputed}
              </p>
            </div>
            <div className="col-span-2 rounded-xl border border-amber-500/30 bg-amber-500/[0.08] p-3 sm:col-span-1">
              <p className="text-[11px] text-amber-800 dark:text-amber-300">Signed Spend/yr</p>
              <p className="mt-0.5 font-mono text-base font-bold tabular-nums text-amber-800 dark:text-amber-200">
                {formatInr(summary.totalSignedAnnualInr)}
              </p>
            </div>
          </div>
        </section>

        {showAddForm ? (
          <form
            className="animate-fade-up space-y-3 rounded-2xl border bg-card p-4 shadow-sm"
            onSubmit={(e) => void handleAddAgreement(e)}
          >
            <h2 className="text-sm font-semibold">Add Signed or Ignored Agreement to Memory</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                className="rounded-lg border bg-background px-3 py-2 text-sm"
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Agreement name (e.g. NimbusDesk Helpdesk)"
                required
                value={newName}
              />
              <input
                className="rounded-lg border bg-background px-3 py-2 text-sm"
                onChange={(e) => setNewVendor(e.target.value)}
                placeholder="Vendor name"
                value={newVendor}
              />
              <select
                className="rounded-lg border bg-background px-3 py-2 text-sm"
                onChange={(e) => setNewStatus(e.target.value as AgreementStatus)}
                value={newStatus}
              >
                <option value="signed">Signed</option>
                <option value="ignored">Ignored / Rejected</option>
                <option value="to_sign">To Sign (Pending)</option>
                <option value="signed_disputed">Signed (Disputed)</option>
              </select>
              <input
                className="rounded-lg border bg-background px-3 py-2 text-sm"
                min="0"
                onChange={(e) => setNewAnnualInr(e.target.value)}
                placeholder="Annual fee INR (optional)"
                type="number"
                value={newAnnualInr}
              />
              <input
                className="rounded-lg border bg-background px-3 py-2 text-sm"
                onChange={(e) => setNewCategory(e.target.value)}
                placeholder="Category (e.g. SaaS, Lease)"
                value={newCategory}
              />
              <input
                className="rounded-lg border bg-background px-3 py-2 text-sm"
                onChange={(e) => setNewReason(e.target.value)}
                placeholder="Reason (e.g. Rejected due to Singapore arbitration)"
                value={newReason}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button onClick={() => setShowAddForm(false)} size="sm" type="button" variant="ghost">
                Cancel
              </Button>
              <Button disabled={submitting} size="sm" type="submit">
                {submitting ? "Saving..." : "Save to Memory"}
              </Button>
            </div>
          </form>
        ) : null}

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { key: "all", label: `All (${summary.total})` },
              { key: "signed", label: `Signed (${summary.signed})` },
              { key: "ignored", label: `Ignored (${summary.ignored})` },
              { key: "to_sign", label: `To Sign (${summary.toSign})` },
              { key: "signed_disputed", label: `Disputed (${summary.disputed})` },
            ] as const
          ).map((tab) => (
            <button
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-medium transition-all duration-150",
                filter === tab.key
                  ? "border-primary bg-primary text-primary-foreground shadow-2xs"
                  : "bg-card text-muted-foreground hover:bg-accent hover:text-foreground",
              )}
              key={tab.key}
              onClick={() => setFilter(tab.key)}
              type="button"
            >
              {tab.label}
            </button>
          ))}
        </div>

        {error ? (
          <p className="rounded-xl border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
            {error}
          </p>
        ) : null}

        {loading ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div className="h-32 animate-pulse rounded-xl border bg-card/70" key={i} />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed bg-card/50 p-8 text-center">
            <p className="text-sm font-medium text-foreground">
              No agreements in this category yet.
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Click &ldquo;Log Agreement&rdquo; above or mark any contract below as Ignored or
              Signed.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {filtered.map((item) => (
              <div
                className={cn(
                  "flex flex-col justify-between rounded-2xl border bg-card p-4 shadow-2xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md",
                  item.status === "signed_disputed"
                    ? "border-l-4 border-l-rose-500"
                    : item.status === "signed"
                      ? "border-l-4 border-l-emerald-500"
                      : item.status === "ignored"
                        ? "border-l-4 border-l-slate-400 opacity-90"
                        : "border-l-4 border-l-amber-500",
                )}
                key={item.id}
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-foreground">{item.name}</h3>
                      <p className="text-[11px] text-muted-foreground">
                        {item.vendor} · {item.category}
                        {item.annualFeeInr ? ` · ${formatInr(item.annualFeeInr)}/yr` : ""}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold",
                          item.status === "signed"
                            ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300"
                            : item.status === "ignored"
                              ? "bg-slate-500/15 text-slate-700 dark:text-slate-300"
                              : item.status === "signed_disputed"
                                ? "bg-rose-500/15 text-rose-800 dark:text-rose-300"
                                : "bg-amber-500/15 text-amber-800 dark:text-amber-300",
                        )}
                      >
                        {item.status === "signed" ? (
                          <CheckCircle2Icon className="size-2.5" />
                        ) : item.status === "ignored" ? (
                          <BanIcon className="size-2.5" />
                        ) : item.status === "signed_disputed" ? (
                          <ShieldAlertIcon className="size-2.5" />
                        ) : (
                          <ClockIcon className="size-2.5" />
                        )}
                        {item.status === "signed_disputed"
                          ? "Disputed"
                          : item.status === "to_sign"
                            ? "To Sign"
                            : item.status === "ignored"
                              ? "Ignored"
                              : "Signed"}
                      </span>
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[10px] font-medium",
                          item.worryLevel === "high"
                            ? "bg-rose-500/12 text-rose-700 dark:text-rose-300"
                            : item.worryLevel === "moderate"
                              ? "bg-amber-500/12 text-amber-700 dark:text-amber-300"
                              : "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
                        )}
                      >
                        {item.worryLevel} worry
                      </span>
                    </div>
                  </div>

                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {item.decisionReason}
                  </p>
                  <p className="text-[11px] font-mono text-muted-foreground/90">{item.clauseRef}</p>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-2.5">
                  <div className="flex flex-wrap gap-1">
                    {item.status !== "signed" ? (
                      <Button
                        onClick={() => void updateAgreementStatus(item, "signed")}
                        size="sm"
                        type="button"
                        variant="outline"
                      >
                        Mark Signed
                      </Button>
                    ) : null}
                    {item.status !== "ignored" ? (
                      <Button
                        onClick={() => void updateAgreementStatus(item, "ignored")}
                        size="sm"
                        type="button"
                        variant="outline"
                      >
                        Ignore
                      </Button>
                    ) : (
                      <Button
                        onClick={() => void updateAgreementStatus(item, "to_sign")}
                        size="sm"
                        type="button"
                        variant="outline"
                      >
                        Restore
                      </Button>
                    )}
                  </div>
                  <Button onClick={() => reviewInChat(item)} size="sm" type="button" variant="ghost">
                    <span>Review</span>
                    <ArrowRightIcon className="size-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
