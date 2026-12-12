"use client";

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
  ArrowRightIcon,
  BrainIcon,
  CalendarClockIcon,
  ClockIcon,
  FileDiffIcon,
  FileSearchIcon,
  GhostIcon,
  MoonIcon,
  PanelLeftIcon,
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

const WORKFLOW_CARDS = [
  {
    id: "ghost",
    title: "Ghost Subscription Check",
    subtitle: "Ask \"Still using this?\" before auto-renewal locks in ₹2.4L.",
    icon: GhostIcon,
    badge: "Notice check",
    iconClass:
      "border-amber-500/30 bg-amber-500/12 text-amber-700 dark:text-amber-300",
    badgeClass:
      "bg-amber-500/12 text-amber-800 dark:text-amber-300",
    hoverClass: "hover:border-amber-500/40",
    prompt:
      "Assume today is 2026-10-07. Run a ghost subscription check across our active tools and ask if we are still using any that renew soon.",
  },
  {
    id: "trap",
    title: "PayEase Trap Check",
    subtitle: "Diff v1 vs v2 to reveal Fixed, Ignored & Quietly Changed clauses.",
    icon: FileDiffIcon,
    badge: "Old vs Revised",
    iconClass:
      "border-indigo-500/30 bg-indigo-500/12 text-indigo-700 dark:text-indigo-300",
    badgeClass:
      "bg-indigo-500/12 text-indigo-800 dark:text-indigo-300",
    hoverClass: "hover:border-indigo-500/40",
    prompt: "Run a Trap Check comparing PayEase v1 and PayEase v2.",
  },
  {
    id: "shutdown",
    title: "3-Month Shutdown",
    subtitle: "Last notice date, money payable/lost, data & IP, and unknowns.",
    icon: ClockIcon,
    badge: "Scenario",
    iconClass:
      "border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
    badgeClass:
      "bg-emerald-500/12 text-emerald-800 dark:text-emerald-300",
    hoverClass: "hover:border-emerald-500/40",
    prompt: "Assume today is 2026-10-07. What if we shut down CloudLedger CRM in 3 months?",
  },
  {
    id: "lawyer",
    title: "One-Page Lawyer Pack",
    subtitle: "Clause, page, timeline, ₹ exposure & 3 questions for counsel.",
    icon: ScaleIcon,
    badge: "Escalation",
    iconClass:
      "border-rose-500/30 bg-rose-500/12 text-rose-700 dark:text-rose-300",
    badgeClass:
      "bg-rose-500/12 text-rose-800 dark:text-rose-300",
    hoverClass: "hover:border-rose-500/40",
    prompt: "Generate a one-page Lawyer Pack for Codecraft Studio.",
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
  const [showClosingSoon, setShowClosingSoon] = useState(false);
  const [radarToday, setRadarToday] = useState<string>("");
  const [closingSoonData, setClosingSoonData] = useState<ClosingSoonResponse>();
  const [closingSoonError, setClosingSoonError] = useState<string>();
  const [portfolioFilter, setPortfolioFilter] = useState<PortfolioFilter>("all");
  const [selectedContractId, setSelectedContractId] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isDark, setIsDark] = useState(true);
  const hasSubmittedMessage = useRef(false);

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
  const hasConversationContent = sessionless || !isEmpty || errorMessage !== undefined;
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

    setHasInputText(false);
    setCancellationError(undefined);
    setShowClosingSoon(false);
    hasSubmittedMessage.current = true;
    if (agent.session !== undefined) replaceSessionRoute(agent.session.sessionId);
    const options = turnOpen ? { turnPolicy: "steer" as const } : undefined;

    if (message.files.length === 0) {
      await agent.send(text, options);
      return;
    }

    const parts: MessagePart[] = [];
    if (text.length > 0) {
      parts.push({ text, type: "text" });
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
  const lawyerCount = portfolio.filter((item) => item.lawyerNeeded).length;
  const signedCount = portfolio.filter((item) => item.status === "signed").length;
  const toSignCount = portfolio.filter((item) => item.status === "to_sign").length;
  const disputedCount = portfolio.filter((item) => item.status === "signed_disputed").length;
  const totalExposureInr = portfolio.reduce(
    (sum, item) =>
      sum + (item.disputedAmountInr ?? item.liabilityCapInr ?? item.annualFeeInr ?? 0),
    0,
  );
  const selectedContract = portfolio.find((item) => item.id === selectedContractId) ?? null;
  const filteredPortfolio = portfolio.filter((item) => {
    if (portfolioFilter === "all") return true;
    if (portfolioFilter === "signed") return item.status !== "to_sign";
    if (portfolioFilter === "to_sign") return item.status === "to_sign";
    return item.lawyerNeeded;
  });

  const composer = (
    <div className="space-y-1.5">
      <PromptInput
        className="rounded-2xl border-border/80 bg-card/95 shadow-lg shadow-black/[0.06] ring-1 ring-black/[0.04] backdrop-blur-xl transition-shadow focus-within:shadow-xl focus-within:ring-ring/40 dark:shadow-black/40 dark:ring-white/[0.08]"
        multiple
        onSubmit={handleSubmit}
      >
        <PromptInputAttachments />
        <PromptInputTextarea
          className="min-h-14 pr-22 text-base md:text-sm"
          disabled={isResuming}
          onChange={(event) => setHasInputText(event.currentTarget.value.trim().length > 0)}
          placeholder="Paste a clause, ask about a contract, or attach a PDF / DOCX / EML / photo…"
        />
        <PromptInputAttachButton disabled={isResuming} />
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
    <main className="bg-desk-atmosphere flex h-dvh flex-col overflow-hidden bg-background text-foreground">
      <ChatHeader
        alertCount={alertCount}
        canStartNewChat={showConversationLayout && activeSessionId !== undefined}
        isDark={isDark}
        onToggleClosingSoon={() => setShowClosingSoon((prev) => !prev)}
        onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
        onToggleTheme={toggleTheme}
        radarOpen={showClosingSoon}
        showSidebarToggle={!showConversationLayout}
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
        <div className="flex min-h-0 flex-1 pt-14">
          {/* Mobile sidebar backdrop */}
          {sidebarOpen ? (
            <div
              aria-hidden="true"
              className="fixed inset-0 top-14 z-20 bg-black/50 backdrop-blur-xs lg:hidden"
              onClick={() => setSidebarOpen(false)}
            />
          ) : null}

          {/* Left Contract Portfolio Sidebar */}
          <aside
            className={cn(
              "fixed inset-y-0 top-14 left-0 z-20 flex w-80 flex-col border-r border-border/70 bg-card/85 backdrop-blur-xl transition-transform duration-200 lg:static lg:translate-x-0 lg:bg-card/40",
              sidebarOpen ? "translate-x-0" : "-translate-x-full",
            )}
          >
            <div className="flex items-center justify-between border-b border-border/60 px-4 py-3">
              <div>
                <p className="text-xs font-semibold tracking-wide uppercase text-muted-foreground">
                  Contract Vault
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {portfolio.length} active records
                </p>
              </div>
              <Button
                aria-label="Close sidebar"
                className="lg:hidden"
                onClick={() => setSidebarOpen(false)}
                size="icon-sm"
                type="button"
                variant="ghost"
              >
                <XIcon className="size-4" />
              </Button>
            </div>

            {/* Risk Breakdown Bar */}
            <div className="border-b border-border/60 px-4 py-3">
              <div className="flex items-center justify-between text-[11px] font-medium">
                <span className="text-muted-foreground">Portfolio Health</span>
                <span className="font-mono text-foreground tabular-nums">
                  {closingSoonData ? formatCompactInr(totalExposureInr) : "—"}
                </span>
              </div>
              <div className="mt-2 flex h-2 w-full overflow-hidden rounded-full bg-muted">
                {portfolio.length > 0 ? (
                  <>
                    <div
                      className="bg-emerald-500 transition-all"
                      style={{ width: `${(signedCount / portfolio.length) * 100}%` }}
                      title={`Signed: ${signedCount}`}
                    />
                    <div
                      className="bg-amber-500 transition-all"
                      style={{ width: `${(toSignCount / portfolio.length) * 100}%` }}
                      title={`To Sign: ${toSignCount}`}
                    />
                    <div
                      className="bg-destructive transition-all"
                      style={{ width: `${(disputedCount / portfolio.length) * 100}%` }}
                      title={`Disputed: ${disputedCount}`}
                    />
                  </>
                ) : null}
              </div>
              <div className="mt-2 flex items-center justify-between text-[10px] text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <span className="size-1.5 rounded-full bg-emerald-500" />
                  Signed ({signedCount})
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="size-1.5 rounded-full bg-amber-500" />
                  To sign ({toSignCount})
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="size-1.5 rounded-full bg-destructive" />
                  Disputed ({disputedCount})
                </span>
              </div>
            </div>

            {/* Sidebar Contract List */}
            <div className="flex-1 space-y-1 overflow-y-auto p-2.5">
              {portfolio.map((item) => {
                const exposure = exposureBadgeFor(item);
                const isSelected = selectedContractId === item.id;
                return (
                  <button
                    className={cn(
                      "group flex w-full flex-col gap-1 rounded-xl border px-3 py-2.5 text-left transition",
                      isSelected
                        ? "border-primary/50 bg-primary/10 shadow-xs"
                        : "border-transparent hover:border-border/70 hover:bg-accent/60",
                    )}
                    key={item.id}
                    onClick={() => {
                      setSelectedContractId((prev) => (prev === item.id ? null : item.id));
                      setSidebarOpen(false);
                    }}
                    type="button"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex min-w-0 items-center gap-2">
                        <span
                          className={cn(
                            "size-2 shrink-0 rounded-full",
                            item.status === "signed_disputed"
                              ? "bg-destructive"
                              : item.status === "to_sign"
                                ? "bg-amber-500"
                                : "bg-emerald-500",
                          )}
                        />
                        <span className="truncate text-xs font-semibold text-foreground">
                          {item.name}
                        </span>
                      </span>
                      {item.lawyerNeeded ? (
                        <ShieldAlertIcon className="size-3.5 shrink-0 text-destructive" />
                      ) : null}
                    </div>
                    <div className="flex items-center justify-between gap-2 pl-4 text-[10px] text-muted-foreground">
                      <span className="truncate">{item.category}</span>
                      {exposure ? (
                        <span className="shrink-0 font-mono font-medium text-foreground/85 tabular-nums">
                          {exposure}
                        </span>
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Main Command Stage + Docked Composer */}
          <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
            <div className="flex-1 overflow-y-auto">
              <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-6 sm:px-8">
                {/* Interactive Contract Inspector */}
                {selectedContract ? (
                  <section className="rounded-2xl border border-primary/40 bg-card/95 p-5 shadow-lg ring-1 ring-primary/15 backdrop-blur-md">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[10px] font-semibold tracking-wider uppercase text-primary">
                            Contract Inspector
                          </span>
                          <span className="rounded-full border border-border/70 bg-secondary/70 px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
                            {selectedContract.clauseRef}
                          </span>
                          {exposureBadgeFor(selectedContract) ? (
                            <span className="rounded-full bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                              {exposureBadgeFor(selectedContract)}
                            </span>
                          ) : null}
                        </div>
                        <h2 className="font-serif text-2xl tracking-tight text-foreground">
                          {selectedContract.name}
                        </h2>
                        <p className="text-xs text-muted-foreground">
                          Vendor: <span className="font-medium text-foreground">{selectedContract.vendor}</span> · {selectedContract.category}
                        </p>
                      </div>
                      <Button
                        aria-label="Close inspector"
                        onClick={() => setSelectedContractId(null)}
                        size="icon-sm"
                        type="button"
                        variant="ghost"
                      >
                        <XIcon className="size-4" />
                      </Button>
                    </div>

                    <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                      {selectedContract.notes}
                    </p>

                    {selectedContract.lawyerTriggerSummary ? (
                      <div className="mt-3 flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                        <ShieldAlertIcon className="mt-0.5 size-4 shrink-0" />
                        <span>{selectedContract.lawyerTriggerSummary}</span>
                      </div>
                    ) : null}

                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      <Button
                        className="rounded-xl"
                        onClick={() => void sendQuickPrompt(buildContractPrompt(selectedContract))}
                        size="sm"
                        type="button"
                      >
                        <SparklesIcon className="size-3.5" />
                        Run AI Clause Review
                        <ArrowRightIcon className="size-3.5" />
                      </Button>
                      <Button
                        className="rounded-xl"
                        onClick={() => setSelectedContractId(null)}
                        size="sm"
                        type="button"
                        variant="outline"
                      >
                        Dismiss
                      </Button>
                    </div>
                  </section>
                ) : null}

                {/* Hero section */}
                <section className="relative overflow-hidden rounded-3xl border border-border/80 bg-card/90 p-5 shadow-md ring-1 ring-black/[0.03] backdrop-blur-sm sm:p-7 dark:ring-white/[0.06]">
                  <div className="bg-ledger-dots pointer-events-none absolute inset-0 opacity-60 [mask-image:radial-gradient(ellipse_at_top_right,black,transparent_75%)]" />
                  <div className="relative flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-3">
                      <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/12 px-3 py-1 text-xs font-medium text-amber-800 dark:text-amber-200">
                        <FileSearchIcon className="size-3.5 text-amber-600 dark:text-amber-400" />
                        <span>Founder Contract Desk · Executive Command</span>
                      </div>
                      <h1 className="font-serif text-3xl leading-[1.06] tracking-tight text-foreground sm:text-4xl lg:text-[2.75rem]">
                        Know what you&apos;re signing{" "}
                        <span className="italic text-primary">before it locks you in.</span>
                      </h1>
                      <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
                        Built for Aditi&apos;s edtech team: risks ranked by{" "}
                        <span className="font-medium text-foreground">₹ exposure</span>, exact
                        clause &amp; page quotes, notice-window alerts, and clear{" "}
                        <span className="font-medium text-foreground">
                          &ldquo;Get a lawyer&rdquo;
                        </span>{" "}
                        calls.
                      </p>
                    </div>

                    {alertCount > 0 ? (
                      <button
                        className="group flex shrink-0 items-center gap-3 self-start rounded-2xl border border-amber-500/40 bg-amber-500/12 px-4 py-3 text-left shadow-xs transition hover:border-amber-500/60 hover:bg-amber-500/18"
                        onClick={() => setShowClosingSoon(true)}
                        type="button"
                      >
                        <span className="relative flex size-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-amber-700 dark:text-amber-300">
                          <AlertTriangleIcon className="size-4" />
                          <span className="absolute -top-0.5 -right-0.5 flex size-2.5">
                            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-500 opacity-75" />
                            <span className="relative inline-flex size-2.5 rounded-full bg-amber-500" />
                          </span>
                        </span>
                        <div>
                          <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                            {alertCount} notice alert{alertCount === 1 ? "" : "s"}
                          </p>
                          <p className="text-[11px] font-medium text-amber-700/90 transition group-hover:translate-x-0.5 dark:text-amber-300/80">
                            Open Notice Radar →
                          </p>
                        </div>
                      </button>
                    ) : null}
                  </div>

                  {/* Live Desk Snapshot */}
                  <div className="relative mt-6 grid grid-cols-2 gap-2.5 rounded-2xl border border-border/70 bg-background/60 p-3 sm:grid-cols-4 sm:gap-3 sm:p-3.5">
                    <div className="px-1.5">
                      <p className="text-[11px] font-medium text-muted-foreground">Contracts</p>
                      <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-foreground">
                        {closingSoonData ? portfolio.length : "—"}
                      </p>
                    </div>
                    <div className="border-l border-border/60 pl-3">
                      <p className="text-[11px] font-medium text-muted-foreground">
                        Exposure Tracked
                      </p>
                      <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-foreground">
                        {closingSoonData ? formatCompactInr(totalExposureInr) : "—"}
                      </p>
                    </div>
                    <div className="px-1.5 sm:border-l sm:border-border/60 sm:pl-3">
                      <p className="text-[11px] font-medium text-muted-foreground">Notice Alerts</p>
                      <p
                        className={cn(
                          "mt-0.5 font-mono text-lg font-semibold tabular-nums",
                          alertCount > 0 ? "text-amber-500" : "text-foreground",
                        )}
                      >
                        {closingSoonData ? alertCount : "—"}
                      </p>
                    </div>
                    <div className="border-l border-border/60 pl-3">
                      <p className="text-[11px] font-medium text-muted-foreground">
                        Lawyer Triggers
                      </p>
                      <p
                        className={cn(
                          "mt-0.5 font-mono text-lg font-semibold tabular-nums",
                          lawyerCount > 0 ? "text-destructive" : "text-foreground",
                        )}
                      >
                        {closingSoonData ? lawyerCount : "—"}
                      </p>
                    </div>
                  </div>

                  {/* 4 workflow cards */}
                  <div className="relative mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {WORKFLOW_CARDS.map((card) => {
                      const Icon = card.icon;
                      return (
                        <button
                          className={cn(
                            "group flex items-start gap-3.5 rounded-2xl border border-border/80 bg-background/70 p-4 text-left shadow-2xs transition-all duration-200 hover:-translate-y-0.5 hover:bg-card hover:shadow-md",
                            card.hoverClass,
                          )}
                          key={card.id}
                          onClick={() => void sendQuickPrompt(card.prompt)}
                          type="button"
                        >
                          <div
                            className={cn(
                              "mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl border shadow-2xs transition-transform duration-200 group-hover:scale-105",
                              card.iconClass,
                            )}
                          >
                            <Icon className="size-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-semibold text-foreground">
                                {card.title}
                              </span>
                              <span
                                className={cn(
                                  "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                                  card.badgeClass,
                                )}
                              >
                                {card.badge}
                              </span>
                            </div>
                            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                              {card.subtitle}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* Contract Inbox / Seeded Portfolio */}
                <section className="space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-base font-semibold tracking-tight">
                        Seeded Contracts &amp; Inbox{" "}
                        <span className="font-mono text-sm font-normal text-muted-foreground">
                          ({portfolio.length})
                        </span>
                      </h2>
                      <p className="text-xs text-muted-foreground">
                        Click any contract to inspect details or launch an AI clause review.
                      </p>
                    </div>
                    <div className="inline-flex flex-wrap gap-1 rounded-full border border-border/80 bg-card/80 p-1 shadow-2xs">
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
                            "rounded-full px-3 py-1 text-xs font-medium transition",
                            portfolioFilter === tab.key
                              ? "bg-primary text-primary-foreground shadow-2xs"
                              : "text-muted-foreground hover:bg-accent/70 hover:text-foreground",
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
                    <p className="rounded-xl border border-destructive/30 bg-destructive/5 px-3.5 py-2.5 text-xs text-destructive">
                      {closingSoonError}
                    </p>
                  ) : !closingSoonData ? (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {Array.from({ length: 4 }).map((_, idx) => (
                        <div
                          className="h-28 animate-pulse rounded-2xl border bg-card/70"
                          key={idx}
                        />
                      ))}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {filteredPortfolio.map((item) => {
                        const exposure = exposureBadgeFor(item);
                        return (
                          <button
                            className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-border/80 bg-card/90 p-4 pl-5 text-left shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-foreground/25 hover:shadow-md"
                            key={item.id}
                            onClick={() => void sendQuickPrompt(buildContractPrompt(item))}
                            type="button"
                          >
                            <span
                              aria-hidden="true"
                              className={cn(
                                "absolute top-3 bottom-3 left-0 w-1 rounded-r-full transition-all group-hover:top-2 group-hover:bottom-2",
                                item.status === "signed_disputed"
                                  ? "bg-destructive"
                                  : item.status === "to_sign"
                                    ? "bg-amber-500"
                                    : "bg-emerald-500",
                              )}
                            />

                            <div className="space-y-2">
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <span className="text-sm font-semibold tracking-tight text-foreground">
                                  {item.name}
                                </span>
                                <div className="flex items-center gap-1">
                                  <span
                                    className={cn(
                                      "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                                      item.status === "signed_disputed"
                                        ? "bg-destructive/12 text-destructive"
                                        : item.status === "to_sign"
                                          ? "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                                          : "bg-emerald-500/12 text-emerald-800 dark:text-emerald-300",
                                    )}
                                  >
                                    {statusPillLabel(item.status)}
                                  </span>
                                  {item.lawyerNeeded ? (
                                    <span className="inline-flex items-center gap-0.5 rounded-full bg-destructive/10 px-2 py-0.5 text-[10px] font-semibold text-destructive">
                                      <ShieldAlertIcon className="size-2.5" />
                                      Lawyer
                                    </span>
                                  ) : null}
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                <span className="font-medium text-muted-foreground">
                                  {item.category}
                                </span>
                                {exposure ? (
                                  <span className="rounded-md border border-border/70 bg-secondary/70 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-foreground tabular-nums">
                                    {exposure}
                                  </span>
                                ) : null}
                              </div>

                              <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                                {item.lawyerTriggerSummary ?? item.notes}
                              </p>
                            </div>

                            <div className="mt-3 flex items-center justify-between border-t border-border/60 pt-2.5 text-[11px] font-medium text-muted-foreground transition-colors group-hover:text-foreground">
                              <span className="truncate font-mono text-[10px]">
                                {item.clauseRef}
                              </span>
                              <span className="inline-flex shrink-0 items-center gap-1 font-semibold">
                                Review{" "}
                                <ArrowRightIcon className="size-3 transition-transform duration-200 group-hover:translate-x-0.5" />
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </section>
              </div>
            </div>

            {/* Docked Glass Composer Footer */}
            <div className="shrink-0 border-t border-border/60 bg-background/80 px-4 py-3 backdrop-blur-xl sm:px-8">
              <div className="mx-auto w-full max-w-4xl">{composer}</div>
            </div>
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
  onToggleClosingSoon,
  onToggleSidebar,
  onToggleTheme,
  radarOpen,
  showSidebarToggle,
}: {
  readonly alertCount: number;
  readonly canStartNewChat: boolean;
  readonly isDark: boolean;
  readonly onToggleClosingSoon: () => void;
  readonly onToggleSidebar: () => void;
  readonly onToggleTheme: () => void;
  readonly radarOpen: boolean;
  readonly showSidebarToggle: boolean;
}) {
  return (
    <header className="fixed top-0 right-0 left-0 z-30 h-14 border-b border-border/70 bg-background/80 backdrop-blur-xl">
      <div className="flex h-full w-full items-center justify-between gap-2 px-4 sm:px-6">
        <div className="flex items-center gap-2.5">
          {showSidebarToggle ? (
            <Button
              aria-label="Toggle contract vault sidebar"
              className="rounded-xl lg:hidden"
              onClick={onToggleSidebar}
              size="icon-sm"
              type="button"
              variant="ghost"
            >
              <PanelLeftIcon className="size-4" />
            </Button>
          ) : null}
          <div className="flex size-8 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs ring-1 ring-amber-500/25">
            <ScaleIcon className="size-4" />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold tracking-tight">{AGENT_NAME}</span>
            <span className="hidden items-center gap-1.5 rounded-full border border-border/70 bg-card/80 px-2.5 py-0.5 text-[10px] font-medium text-muted-foreground sm:inline-flex">
              <span className="size-1.5 rounded-full bg-emerald-500" />
              Desk ready · Not legal advice
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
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
              onClick={() => window.location.assign("/s")}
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
