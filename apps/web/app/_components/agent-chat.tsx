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
import { AlertCircleIcon, BrainIcon, CalendarClockIcon, PlusIcon, SquareIcon, XIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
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
  noticeStatus: string;
  lastNoticeDate: string | null;
  daysUntilDeadline: number | null;
  daysPastDeadline: number | null;
  nextTermLastNoticeDate: string | null;
  annualFeeInr: number | null;
  missingFields: string[];
};

type ClosingSoonResponse = {
  today: string;
  windowDays: number;
  closingSoon: ClosingSoonEntry[];
  missed: ClosingSoonEntry[];
  openLater: ClosingSoonEntry[];
  missingDates: ClosingSoonEntry[];
};

const QUICK_PROMPTS = [
  {
    label: "Closing soon",
    prompt: "Check which signed contracts have notice windows closing soon or already missed.",
  },
  {
    label: "Ghost subscriptions",
    prompt: "Run a ghost subscription check across our active tools and ask if we are still using any that renew soon.",
  },
  {
    label: "PayEase trap check",
    prompt: "Run a Trap Check comparing PayEase v1 and PayEase v2.",
  },
  {
    label: "3-month shutdown",
    prompt: "What if we shut down CloudLedger CRM in 3 months?",
  },
] as const;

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
  const [closingSoonData, setClosingSoonData] = useState<ClosingSoonResponse>();
  const [closingSoonError, setClosingSoonError] = useState<string>();
  const hasSubmittedMessage = useRef(false);

  useEffect(() => {
    let active = true;
    fetch("/api/closing-soon")
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((data: ClosingSoonResponse) => {
        if (active) setClosingSoonData(data);
      })
      .catch((err: unknown) => {
        if (active) {
          setClosingSoonError(err instanceof Error ? err.message : "Failed to load notice check.");
        }
      });
    return () => {
      active = false;
    };
  }, []);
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
  // A turn waiting on a person is open while the store is idle; it still takes steering and Stop.
  const turnOpen = activeTurn(agent.view) !== undefined;
  const isResuming = agent.status === "resuming";
  const isEmpty = agent.messages.length === 0;
  const lastMessage = agent.messages.at(-1);
  const isPendingAssistantShell =
    lastMessage?.role === "assistant" && lastMessage.parts.length === 0;
  const now = activity(agent.view);
  // Show what the agent is doing until its message has something to show, unless it waits on you.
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
  // A session that ended outside eve never settles its requests, so they stay open, yet it
  // accepts no answer. Once the server says so, stop offering them.
  const sessionEnded =
    (endedSessionId !== undefined && endedSessionId === (activeSessionId ?? "")) ||
    (SessionNotActiveError.is(agent.error) && agent.error.code === "session_not_active");
  // Answers are accepted while work runs; the server's settlement closes each request.
  const canRespond = (interactionId: string) =>
    !isResuming && !sessionEnded && interaction(agent.view, interactionId)?.status === "open";
  // A tool call can ask several questions at once, and its message part holds only the latest.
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

  const composer = (
    <PromptInput multiple onSubmit={handleSubmit}>
      <PromptInputAttachments />
      <PromptInputTextarea
        className="pr-20"
        disabled={isResuming}
        onChange={(event) => setHasInputText(event.currentTarget.value.trim().length > 0)}
        placeholder="Paste a clause or attach a PDF, DOCX, EML, or contract photo…"
      />
      <PromptInputAttachButton disabled={isResuming} />
      <ComposerAction
        hasInputText={hasInputText}
        canCancel={turnOpen}
        isResuming={isResuming}
        onCancel={requestCancellation}
      />
    </PromptInput>
  );

  return (
    <main className="flex h-dvh flex-col overflow-hidden bg-background text-foreground">
      {showConversationLayout ? (
        <ChatHeader
          alertCount={alertCount}
          canStartNewChat={activeSessionId !== undefined}
          onToggleClosingSoon={() => setShowClosingSoon((prev) => !prev)}
        />
      ) : null}

      {showClosingSoon ? (
        <ClosingSoonDrawer
          data={closingSoonData}
          error={closingSoonError}
          onAskInChat={() =>
            void sendQuickPrompt(
              "Check which signed contracts have notice windows closing soon or already missed, and show the next deadlines.",
            )
          }
          onClose={() => setShowClosingSoon(false)}
        />
      ) : null}

      {showConversationLayout ? (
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
          <ConversationContent className="mx-auto w-full max-w-3xl gap-6 px-4 pt-20 pb-36 sm:px-6">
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
      ) : null}

      <div
        className={cn(
          "mx-auto w-full px-4 sm:px-6",
          showConversationLayout
            ? "fixed bottom-0 left-1/2 z-20 max-w-3xl -translate-x-1/2 bg-gradient-to-t from-background via-background to-transparent pt-4 pb-6"
            : "flex max-w-xl flex-1 flex-col items-center justify-center gap-8 pb-[10vh]",
        )}
      >
        {showConversationLayout ? null : (
          <div className="flex flex-col items-center gap-3 text-center">
            <h1 className="font-medium text-5xl tracking-tighter">{AGENT_NAME}</h1>
            <p className="max-w-md text-muted-foreground text-sm">
              Plain-English contract review for founders — risks ranked by ₹, notice deadlines, and lawyer escalations.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <Button
                onClick={() => setShowClosingSoon((prev) => !prev)}
                size="sm"
                type="button"
                variant="outline"
              >
                <CalendarClockIcon className="size-3.5" />
                Closing soon{alertCount > 0 ? ` (${alertCount})` : ""}
              </Button>
              {QUICK_PROMPTS.slice(1).map((item) => (
                <Button
                  key={item.label}
                  onClick={() => void sendQuickPrompt(item.prompt)}
                  size="sm"
                  type="button"
                  variant="ghost"
                >
                  {item.label}
                </Button>
              ))}
            </div>
          </div>
        )}
        <div className="w-full">{composer}</div>
      </div>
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
          className="flex w-full items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-sm"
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
  onToggleClosingSoon,
}: {
  readonly alertCount: number;
  readonly canStartNewChat: boolean;
  readonly onToggleClosingSoon: () => void;
}) {
  return (
    <header className="pointer-events-none fixed top-0 right-0 left-0 z-20 h-14">
      <div className="relative mx-auto flex h-full w-full max-w-3xl items-center justify-center bg-background px-24">
        <Button
          aria-label="Check closing notice windows"
          className="pointer-events-auto fixed top-3 left-6"
          onClick={onToggleClosingSoon}
          size="sm"
          type="button"
          variant="ghost"
        >
          <CalendarClockIcon className="size-4" />
          <span className="hidden font-normal text-sm sm:inline">
            Closing soon{alertCount > 0 ? ` (${alertCount})` : ""}
          </span>
        </Button>
        <span className="truncate text-muted-foreground text-sm">{AGENT_NAME}</span>
        {canStartNewChat ? (
          <Button
            aria-label="Start a new chat"
            className="pointer-events-auto fixed top-3 right-6 pr-4"
            onClick={() => window.location.assign("/s")}
            size="sm"
            type="button"
            variant="ghost"
          >
            <PlusIcon className="size-4" />
            <span className="hidden font-normal text-sm sm:inline">New chat</span>
          </Button>
        ) : null}
      </div>
    </header>
  );
}

function ClosingSoonDrawer({
  data,
  error,
  onAskInChat,
  onClose,
}: {
  readonly data?: ClosingSoonResponse;
  readonly error?: string;
  readonly onAskInChat: () => void;
  readonly onClose: () => void;
}) {
  return (
    <div className="fixed inset-x-0 top-14 z-30 mx-auto w-full max-w-3xl px-4 sm:px-6">
      <div className="rounded-xl border bg-card p-4 text-sm shadow-md">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="font-medium">
              Notice Windows Closing Soon {data ? `(as of ${data.today})` : ""}
            </p>
            <p className="text-muted-foreground text-xs">
              Checks signed contracts within {data?.windowDays ?? 45} days of deadline.
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <Button onClick={onAskInChat} size="sm" type="button" variant="outline">
              Review in chat
            </Button>
            <Button
              aria-label="Close notice check"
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
              <div className="rounded-md border border-amber-500/40 bg-amber-500/5 px-2.5 py-2" key={item.id}>
                <span className="font-medium">{item.name}</span> — notice due{" "}
                <span className="font-medium">{item.lastNoticeDate}</span> ({item.daysUntilDeadline}d left)
              </div>
            ))}
            {data.missed.map((item) => (
              <div className="rounded-md border border-destructive/40 bg-destructive/5 px-2.5 py-2" key={item.id}>
                <span className="font-medium">{item.name}</span> — deadline{" "}
                <span className="font-medium">{item.lastNoticeDate}</span> missed ({item.daysPastDeadline}d ago).
                {item.nextTermLastNoticeDate
                  ? ` Next term notice: ${item.nextTermLastNoticeDate}.`
                  : ""}
              </div>
            ))}
            {data.openLater.map((item) => (
              <div className="rounded-md border px-2.5 py-2" key={item.id}>
                <span className="font-medium">{item.name}</span> — notice due{" "}
                {item.lastNoticeDate} ({item.daysUntilDeadline}d left)
              </div>
            ))}
            {data.missingDates.length > 0 ? (
              <p className="text-muted-foreground">
                Missing dates ({data.missingDates.map((d) => d.name).join(", ")}): ask Aditi for start dates & notice periods.
              </p>
            ) : null}
          </div>
        )}
      </div>
    </div>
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
      return "Thinking";
  }
}

function toErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Unable to cancel the response.";
}
