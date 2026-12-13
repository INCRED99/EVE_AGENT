"use client";

import Link from "next/link";
import { SessionNotActiveError, type MessagePart } from "eve/client";
import {
  activeTurn,
  activity,
  failure,
  interaction,
  interactions,
  turns,
  type Activity,
} from "eve/events";
import { useEveAgent } from "eve/react";
import {
  AlertCircleIcon,
  AlertTriangleIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  BrainIcon,
  CalendarClockIcon,
  CameraIcon,
  CheckCircle2Icon,
  ClockIcon,
  FileDiffIcon,
  FileSearchIcon,
  FolderKanbanIcon,
  GhostIcon,
  MoonIcon,
  PlusIcon,
  ScaleIcon,
  ShieldAlertIcon,
  SparklesIcon,
  SquareIcon,
  SunIcon,
  XIcon,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
  ConversationTopFade,
} from "@/components/ai-elements/conversation";
import { Message, MessageContent } from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputAttachButton,
  PromptInputAttachments,
  PromptInputButton,
  type PromptInputMessage,
  PromptInputSubmit,
  PromptInputTextarea,
  usePromptInputAttachments,
} from "@/components/ai-elements/prompt-input";
import { Button } from "@/components/ui/button";
import { Trace, TraceIcon, TraceLine, TraceTitle } from "@/components/ui/trace";
import { cn } from "@/lib/utils";
import { AgentMessage } from "./agent-message";
import { WEB_CHAT_AGENT } from "@/app/eve-agent";

const DEFAULT_AGENT_NAME = "Fine Print";
const AGENT_NAME = WEB_CHAT_AGENT ?? DEFAULT_AGENT_NAME;

type ClosingSoonEntry = {
  id: string;
  name: string;
  status: string;
  noticeStatus: string;
  lastNoticeDate: string | null;
  daysUntilDeadline: number | null;
  daysPastDeadline: number | null;
  termEnd: string | null;
  nextTermLastNoticeDate: string | null;
  annualFeeInr: number | null;
  missingFields: string[];
};

type PortfolioEntry = {
  id: string;
  name: string;
  vendor: string;
  category: string;
  status: "signed" | "to_sign" | "signed_disputed";
  annualFeeInr: number | null;
  monthlyFeeInr: number | null;
  disputedAmountInr: number | null;
  liabilityCapInr: number | null;
  clauseRef: string;
  lawyerNeeded: boolean;
  lawyerTriggerSummary: string | null;
  notes: string;
};

type ClosingSoonResponse = {
  today: string;
  windowDays: number;
  closingSoon: ClosingSoonEntry[];
  missed: ClosingSoonEntry[];
  openLater: ClosingSoonEntry[];
  missingDates: ClosingSoonEntry[];
  portfolio: PortfolioEntry[];
};

type PortfolioFilter = "all" | "signed" | "to_sign" | "lawyer";
type HomeTab = "features" | "portfolio";

type CreativeFeature = {
  id: string;
  tag: string;
  title: string;
  tagline: string;
  whatItDoes: string;
  icon: typeof FileDiffIcon;
  gradientClass: string;
  iconBgClass: string;
  tagClass: string;
  buttonClass: string;
  highlights: readonly { label: string; tone: "emerald" | "amber" | "rose" | "sky" }[];
  primaryActionLabel: string;
  primaryPrompt: string;
  secondaryActionLabel?: string;
  secondaryPrompt?: string;
};

const CREATIVE_FEATURES: readonly CreativeFeature[] = [
  {
    id: "trap-check",
    tag: "Creative Idea #1 · Version Diff",
    title: "Trap Check (PayEase v1 → v2)",
    tagline: "Spot what vendors quietly slipped back in after redlines.",
    whatItDoes:
      "Compares your old draft against the revised contract line-by-line and buckets every change into Fixed, Ignored, and Quietly Changed—catching sneaky switches like Singapore governing law or hidden escalation clauses.",
    icon: FileDiffIcon,
    gradientClass:
      "border-violet-500/35 bg-gradient-to-br from-violet-500/[0.11] via-card to-indigo-500/[0.06]",
    iconBgClass:
      "bg-gradient-to-br from-violet-600 to-indigo-600 text-white shadow-sm shadow-violet-500/25",
    tagClass:
      "bg-violet-500/15 text-violet-700 dark:bg-violet-400/15 dark:text-violet-300",
    buttonClass:
      "bg-violet-600 text-white hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-400 dark:text-slate-950",
    highlights: [
      { label: "2 Fixed", tone: "emerald" },
      { label: "1 Ignored", tone: "amber" },
      { label: "3 Quietly Changed", tone: "rose" },
    ],
    primaryActionLabel: "Run PayEase Trap Check",
    primaryPrompt:
      "Run a Trap Check comparing PayEase v1 and PayEase v2. Group findings into Fixed, Ignored, and Quietly Changed with money at stake.",
    secondaryActionLabel: "Inspect Quiet Traps Only",
    secondaryPrompt:
      "Run a Trap Check comparing PayEase v1 and PayEase v2, and highlight only the Quietly Changed clauses plus exact pushback wording to send PayEase.",
  },
  {
    id: "lawyer-pack",
    tag: "Creative Idea #2 · Triage Brief",
    title: "One-Page Lawyer Pack",
    tagline: "Don't waste ₹10k/hr explaining background on a lawyer call.",
    whatItDoes:
      "Distills high-stakes contracts into a crisp one-page escalation brief: exact Clause & Page quote, notice timeline, INR exposure at risk, and 3 surgical questions tailored for counsel—plus tells you when a lawyer is NOT needed.",
    icon: ScaleIcon,
    gradientClass:
      "border-amber-500/35 bg-gradient-to-br from-amber-500/[0.12] via-card to-orange-500/[0.06]",
    iconBgClass:
      "bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-sm shadow-amber-500/25",
    tagClass:
      "bg-amber-500/15 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300",
    buttonClass:
      "bg-amber-600 text-white hover:bg-amber-700 dark:bg-amber-400 dark:hover:bg-amber-300 dark:text-slate-950",
    highlights: [
      { label: "Clause & Page", tone: "sky" },
      { label: "INR Exposure", tone: "amber" },
      { label: "3 Counsel Questions", tone: "emerald" },
    ],
    primaryActionLabel: "Build Codecraft Pack",
    primaryPrompt:
      "Generate a one-page Lawyer Pack for Codecraft Studio covering the ₹1.5L dispute, IP retention, and 3 questions for our lawyer.",
    secondaryActionLabel: "Hindi Lease Pack",
    secondaryPrompt:
      "Generate a one-page Lawyer Pack for our Vijay Nagar Office Lease including the 24-month lock-in and Hindi addendum.",
  },
  {
    id: "ghost-check",
    tag: "Creative Idea #3 · Auto-Renewal Radar",
    title: "Ghost Subscription Check",
    tagline: "Catch zombie SaaS renewals before notice windows slam shut.",
    whatItDoes:
      "Monitors upcoming renewal deadlines (scheduled Monday cron + live Radar), asks 'Still using this?' with annual cost at stake, and drafts a non-renewal email that pauses for Aditi's explicit approval before mock-sending.",
    icon: GhostIcon,
    gradientClass:
      "border-emerald-500/35 bg-gradient-to-br from-emerald-500/[0.11] via-card to-teal-500/[0.06]",
    iconBgClass:
      "bg-gradient-to-br from-emerald-600 to-teal-600 text-white shadow-sm shadow-emerald-500/25",
    tagClass:
      "bg-emerald-500/15 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300",
    buttonClass:
      "bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-400 dark:hover:bg-emerald-300 dark:text-slate-950",
    highlights: [
      { label: "CloudLedger ₹2.4L/yr", tone: "rose" },
      { label: "HITL Email Approval", tone: "sky" },
      { label: "Weekly Cron", tone: "emerald" },
    ],
    primaryActionLabel: "Scan Ghost Subscriptions",
    primaryPrompt:
      "Assume today is 2026-10-07. Run a Ghost Subscription Check across our signed contracts, tell us what closes soon, and ask if we are still using each tool.",
    secondaryActionLabel: "Draft CloudLedger Cancel",
    secondaryPrompt:
      "Assume today is 2026-10-07. We are not using CloudLedger CRM anymore—draft a polite cancellation/non-renewal email and ask for my approval before mock-sending.",
  },
];

const QUICK_ACTION_BUTTONS = [
  {
    id: "qa-trap",
    label: "Run PayEase Trap Check",
    toneClass:
      "border-violet-500/35 bg-violet-500/10 text-violet-800 hover:bg-violet-500/20 dark:text-violet-200",
    prompt:
      "Run a Trap Check comparing PayEase v1 and PayEase v2. Show Fixed, Ignored, and Quietly Changed clauses.",
  },
  {
    id: "qa-ghost",
    label: "Ghost Check (9d left)",
    toneClass:
      "border-emerald-500/35 bg-emerald-500/10 text-emerald-800 hover:bg-emerald-500/20 dark:text-emerald-200",
    prompt:
      "Assume today is 2026-10-07. Run a Ghost Subscription Check on CloudLedger CRM and ask if we still use it.",
  },
  {
    id: "qa-lawyer",
    label: "Lawyer Pack: Codecraft",
    toneClass:
      "border-amber-500/35 bg-amber-500/10 text-amber-900 hover:bg-amber-500/20 dark:text-amber-200",
    prompt:
      "Generate a one-page Lawyer Pack for Codecraft Studio with clause, page, INR at stake, and 3 counsel questions.",
  },
  {
    id: "qa-shutdown",
    label: "3-Month Shutdown",
    toneClass:
      "border-sky-500/35 bg-sky-500/10 text-sky-800 hover:bg-sky-500/20 dark:text-sky-200",
    prompt: "Assume today is 2026-10-07. What if we shut down StreamNest in 3 months?",
  },
  {
    id: "qa-missing",
    label: "Test Missing Clauses",
    toneClass:
      "border-rose-500/35 bg-rose-500/10 text-rose-800 hover:bg-rose-500/20 dark:text-rose-200",
    prompt:
      "Review this excerpt: 'Vendor may revise fees anytime with 15 days notice.' No price, dates, or law is shown. What is missing and should I sign?",
  },
] as const;

const WORKFLOW_CARDS = [
  {
    id: "shutdown",
    title: "3-Month Shutdown Simulator",
    subtitle: "Exact notice cutoff, payable fees, deposit at risk & data/IP rules.",
    icon: ClockIcon,
    badge: "Scenario",
    accentClass: "border-sky-500/30 hover:border-sky-500/60 bg-sky-500/[0.05]",
    badgeClass: "bg-sky-500/15 text-sky-800 dark:text-sky-300",
    prompt: "Assume today is 2026-10-07. What if we shut down CloudLedger CRM in 3 months?",
  },
  {
    id: "photo-hindi",
    title: "Handwritten & Hindi Lease Check",
    subtitle: "Attach a contract photo/scan or test our Vijay Nagar Hindi addendum.",
    icon: CameraIcon,
    badge: "Vision + Hindi",
    accentClass: "border-rose-500/30 hover:border-rose-500/60 bg-rose-500/[0.05]",
    badgeClass: "bg-rose-500/15 text-rose-800 dark:text-rose-300",
    prompt:
      "Review our signed Vijay Nagar office lease (24-month lock-in and the handwritten Hindi addendum: Maintenance charges alag se, har saal 10% badhega) and check if we need a lawyer.",
  },
] as const;

function formatInr(amount: number): string {
  return `₹${amount.toLocaleString("en-IN")}`;
}

function formatCompactInr(amount: number): string {
  if (amount >= 100000) {
    const lakhs = amount / 100000;
    return `₹${Number.isInteger(lakhs) ? lakhs : lakhs.toFixed(1)}L`;
  }
  return formatInr(amount);
}

function exposureBadgeFor(item: PortfolioEntry): string | null {
  if (item.disputedAmountInr !== null) return `${formatInr(item.disputedAmountInr)} disputed`;
  if (item.liabilityCapInr !== null) return `${formatInr(item.liabilityCapInr)} cap`;
  if (item.annualFeeInr !== null) return `${formatInr(item.annualFeeInr)}/yr`;
  if (item.monthlyFeeInr !== null) return `${formatInr(item.monthlyFeeInr)}/mo`;
  return null;
}

function statusPillLabel(status: PortfolioEntry["status"]): string {
  switch (status) {
    case "signed":
      return "Signed";
    case "to_sign":
      return "To sign";
    case "signed_disputed":
      return "Disputed";
  }
}

function buildContractPrompt(item: PortfolioEntry): string {
  if (item.id === "cloudledger-crm") {
    return "Assume today is 2026-10-07. Review our signed CloudLedger CRM contract, calculate the cancellation deadline, and check if we should cancel.";
  }
  if (item.id === "payease-payment-gateway") {
    return "Review PayEase Payment Gateway (Clauses 12 and 19) before I sign—show the conflict, money at stake, and whether I need a lawyer.";
  }
  if (item.id === "office-lease-vijay-nagar") {
    return "Review our signed Vijay Nagar office lease (24-month lock-in and the handwritten Hindi addendum) and tell me if I should get a lawyer.";
  }
  if (item.id === "codecraft-studio") {
    return "Review our signed Codecraft Studio agreement given the ₹1.5 lakh withheld payment over bugs and the IP vesting clause.";
  }
  return `Review ${item.name} (${statusPillLabel(item.status)}): ${item.notes}`;
}

export function AgentChat({
  sessionId,
  sessionless = false,
}: {
  readonly sessionId?: string;
  readonly sessionless?: boolean;
}) {
  const [cancellationError, setCancellationError] = useState<string>();
  const [endedSessionId, setEndedSessionId] = useState<string>();
  const [hasInputText, setHasInputText] = useState(false);
  const [composerText, setComposerText] = useState("");
  const [isClausePasted, setIsClausePasted] = useState(false);
  const [showComposerModes, setShowComposerModes] = useState(false);
  const [selectedMode, setSelectedMode] = useState<"trap" | "lawyer" | "ghost" | "custom" | null>(
    null,
  );
  const [showClosingSoon, setShowClosingSoon] = useState(false);
  const [radarToday, setRadarToday] = useState<string>("");
  const [closingSoonData, setClosingSoonData] = useState<ClosingSoonResponse>();
  const [closingSoonError, setClosingSoonError] = useState<string>();
  const [portfolioFilter, setPortfolioFilter] = useState<PortfolioFilter>("all");
  const [homeTab, setHomeTab] = useState<HomeTab>("portfolio");
  const [isDark, setIsDark] = useState(true);
  const hasSubmittedMessage = useRef(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const toggleTheme = useCallback(() => {
    setIsDark((prev) => {
      const next = !prev;
      const root = document.documentElement;
      root.classList.toggle("dark", next);
      root.classList.toggle("light", !next);
      return next;
    });
  }, []);

  const loadClosingSoon = useCallback((todayOverride?: string) => {
    const query = todayOverride ? `?today=${encodeURIComponent(todayOverride)}` : "";
    return fetch(`/api/closing-soon${query}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((data: ClosingSoonResponse) => {
        try {
          const raw = window.localStorage.getItem("fine_print_agreements_v1");
          if (raw) {
            const cached = JSON.parse(raw) as Array<{
              id?: string;
              status?: PortfolioEntry["status"] | "ignored";
            }>;
            const statusById = new Map<string, PortfolioEntry["status"] | "ignored">();
            for (const item of cached) {
              if (item.id && item.status) statusById.set(item.id, item.status);
            }
            data = {
              ...data,
              portfolio: data.portfolio
                .map((entry): PortfolioEntry => {
                  const override = statusById.get(entry.id);
                  if (override === "signed" || override === "to_sign" || override === "signed_disputed") {
                    return { ...entry, status: override };
                  }
                  return entry;
                })
                .filter((entry) => statusById.get(entry.id) !== "ignored"),
            };
          }
        } catch {
          // Ignore local cache parse errors
        }
        setClosingSoonData(data);
        setClosingSoonError(undefined);
      })
      .catch((err: unknown) => {
        setClosingSoonError(err instanceof Error ? err.message : "Failed to load notice check.");
      });
  }, []);

  useEffect(() => {
    void loadClosingSoon(radarToday || undefined);
  }, [loadClosingSoon, radarToday]);

  const syncedToolCallsRef = useRef<Set<string>>(new Set());

  const replaceSessionRoute = (nextSessionId: string) => {
    if (sessionId !== undefined) return;
    const pathname = `/s/${encodeURIComponent(nextSessionId)}`;
    if (window.location.pathname === pathname) return;
    // Framework routers (Next.js, TanStack Router) patch window.history; navigating
    // through them would remount this route and detach the active stream.
    History.prototype.replaceState.call(window.history, window.history.state, "", pathname);
  };

  const agent = useEveAgent({
    agent: WEB_CHAT_AGENT,
    prewarm: hasInputText,
    initialSession:
      sessionId === undefined
        ? undefined
        : {
            sessionId,
            streamIndex: 0,
          },
    resume: sessionId !== undefined,
    onSessionChange(session) {
      if (hasSubmittedMessage.current && session !== undefined) {
        replaceSessionRoute(session.sessionId);
      }
    },
  });

  useEffect(() => {
    if (sessionId !== undefined || hasSubmittedMessage.current) return;
    try {
      const queued = window.sessionStorage.getItem("fine_print_queued_prompt");
      if (queued && queued.trim().length > 0) {
        window.sessionStorage.removeItem("fine_print_queued_prompt");
        hasSubmittedMessage.current = true;
        void agent.send(queued);
      }
    } catch {
      // Ignore storage access errors
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId]);

  useEffect(() => {
    for (const msg of agent.messages) {
      if (msg.role !== "assistant") continue;
      for (const part of msg.parts) {
        if (
          part.type === "tool" &&
          part.name === "save_agreement_status" &&
          part.state === "completed" &&
          part.output !== undefined &&
          !syncedToolCallsRef.current.has(part.callId)
        ) {
          syncedToolCallsRef.current.add(part.callId);
          const saved = (part.output as { saved?: Record<string, unknown> })?.saved;
          if (saved && typeof saved.id === "string") {
            try {
              const raw = window.localStorage.getItem("fine_print_agreements_v1");
              const existing = raw ? (JSON.parse(raw) as Array<Record<string, unknown>>) : [];
              const next = [saved, ...existing.filter((item) => item.id !== saved.id)];
              window.localStorage.setItem("fine_print_agreements_v1", JSON.stringify(next));
            } catch {
              // Ignore local cache write errors
            }
          }
        }
      }
    }
  }, [agent.messages]);

  const isBusy = agent.status === "busy";
  const turnOpen = activeTurn(agent.view) !== undefined;
  const isResuming = agent.status === "resuming";
  const isEmpty = agent.messages.length === 0;
  const lastMessage = agent.messages.at(-1);
  const isPendingAssistantShell =
    lastMessage?.role === "assistant" && lastMessage.parts.length === 0;
  const now = activity(agent.view);
  const showPendingThinking =
    isBusy &&
    now.kind !== "waiting-on-interaction" &&
    (lastMessage?.role !== "assistant" || isPendingAssistantShell);
  const failed =
    isBusy || isResuming ? undefined : failure(agent.view, turns(agent.view).at(-1)?.turnId);
  const turnFailure =
    failed?.code === "MODEL_CALL_FAILED"
      ? failed.hint !== undefined
        ? `${failed.message} ${failed.hint}`
        : "The model is temporarily unavailable. Please try again."
      : failed?.message;
  const errorMessage = cancellationError ?? agent.error?.message ?? turnFailure;
  const hasConversationContent = !isEmpty || errorMessage !== undefined;
  const showConversationLayout = isResuming || hasConversationContent;
  const activeSessionId = sessionId ?? agent.session?.sessionId;
  const sessionEnded =
    (endedSessionId !== undefined && endedSessionId === (activeSessionId ?? "")) ||
    (SessionNotActiveError.is(agent.error) && agent.error.code === "session_not_active");

  const canRespond = (interactionId: string) =>
    !isResuming && !sessionEnded && interaction(agent.view, interactionId)?.status === "open";
  const questionsFor = (callId: string) =>
    interactions(agent.view).filter(
      (input) => input.request.kind === "question" && input.call?.callId === callId,
    );

  const requestCancellation = () => {
    setCancellationError(undefined);
    void agent.cancel().catch((error: unknown) => {
      setCancellationError(toErrorMessage(error));
    });
  };

  const handleSubmit = async (message: PromptInputMessage) => {
    const text = message.text.trim();
    if ((text.length === 0 && message.files.length === 0) || isResuming) return;

    const modeForTurn = selectedMode;
    setHasInputText(false);
    setComposerText("");
    setIsClausePasted(false);
    setShowComposerModes(false);
    setSelectedMode(null);
    setCancellationError(undefined);
    setShowClosingSoon(false);
    hasSubmittedMessage.current = true;
    if (agent.session !== undefined) replaceSessionRoute(agent.session.sessionId);
    const options = turnOpen ? { turnPolicy: "steer" as const } : undefined;

    const prefix =
      modeForTurn === "trap"
        ? "Run a Trap Check on this contract/document (spot contradictions, Fixed/Ignored/Quietly Changed traps, missing safeguards, exact vendor redlines with ready-to-send words, and tell me directly in 2nd person whether I can sign and whether I should be worried weighing my signed contracts)."
        : modeForTurn === "lawyer"
          ? "Generate a One-Page Lawyer Brief for this contract/document (tell me directly in 2nd person whether I can sign, whether I should be worried weighing my signed contracts, quote exact clause/page, INR exposure, and give 3 questions for a lawyer or say if a lawyer is probably not needed)."
          : modeForTurn === "ghost"
            ? "Check renewal notice deadlines, Ghost Subscription lock-in risk ('Are you still using this?'), and 3-month shutdown impact for this contract/document (address me directly as 'you')."
            : "";

    const finalText = prefix
      ? text.length > 0
        ? `${prefix}\n\n${text}`
        : prefix
      : text;

    if (message.files.length === 0) {
      await agent.send(finalText, options);
      return;
    }

    const parts: MessagePart[] = [];
    if (finalText.length > 0) {
      parts.push({ text: finalText, type: "text" });
    }
    for (const file of message.files) {
      parts.push({
        data: file.url,
        filename: file.filename,
        mediaType: file.mediaType,
        type: "file",
      });
    }

    await agent.send(parts, options);
  };

  const sendQuickPrompt = async (prompt: string) => {
    if (isResuming) return;
    setCancellationError(undefined);
    setShowClosingSoon(false);
    hasSubmittedMessage.current = true;
    if (agent.session !== undefined) replaceSessionRoute(agent.session.sessionId);
    const options = turnOpen ? { turnPolicy: "steer" as const } : undefined;
    await agent.send(prompt, options);
  };

  const alertCount =
    (closingSoonData?.closingSoon.length ?? 0) + (closingSoonData?.missed.length ?? 0);

  const portfolio = closingSoonData?.portfolio ?? [];
  const filteredPortfolio = portfolio.filter((item) => {
    if (portfolioFilter === "all") return true;
    if (portfolioFilter === "signed") return item.status !== "to_sign";
    if (portfolioFilter === "to_sign") return item.status === "to_sign";
    return item.lawyerNeeded;
  });

  const signContractFromPortfolio = async (item: PortfolioEntry) => {
    const nowIso = new Date().toISOString();
    setClosingSoonData((prev) =>
      prev
        ? {
            ...prev,
            portfolio: prev.portfolio.map((entry) =>
              entry.id === item.id ? { ...entry, status: "signed" } : entry,
            ),
          }
        : prev,
    );

    try {
      const raw = window.localStorage.getItem("fine_print_agreements_v1");
      const existing = raw ? (JSON.parse(raw) as Array<Record<string, unknown>>) : [];
      const updatedRecord = {
        id: item.id,
        name: item.name,
        vendor: item.vendor,
        category: item.category,
        status: "signed",
        signVerdict: "already_signed",
        worryLevel: item.lawyerNeeded ? "high" : "moderate",
        annualFeeInr: item.annualFeeInr,
        monthlyFeeInr: item.monthlyFeeInr,
        disputedAmountInr: item.disputedAmountInr,
        liabilityCapInr: item.liabilityCapInr,
        clauseRef: item.clauseRef,
        decisionReason: item.lawyerTriggerSummary ?? item.notes,
        notes: item.notes,
        lawyerNeeded: item.lawyerNeeded,
        source: "manual",
        updatedAt: nowIso,
      };
      const next = [updatedRecord, ...existing.filter((entry) => entry.id !== item.id)];
      window.localStorage.setItem("fine_print_agreements_v1", JSON.stringify(next));
    } catch {
      // Ignore storage write errors
    }

    await fetch("/api/agreements", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: item.id,
        name: item.name,
        vendor: item.vendor,
        category: item.category,
        status: "signed",
        signVerdict: "already_signed",
        annualFeeInr: item.annualFeeInr,
        monthlyFeeInr: item.monthlyFeeInr,
        clauseRef: item.clauseRef,
        decisionReason: item.lawyerTriggerSummary ?? item.notes,
        lawyerNeeded: item.lawyerNeeded,
      }),
    }).catch(() => {});
  };

  const runComposerOption = (mode: "trap" | "lawyer" | "ghost" | "custom") => {
    setSelectedMode(mode === "custom" ? null : mode);
    setIsClausePasted(false);
    setShowComposerModes(false);
    textareaRef.current?.focus();
  };

  const selectedModeMeta =
    selectedMode === "trap"
      ? {
          label: "Trap Check",
          className:
            "border-violet-500/40 bg-violet-500/12 text-violet-800 dark:text-violet-200",
          placeholder:
            "Trap Check selected — attach PDF / DOCX / EML / photo or paste clauses, then press Send…",
        }
      : selectedMode === "lawyer"
        ? {
            label: "Lawyer Brief",
            className:
              "border-amber-500/40 bg-amber-500/12 text-amber-900 dark:text-amber-200",
            placeholder:
              "Lawyer Brief selected — attach PDF / DOCX / EML / photo or paste text, then press Send…",
          }
        : selectedMode === "ghost"
          ? {
              label: "Ghost Subscription",
              className:
                "border-emerald-500/40 bg-emerald-500/12 text-emerald-800 dark:text-emerald-200",
              placeholder:
                "Ghost Subscription selected — attach PDF / DOCX / EML / photo or paste contract, then press Send…",
            }
          : null;

  const showChatboxOptions = showComposerModes || (isClausePasted && composerText.trim().length > 0);

  const composer = (
    <div className="space-y-1.5">
      {selectedModeMeta && !showChatboxOptions ? (
        <div
          className={cn(
            "animate-fade-up flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs shadow-sm",
            selectedModeMeta.className,
          )}
        >
          <span className="inline-flex items-center gap-1.5 font-medium">
            <SparklesIcon className="size-3.5 shrink-0" />
            <span>
              <strong>{selectedModeMeta.label}</strong> selected — attach a Word file, PDF, EML, or
              photo (or paste text) below, then press <strong>Send</strong>.
            </span>
          </span>
          <div className="flex items-center gap-1.5">
            <button
              className="rounded-md px-1.5 py-0.5 text-[11px] font-medium underline-offset-2 hover:underline"
              onClick={() => setShowComposerModes(true)}
              type="button"
            >
              Change
            </button>
            <button
              aria-label="Clear selected mode"
              className="rounded p-0.5 opacity-80 hover:opacity-100"
              onClick={() => setSelectedMode(null)}
              type="button"
            >
              <XIcon className="size-3.5" />
            </button>
          </div>
        </div>
      ) : null}
      {showChatboxOptions ? (
        <div className="animate-fade-up rounded-2xl border border-violet-500/35 bg-card/95 p-3 shadow-xl backdrop-blur-md">
          <div className="mb-2 flex items-center justify-between gap-2 px-0.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-violet-700 dark:text-violet-300">
              <SparklesIcon className="size-3.5" />
              Select a task — then attach a Word/PDF/photo or paste text and press Send
            </span>
            <button
              aria-label="Close clause options"
              className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
              onClick={() => {
                setIsClausePasted(false);
                setShowComposerModes(false);
              }}
              type="button"
            >
              <XIcon className="size-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <button
              className={cn(
                "group flex flex-col items-start gap-1 rounded-xl border border-violet-500/40 bg-violet-500/12 p-2.5 text-left transition-all duration-150 hover:-translate-y-0.5 hover:bg-violet-500/20",
                selectedMode === "trap" && "ring-2 ring-violet-500",
              )}
              onClick={() => runComposerOption("trap")}
              type="button"
            >
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-800 dark:text-violet-200">
                <FileDiffIcon className="size-3.5" />
                Trap Check
                <span className="rounded-full bg-violet-600 px-1.5 py-0.5 text-[9px] font-bold uppercase text-white">
                  NEW
                </span>
              </span>
              <span className="text-[11px] text-muted-foreground leading-snug">
                Spot contradictions, hidden traps &amp; redline wording.
              </span>
            </button>
            <button
              className={cn(
                "group flex flex-col items-start gap-1 rounded-xl border border-amber-500/40 bg-amber-500/12 p-2.5 text-left transition-all duration-150 hover:-translate-y-0.5 hover:bg-amber-500/20",
                selectedMode === "lawyer" && "ring-2 ring-amber-500",
              )}
              onClick={() => runComposerOption("lawyer")}
              type="button"
            >
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-900 dark:text-amber-200">
                <ScaleIcon className="size-3.5" />
                Lawyer Brief
                <span className="rounded-full bg-amber-500 px-1.5 py-0.5 text-[9px] font-bold uppercase text-slate-950">
                  NEW
                </span>
              </span>
              <span className="text-[11px] text-muted-foreground leading-snug">
                Sign &amp; worry verdict, INR cost &amp; 3 lawyer questions.
              </span>
            </button>
            <button
              className={cn(
                "group flex flex-col items-start gap-1 rounded-xl border border-emerald-500/40 bg-emerald-500/12 p-2.5 text-left transition-all duration-150 hover:-translate-y-0.5 hover:bg-emerald-500/20",
                selectedMode === "ghost" && "ring-2 ring-emerald-500",
              )}
              onClick={() => runComposerOption("ghost")}
              type="button"
            >
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
                <GhostIcon className="size-3.5" />
                Ghost Subscription
                <span className="rounded-full bg-emerald-600 px-1.5 py-0.5 text-[9px] font-bold uppercase text-white">
                  NEW
                </span>
              </span>
              <span className="text-[11px] text-muted-foreground leading-snug">
                Notice cutoff check &amp; 3-month shutdown breakdown.
              </span>
            </button>
            <button
              className={cn(
                "group flex flex-col items-start gap-1 rounded-xl border border-sky-500/40 bg-sky-500/12 p-2.5 text-left transition-all duration-150 hover:-translate-y-0.5 hover:bg-sky-500/20",
                selectedMode === null && "ring-1 ring-sky-500/50",
              )}
              onClick={() => runComposerOption("custom")}
              type="button"
            >
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-800 dark:text-sky-200">
                <FileSearchIcon className="size-3.5" />
                Custom Query
              </span>
              <span className="text-[11px] text-muted-foreground leading-snug">
                Type your own question below &amp; press Enter.
              </span>
            </button>
          </div>
        </div>
      ) : null}
      <PromptInput
        className="rounded-2xl border-border/80 bg-card/95 shadow-lg shadow-black/[0.06] ring-1 ring-black/[0.04] backdrop-blur-xl transition-shadow focus-within:shadow-xl focus-within:ring-ring/40 dark:shadow-black/40 dark:ring-white/[0.08]"
        multiple
        onSubmit={handleSubmit}
      >
        <PromptInputAttachments />
        <PromptInputTextarea
          className="min-h-14 pr-22 text-base md:text-sm"
          disabled={isResuming}
          onChange={(event) => {
            const val = event.currentTarget.value;
            setComposerText(val);
            const nonEmpty = val.trim().length > 0;
            setHasInputText(nonEmpty);
            if (!nonEmpty) setIsClausePasted(false);
          }}
          onPaste={(event) => {
            const pastedText = event.clipboardData?.getData("text")?.trim() ?? "";
            if (pastedText.length > 0 && selectedMode === null) {
              setIsClausePasted(true);
            }
          }}
          placeholder={
            selectedModeMeta?.placeholder ??
            "Paste a clause for 4 quick options, type your custom query, or attach PDF / DOCX / EML / photo…"
          }
          ref={textareaRef}
          value={composerText}
        />
        <PromptInputAttachButton disabled={isResuming} />
        <button
          aria-label="Toggle 4 chatbox options"
          className={cn(
            "absolute bottom-2.5 left-11 inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition",
            showChatboxOptions
              ? "border-violet-500/50 bg-violet-500/15 text-violet-700 dark:text-violet-300"
              : "border-border/70 bg-background/70 text-muted-foreground hover:text-foreground",
          )}
          onClick={() => setShowComposerModes((prev) => !prev)}
          type="button"
        >
          <SparklesIcon className="size-3" />
          <span className="hidden sm:inline">4 Options</span>
        </button>
        <ComposerAction
          hasInputText={hasInputText}
          canCancel={turnOpen}
          isResuming={isResuming}
          onCancel={requestCancellation}
        />
      </PromptInput>
      <p className="px-2 text-center text-[11px] tracking-wide text-muted-foreground">
        PDF, scanned PDF, DOCX, EML &amp; handwritten/Hindi photos supported · Not legal advice
      </p>
    </div>
  );

  return (
    <main className="bg-desk-atmosphere flex min-h-dvh flex-col bg-background text-foreground">
      <ChatHeader
        alertCount={alertCount}
        canStartNewChat={showConversationLayout && activeSessionId !== undefined}
        isDark={isDark}
        onOpenNewFeatures={
          showConversationLayout
            ? undefined
            : () => {
                setHomeTab("features");
              }
        }
        onToggleClosingSoon={() => setShowClosingSoon((prev) => !prev)}
        onToggleTheme={toggleTheme}
        radarOpen={showClosingSoon}
        showBackToDashboard={showConversationLayout}
        showingFeaturesTab={!showConversationLayout && homeTab === "features"}
      />

      {showClosingSoon ? (
        <ClosingSoonDrawer
          data={closingSoonData}
          error={closingSoonError}
          radarToday={radarToday}
          onAskInChat={(promptText) => void sendQuickPrompt(promptText)}
          onChangeToday={(nextDate) => setRadarToday(nextDate)}
          onClose={() => setShowClosingSoon(false)}
        />
      ) : null}

      {showConversationLayout ? (
        <>
          <Conversation
            className="min-h-0 flex-1"
            initial={sessionId === undefined ? undefined : false}
            resize={activeSessionId === undefined ? "smooth" : "instant"}
            scrollRestorationKey={
              isEmpty || activeSessionId === undefined
                ? undefined
                : `eve:web-chat-scroll:${activeSessionId}`
            }
          >
            <ConversationTopFade className="top-14" />
            <ConversationContent className="mx-auto w-full max-w-3xl gap-6 px-4 pt-20 pb-44 sm:px-6">
              {agent.messages.map((message) =>
                showPendingThinking &&
                isPendingAssistantShell &&
                message.id === lastMessage.id ? null : (
                  <AgentMessage
                    canRespond={canRespond}
                    key={message.id}
                    message={message}
                    questionsFor={questionsFor}
                    view={agent.view}
                    onAnswers={async (answers) => {
                      setCancellationError(undefined);
                      await agent.respond(answers).catch((cause: unknown) => {
                        if (SessionNotActiveError.is(cause) && cause.code === "session_not_active") {
                          setEndedSessionId(activeSessionId ?? "");
                        }
                        setCancellationError(
                          cause instanceof Error ? cause.message : "Unable to submit the answer.",
                        );
                      });
                    }}
                  />
                ),
              )}
              {showPendingThinking ? <PendingActivity activity={now} /> : null}
              {errorMessage ? <ErrorMessage message={errorMessage} /> : null}
            </ConversationContent>
            <ConversationScrollButton />
          </Conversation>

          <div className="fixed bottom-0 left-1/2 z-20 w-full max-w-3xl -translate-x-1/2 bg-gradient-to-t from-background via-background/95 to-transparent px-4 pt-4 pb-4 sm:px-6">
            {composer}
          </div>
        </>
      ) : (
        <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 px-4 pt-20 pb-40 sm:px-6">
          {/* Colorful Hero section */}
          <section className="relative overflow-hidden rounded-2xl border border-amber-500/25 bg-gradient-to-br from-amber-500/[0.10] via-card to-violet-500/[0.10] p-5 shadow-sm transition-all duration-300 sm:p-7">
            <div className="pointer-events-none absolute -top-20 -right-20 size-56 rounded-full bg-violet-500/15 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-24 -left-16 size-56 rounded-full bg-amber-500/15 blur-3xl" />

            <div className="relative flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex items-center gap-2 rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1 text-xs font-medium text-violet-800 dark:text-violet-200">
                    <FileSearchIcon className="size-3.5" />
                    <span>Founder Contract Desk · Phone-Ready Review</span>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-800 dark:text-emerald-300">
                    <CameraIcon className="size-3" />
                    PDF · DOCX · Photo · Hindi
                  </span>
                </div>
                <h1 className="bg-gradient-to-r from-foreground via-foreground to-amber-700 bg-clip-text text-2xl font-semibold tracking-tight text-transparent sm:text-3xl dark:to-amber-300">
                  Know what you&apos;re signing before it locks you in.
                </h1>
                <p className="max-w-2xl text-sm text-muted-foreground leading-relaxed">
                  Built for founders: understand real contract risks in minutes ranked by{" "}
                  <span className="font-semibold text-amber-700 dark:text-amber-300">
                    ₹ exposure
                  </span>
                  , catch contradictions before you sign, copy vendor pushback wording, and know
                  when to{" "}
                  <span className="font-semibold text-rose-700 dark:text-rose-300">
                    &ldquo;Get a lawyer&rdquo;
                  </span>
                  .
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 self-start sm:flex-col sm:items-end">
                {alertCount > 0 ? (
                  <button
                    className="flex shrink-0 items-center gap-2.5 rounded-xl border border-amber-500/45 bg-amber-500/15 px-3.5 py-2.5 text-left shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:bg-amber-500/20"
                    onClick={() => setShowClosingSoon(true)}
                    type="button"
                  >
                    <span className="relative flex size-2.5 shrink-0">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-500 opacity-75" />
                      <span className="relative inline-flex size-2.5 rounded-full bg-amber-500" />
                    </span>
                    <div>
                      <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                        {alertCount} notice alert{alertCount === 1 ? "" : "s"}
                      </p>
                      <p className="text-[11px] text-amber-800/90 dark:text-amber-300/90">
                        Open Notice Radar →
                      </p>
                    </div>
                  </button>
                ) : null}

                <button
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 via-indigo-600 to-amber-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
                  onClick={() => setHomeTab("features")}
                  type="button"
                >
                  <SparklesIcon className="size-3.5" />
                  <span>Try 3 Creative Features</span>
                  <span className="rounded-full bg-amber-300 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-slate-950">
                    NEW
                  </span>
                  <ArrowRightIcon className="size-3.5" />
                </button>
              </div>
            </div>

            {/* Quick scenario & photo row */}
            <div className="relative mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {WORKFLOW_CARDS.map((card) => {
                const Icon = card.icon;
                return (
                  <button
                    className={cn(
                      "group flex items-start gap-3 rounded-xl border p-3.5 text-left transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm",
                      card.accentClass,
                    )}
                    key={card.id}
                    onClick={() => void sendQuickPrompt(card.prompt)}
                    type="button"
                  >
                    <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border bg-card text-foreground shadow-2xs transition-transform duration-200 group-hover:scale-105">
                      <Icon className="size-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-foreground">{card.title}</span>
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                            card.badgeClass,
                          )}
                        >
                          {card.badge}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground leading-snug">
                        {card.subtitle}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Colorful 1-click quick action buttons */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Quick Actions:
            </span>
            {QUICK_ACTION_BUTTONS.map((btn) => (
              <button
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium shadow-2xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm active:scale-[0.98]",
                  btn.toneClass,
                )}
                key={btn.id}
                onClick={() => void sendQuickPrompt(btn.prompt)}
                type="button"
              >
                <span>{btn.label}</span>
                <ArrowRightIcon className="size-3 opacity-75" />
              </button>
            ))}
          </div>

          {/* Primary Tab Switcher: Contract Portfolio vs Try New Features */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card/70 p-1.5 shadow-2xs">
            <div className="flex flex-1 flex-wrap gap-1.5" role="tablist">
              <button
                aria-selected={homeTab === "features"}
                className={cn(
                  "inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition-all duration-200 sm:flex-none sm:text-sm",
                  homeTab === "features"
                    ? "bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-sm"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
                onClick={() => setHomeTab("features")}
                role="tab"
                type="button"
              >
                <SparklesIcon className="size-4" />
                <span>Try New Features</span>
                <span className="rounded-full bg-amber-400 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-slate-950">
                  NEW
                </span>
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[10px] font-bold",
                    homeTab === "features"
                      ? "bg-white/20 text-white"
                      : "bg-violet-500/15 text-violet-700 dark:text-violet-300",
                  )}
                >
                  3 Creative Ideas
                </span>
              </button>

              <button
                aria-selected={homeTab === "portfolio"}
                className={cn(
                  "inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition-all duration-200 sm:flex-none sm:text-sm",
                  homeTab === "portfolio"
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
                onClick={() => setHomeTab("portfolio")}
                role="tab"
                type="button"
              >
                <FileSearchIcon className="size-4" />
                <span>Contract Portfolio</span>
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums",
                    homeTab === "portfolio"
                      ? "bg-background/20 text-primary-foreground"
                      : "bg-secondary text-secondary-foreground",
                  )}
                >
                  {portfolio.length}
                </span>
              </button>
            </div>

            <span className="hidden px-2 text-[11px] text-muted-foreground md:inline">
              {homeTab === "features"
                ? "Click any card to run a live demo turn"
                : "Tap a contract or attach a file/photo below"}
            </span>
          </div>

          {homeTab === "features" ? (
            <section className="animate-fade-up space-y-4" key="features-tab">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-violet-500/25 bg-violet-500/[0.06] px-4 py-3">
                <div>
                  <h2 className="text-sm font-semibold tracking-tight text-foreground">
                    3 Signature Workflows Built Beyond Basic Clause Summary
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Each workflow runs deterministically with grounded tools, exact quotes, and
                    human-in-the-loop safety.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-violet-500/15 px-2.5 py-1 text-[11px] font-semibold text-violet-800 dark:text-violet-300">
                  <SparklesIcon className="size-3" />
                  1-Click Live Demos
                </span>
              </div>

              <div className="grid grid-cols-1 gap-4">
                {CREATIVE_FEATURES.map((feature) => {
                  const Icon = feature.icon;
                  return (
                    <div
                      className={cn(
                        "group rounded-2xl border p-5 shadow-xs transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md",
                        feature.gradientClass,
                      )}
                      key={feature.id}
                    >
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                        <div className="flex items-start gap-3.5">
                          <div
                            className={cn(
                              "flex size-11 shrink-0 items-center justify-center rounded-xl transition-transform duration-300 group-hover:scale-105",
                              feature.iconBgClass,
                            )}
                          >
                            <Icon className="size-5" />
                          </div>
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={cn(
                                  "inline-block rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide",
                                  feature.tagClass,
                                )}
                              >
                                {feature.tag}
                              </span>
                              <span className="rounded-full bg-gradient-to-r from-amber-400 to-orange-400 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-slate-950 shadow-2xs">
                                NEW FEATURE
                              </span>
                            </div>
                            <h3 className="text-base font-semibold tracking-tight text-foreground">
                              {feature.title}
                            </h3>
                            <p className="text-xs font-medium text-foreground/85">
                              {feature.tagline}
                            </p>
                            <p className="max-w-2xl text-xs text-muted-foreground leading-relaxed">
                              {feature.whatItDoes}
                            </p>

                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {feature.highlights.map((chip) => (
                                <span
                                  className={cn(
                                    "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium",
                                    chip.tone === "emerald"
                                      ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300"
                                      : chip.tone === "amber"
                                        ? "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                                        : chip.tone === "rose"
                                          ? "bg-rose-500/15 text-rose-800 dark:text-rose-300"
                                          : "bg-sky-500/15 text-sky-800 dark:text-sky-300",
                                  )}
                                  key={chip.label}
                                >
                                  <CheckCircle2Icon className="size-3" />
                                  {chip.label}
                                </span>
                              ))}
                            </div>
                          </div>
                        </div>

                        <div className="flex shrink-0 flex-wrap gap-2 sm:flex-col sm:items-end">
                          <button
                            className={cn(
                              "inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold shadow-xs transition-all duration-200 hover:shadow-sm active:scale-[0.98]",
                              feature.buttonClass,
                            )}
                            onClick={() => void sendQuickPrompt(feature.primaryPrompt)}
                            type="button"
                          >
                            <span>{feature.primaryActionLabel}</span>
                            <ArrowRightIcon className="size-3.5" />
                          </button>

                          {feature.secondaryActionLabel && feature.secondaryPrompt ? (
                            <button
                              className="inline-flex items-center gap-1 rounded-xl border bg-background/80 px-3 py-1.5 text-xs font-medium text-foreground transition hover:bg-accent"
                              onClick={() => void sendQuickPrompt(feature.secondaryPrompt!)}
                              type="button"
                            >
                              <span>{feature.secondaryActionLabel}</span>
                              <ArrowRightIcon className="size-3" />
                            </button>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ) : (
            /* Contract Inbox / Seeded Portfolio */
            <section className="animate-fade-up space-y-3" key="portfolio-tab">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold tracking-tight">
                    Seeded Contracts &amp; Inbox ({portfolio.length})
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Tap any contract to review clauses, money at stake, or lawyer escalation.
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { key: "all", label: `All (${portfolio.length})` },
                      {
                        key: "signed",
                        label: `Signed (${portfolio.filter((c) => c.status !== "to_sign").length})`,
                      },
                      {
                        key: "to_sign",
                        label: `To Sign (${portfolio.filter((c) => c.status === "to_sign").length})`,
                      },
                      {
                        key: "lawyer",
                        label: `Lawyer (${portfolio.filter((c) => c.lawyerNeeded).length})`,
                      },
                    ] as const
                  ).map((tab) => (
                    <button
                      className={cn(
                        "rounded-full border px-2.5 py-1 text-xs font-medium transition-all duration-150",
                        portfolioFilter === tab.key
                          ? "border-primary bg-primary text-primary-foreground shadow-2xs"
                          : "bg-card text-muted-foreground hover:bg-accent hover:text-foreground",
                      )}
                      key={tab.key}
                      onClick={() => setPortfolioFilter(tab.key)}
                      type="button"
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {closingSoonError ? (
                <p className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
                  {closingSoonError}
                </p>
              ) : !closingSoonData ? (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {Array.from({ length: 4 }).map((_, idx) => (
                    <div
                      className="h-24 animate-pulse rounded-xl border bg-card/70"
                      key={idx}
                    />
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {filteredPortfolio.map((item) => {
                    const exposure = exposureBadgeFor(item);
                    const ribbonClass =
                      item.status === "signed_disputed"
                        ? "border-l-4 border-l-rose-500 hover:border-rose-500/50"
                        : item.status === "to_sign"
                          ? "border-l-4 border-l-amber-500 hover:border-amber-500/50"
                          : item.lawyerNeeded
                            ? "border-l-4 border-l-orange-500 hover:border-orange-500/50"
                            : "border-l-4 border-l-emerald-500 hover:border-emerald-500/50";
                    return (
                      <div
                        className={cn(
                          "group flex cursor-pointer flex-col justify-between rounded-xl border bg-card p-3.5 text-left shadow-2xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md",
                          ribbonClass,
                        )}
                        key={item.id}
                        onClick={() => void sendQuickPrompt(buildContractPrompt(item))}
                      >
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <span className="text-sm font-semibold text-foreground">{item.name}</span>
                            <div className="flex items-center gap-1">
                              <span
                                className={cn(
                                  "rounded-full px-2 py-0.5 text-[10px] font-medium",
                                  item.status === "signed_disputed"
                                    ? "bg-rose-500/15 text-rose-800 dark:text-rose-300"
                                    : item.status === "to_sign"
                                      ? "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                                      : "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300",
                                )}
                              >
                                {statusPillLabel(item.status)}
                              </span>
                              {item.lawyerNeeded ? (
                                <span className="inline-flex items-center gap-0.5 rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-medium text-rose-700 dark:text-rose-300">
                                  <ShieldAlertIcon className="size-2.5" />
                                  Lawyer
                                </span>
                              ) : null}
                            </div>
                          </div>

                          <p className="text-[11px] font-medium text-muted-foreground">
                            {item.category}
                            {exposure ? (
                              <span className="ml-1.5 rounded bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-foreground">
                                {exposure}
                              </span>
                            ) : null}
                          </p>

                          <p className="line-clamp-2 text-xs text-muted-foreground leading-relaxed">
                            {item.lawyerTriggerSummary ?? item.notes}
                          </p>
                        </div>

                        <div className="mt-2.5 flex items-center justify-between gap-2 border-t pt-2 text-[11px] font-medium text-muted-foreground transition-colors group-hover:text-foreground">
                          <span className="truncate">{item.clauseRef}</span>
                          <div className="flex shrink-0 items-center gap-1.5">
                            {item.status === "to_sign" ? (
                              <button
                                className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-800 transition hover:bg-emerald-500/25 dark:text-emerald-300"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  void signContractFromPortfolio(item);
                                }}
                                type="button"
                              >
                                <CheckCircle2Icon className="size-3" />
                                Sign
                              </button>
                            ) : null}
                            <span className="inline-flex shrink-0 items-center gap-1 transition-transform duration-200 group-hover:translate-x-0.5">
                              Review <ArrowRightIcon className="size-3" />
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          <div className="fixed bottom-0 left-1/2 z-20 w-full max-w-3xl -translate-x-1/2 bg-gradient-to-t from-background via-background/95 to-transparent px-4 pt-4 pb-4 sm:px-6">
            {composer}
          </div>
        </div>
      )}
    </main>
  );
}

function ComposerAction({
  hasInputText,
  canCancel,
  isResuming,
  onCancel,
}: {
  readonly hasInputText: boolean;
  readonly canCancel: boolean;
  readonly isResuming: boolean;
  readonly onCancel: () => void;
}) {
  const attachments = usePromptInputAttachments();
  const canSubmit = hasInputText || attachments.files.length > 0;

  if (!canCancel || canSubmit) {
    return <PromptInputSubmit disabled={isResuming} />;
  }

  return (
    <PromptInputButton
      aria-label="Stop"
      className="absolute right-2.5 bottom-2.5"
      onClick={onCancel}
      variant="outline"
    >
      <SquareIcon className="size-3 fill-current" />
    </PromptInputButton>
  );
}

function ErrorMessage({ message }: { readonly message: string }) {
  return (
    <Message className="max-w-full" from="assistant">
      <MessageContent>
        <div
          className="flex w-full items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-3.5 py-2.5 text-sm"
          role="alert"
        >
          <AlertCircleIcon className="mt-0.5 size-4 shrink-0 text-destructive" />
          <div>
            <p className="font-medium">Request failed</p>
            <p className="mt-0.5 text-muted-foreground">{message}</p>
          </div>
        </div>
      </MessageContent>
    </Message>
  );
}

function ChatHeader({
  alertCount,
  canStartNewChat,
  isDark,
  onOpenNewFeatures,
  onToggleClosingSoon,
  onToggleTheme,
  radarOpen,
  showBackToDashboard,
  showingFeaturesTab,
}: {
  readonly alertCount: number;
  readonly canStartNewChat: boolean;
  readonly isDark: boolean;
  readonly onOpenNewFeatures?: () => void;
  readonly onToggleClosingSoon: () => void;
  readonly onToggleTheme: () => void;
  readonly radarOpen: boolean;
  readonly showBackToDashboard: boolean;
  readonly showingFeaturesTab: boolean;
}) {
  return (
    <header className="fixed top-0 right-0 left-0 z-30 h-14 border-b bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex h-full w-full max-w-4xl items-center justify-between gap-2 px-4 sm:px-6">
        <div className="flex items-center gap-2">
          {showBackToDashboard ? (
            <Button
              aria-label="Back to Dashboard"
              onClick={() => window.location.assign("/")}
              size="sm"
              type="button"
              variant="outline"
            >
              <ArrowLeftIcon className="size-3.5" />
              <span className="text-xs sm:text-sm">Dashboard</span>
            </Button>
          ) : (
            <div className="flex size-8 items-center justify-center rounded-lg bg-gradient-to-br from-violet-600 via-indigo-600 to-amber-500 text-white shadow-xs">
              <ScaleIcon className="size-4" />
            </div>
          )}
          <div className="flex items-baseline gap-2">
            <span className="text-sm font-semibold tracking-tight">{AGENT_NAME}</span>
            <span className="hidden rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-800 sm:inline-block dark:text-amber-300">
              Not legal advice
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {onOpenNewFeatures ? (
            <Button
              aria-label="Try New Features"
              className={cn(
                "transition-all duration-200",
                showingFeaturesTab
                  ? "bg-gradient-to-r from-violet-600 to-indigo-600 text-white hover:from-violet-700 hover:to-indigo-700"
                  : "border-violet-500/35 text-violet-700 hover:bg-violet-500/10 dark:text-violet-300",
              )}
              onClick={onOpenNewFeatures}
              size="sm"
              type="button"
              variant={showingFeaturesTab ? "default" : "outline"}
            >
              <SparklesIcon className="size-3.5" />
              <span className="hidden text-xs sm:inline sm:text-sm">Try New Features</span>
              <span className="rounded-full bg-amber-400 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-slate-950">
                NEW
              </span>
            </Button>
          ) : null}
          <Button asChild size="sm" variant="outline">
            <Link href="/agreements">
              <FolderKanbanIcon className="size-3.5" />
              <span className="text-xs sm:text-sm">Agreements</span>
            </Link>
          </Button>
          <Button
            aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
            className="rounded-xl"
            onClick={onToggleTheme}
            size="icon-sm"
            title={isDark ? "Switch to light mode" : "Switch to dark mode"}
            type="button"
            variant="ghost"
          >
            {isDark ? <SunIcon className="size-4" /> : <MoonIcon className="size-4" />}
          </Button>
          <Button
            aria-label="Toggle Notice Radar"
            className="rounded-xl"
            onClick={onToggleClosingSoon}
            size="sm"
            type="button"
            variant={radarOpen ? "secondary" : "outline"}
          >
            <CalendarClockIcon className="size-3.5" />
            <span className="text-xs sm:text-sm">Notice Radar</span>
            {alertCount > 0 ? (
              <span className="ml-0.5 rounded-full bg-amber-500/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-800 tabular-nums dark:text-amber-300">
                {alertCount}
              </span>
            ) : null}
          </Button>
          {canStartNewChat ? (
            <Button
              aria-label="Start a new review"
              className="rounded-xl"
              onClick={() => window.location.assign("/")}
              size="sm"
              type="button"
              variant="ghost"
            >
              <PlusIcon className="size-4" />
              <span className="hidden text-xs sm:inline sm:text-sm">New review</span>
            </Button>
          ) : null}
        </div>
      </div>
    </header>
  );
}

function ClosingSoonDrawer({
  data,
  error,
  radarToday,
  onAskInChat,
  onChangeToday,
  onClose,
}: {
  readonly data?: ClosingSoonResponse;
  readonly error?: string;
  readonly radarToday: string;
  readonly onAskInChat: (promptText: string) => void;
  readonly onChangeToday: (nextDate: string) => void;
  readonly onClose: () => void;
}) {
  return (
    <>
      <div
        aria-hidden="true"
        className="fixed inset-0 top-14 z-20 bg-black/25 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div className="fixed inset-x-0 top-14 z-30 mx-auto w-full max-w-4xl px-4 pt-2 sm:px-6">
        <div className="rounded-2xl border border-border/80 bg-card/95 p-5 text-sm shadow-2xl ring-1 ring-black/[0.04] backdrop-blur-xl dark:ring-white/[0.06]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-semibold">
              Notice Window Radar {data ? `· as of ${data.today}` : ""}
            </p>
            <p className="text-muted-foreground text-xs">
              Signed contracts checked against a {data?.windowDays ?? 45}-day notice window.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="inline-flex rounded-lg border bg-background p-0.5 text-[11px]">
              <button
                className={cn(
                  "rounded-md px-2 py-1 font-medium transition",
                  radarToday === ""
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
                onClick={() => onChangeToday("")}
                type="button"
              >
                Real Today
              </button>
              <button
                className={cn(
                  "rounded-md px-2 py-1 font-medium transition",
                  radarToday === "2026-10-07"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
                onClick={() => onChangeToday("2026-10-07")}
                type="button"
              >
                Demo: Oct 7, 2026
              </button>
            </div>
            <Button
              onClick={() =>
                onAskInChat(
                  radarToday
                    ? `Assume today is ${radarToday}. Check which signed contracts have notice windows closing soon or missed, and show the next deadlines.`
                    : "Check which signed contracts have notice windows closing soon or already missed, and show the next deadlines.",
                )
              }
              size="sm"
              type="button"
              variant="outline"
            >
              Review in chat
            </Button>
            <Button
              aria-label="Close notice radar"
              onClick={onClose}
              size="icon-sm"
              type="button"
              variant="ghost"
            >
              <XIcon className="size-4" />
            </Button>
          </div>
        </div>

        {error ? (
          <p className="mt-2 text-destructive text-xs">{error}</p>
        ) : !data ? (
          <p className="mt-2 text-muted-foreground text-xs">Loading notice windows…</p>
        ) : (
          <div className="mt-3 space-y-2 text-xs">
            {data.closingSoon.map((item) => (
              <div
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2.5"
                key={item.id}
              >
                <div>
                  <span className="font-semibold text-foreground">{item.name}</span>{" "}
                  <span className="text-muted-foreground">
                    · notice due <span className="font-mono font-medium text-foreground">{item.lastNoticeDate}</span> (
                    <span className="font-semibold text-amber-800 dark:text-amber-300">
                      {item.daysUntilDeadline}d left
                    </span>
                    )
                    {item.annualFeeInr ? ` · ${formatInr(item.annualFeeInr)}/yr` : ""}
                  </span>
                </div>
                <Button
                  onClick={() =>
                    onAskInChat(
                      `Assume today is ${data.today}. Run a Ghost Subscription Check on ${item.name} and ask if we are still using it.`,
                    )
                  }
                  size="sm"
                  type="button"
                  variant="outline"
                >
                  Ghost check
                </Button>
              </div>
            ))}
            {data.missed.map((item) => (
              <div
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-destructive/40 bg-destructive/8 px-3 py-2.5"
                key={item.id}
              >
                <div>
                  <span className="font-semibold text-foreground">{item.name}</span>{" "}
                  <span className="text-muted-foreground">
                    · deadline <span className="font-mono font-medium text-foreground">{item.lastNoticeDate}</span> missed (
                    {item.daysPastDeadline}d ago).
                    {item.nextTermLastNoticeDate ? (
                      <>
                        {" "}
                        Next deadline:{" "}
                        <span className="font-mono font-medium text-foreground">
                          {item.nextTermLastNoticeDate}
                        </span>
                        .
                      </>
                    ) : null}
                  </span>
                </div>
                <Button
                  onClick={() =>
                    onAskInChat(
                      `Assume today is ${data.today}. Check ${item.name} — our current notice deadline was missed; show when the next term renews and next deadline.`,
                    )
                  }
                  size="sm"
                  type="button"
                  variant="outline"
                >
                  Next deadline
                </Button>
              </div>
            ))}
            {data.openLater.map((item) => (
              <div className="rounded-xl border px-3 py-2" key={item.id}>
                <span className="font-medium">{item.name}</span> — notice due{" "}
                <span className="font-mono">{item.lastNoticeDate}</span> ({item.daysUntilDeadline}d left)
              </div>
            ))}
            {data.missingDates.length > 0 ? (
              <p className="rounded-xl border border-dashed px-3 py-2 text-muted-foreground">
                <span className="font-medium text-foreground">Missing dates:</span>{" "}
                {data.missingDates.map((d) => d.name).join(", ")} — attach the signed schedules to
                calculate deadlines.
              </p>
            ) : null}
          </div>
        )}
        </div>
      </div>
    </>
  );
}

function PendingActivity({ activity }: { readonly activity: Activity }) {
  return (
    <Message aria-live="polite" from="assistant">
      <MessageContent>
        <Trace>
          <TraceLine status="running">
            <TraceIcon>
              <BrainIcon />
            </TraceIcon>
            <TraceTitle>{activityLabel(activity)}</TraceTitle>
          </TraceLine>
        </Trace>
      </MessageContent>
    </Message>
  );
}

function activityLabel(activity: Activity): string {
  switch (activity.kind) {
    case "calling":
      return activity.names.join(", ");
    case "waiting-on-tasks":
      return `Waiting on ${activity.tasks.map((task) => task.name).join(", ")}`;
    case "compacting":
      return "Compacting the conversation";
    default:
      return "Reviewing contract";
  }
}

function toErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Unable to cancel the response.";
}
