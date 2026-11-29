"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bot,
  Check,
  MessageSquarePlus,
  Send,
  ShieldAlert,
  Sparkles,
  User as UserIcon,
  Wrench,
  X,
} from "lucide-react";
import { z } from "zod";
import { useAuth } from "@/components/auth-provider";
import { AlertBanner } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { apiFetch } from "@/lib/api-client";
import {
  AgentChatResponseSchema,
  ConversationSchema,
  MessageSchema,
  PreferenceSchema,
} from "@/lib/schemas/agent";
import { cn, getErrorMessage } from "@/lib/utils";

const PROMPT_STARTERS = [
  "Find remote only Python jobs above $120k",
  "Show my candidate profile and active preferences",
  "I prefer remote roles if possible",
  "Search senior AI engineer roles",
];

export default function AgentPage() {
  const { user, isLoading: authLoading } = useAuth();
  const queryClient = useQueryClient();

  const [selectedConvId, setSelectedConvId] = React.useState<string | null>(null);
  const [messageInput, setMessageInput] = React.useState("");
  const scrollEndRef = React.useRef<HTMLDivElement | null>(null);

  const conversationsQuery = useQuery({
    queryKey: ["agent", "conversations"],
    queryFn: () => apiFetch("/api/v1/agent/conversations", z.array(ConversationSchema)),
    enabled: Boolean(user),
  });

  const activeConvId = selectedConvId ?? conversationsQuery.data?.[0]?.id ?? null;

  const messagesQuery = useQuery({
    queryKey: ["agent", "messages", activeConvId],
    queryFn: () =>
      apiFetch(`/api/v1/agent/conversations/${activeConvId}/messages`, z.array(MessageSchema)),
    enabled: Boolean(user && activeConvId),
  });

  const preferencesQuery = useQuery({
    queryKey: ["memory", "preferences"],
    queryFn: () => apiFetch("/api/v1/memory/preferences", z.array(PreferenceSchema)),
    enabled: Boolean(user),
  });

  const messageCount = messagesQuery.data?.length ?? 0;
  React.useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "auto" });
  }, [messageCount, activeConvId]);

  const createConvMutation = useMutation({
    mutationFn: () =>
      apiFetch("/api/v1/agent/conversations", ConversationSchema, {
        method: "POST",
        body: JSON.stringify({ title: "Career Discovery Session" }),
      }),
    onSuccess: (conv) => {
      setSelectedConvId(conv.id);
      void queryClient.invalidateQueries({ queryKey: ["agent", "conversations"] });
    },
  });

  const sendMessageMutation = useMutation({
    mutationFn: async (text: string) => {
      let convId = activeConvId;
      if (!convId) {
        const created = await apiFetch("/api/v1/agent/conversations", ConversationSchema, {
          method: "POST",
          body: JSON.stringify({ title: text.slice(0, 50) || "Career Discovery Session" }),
        });
        convId = created.id;
        setSelectedConvId(convId);
      }
      return apiFetch(`/api/v1/agent/conversations/${convId}/messages`, AgentChatResponseSchema, {
        method: "POST",
        body: JSON.stringify({ message: text }),
      });
    },
    onSuccess: (resp) => {
      setMessageInput("");
      setSelectedConvId(resp.conversation_id);
      void queryClient.invalidateQueries({ queryKey: ["agent", "conversations"] });
      void queryClient.invalidateQueries({
        queryKey: ["agent", "messages", resp.conversation_id],
      });
      void queryClient.invalidateQueries({ queryKey: ["memory", "preferences"] });
    },
  });

  const confirmPrefMutation = useMutation({
    mutationFn: ({ id, approved }: { id: string; approved: boolean }) =>
      apiFetch(`/api/v1/memory/preferences/${id}/confirm`, PreferenceSchema, {
        method: "POST",
        body: JSON.stringify({ approved }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["memory", "preferences"] });
    },
  });

  if (authLoading) {
    return (
      <main className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <Skeleton className="h-20 w-full" />
        <div className="grid gap-6 lg:grid-cols-3">
          <Skeleton className="h-96 w-full lg:col-span-2" />
          <Skeleton className="h-96 w-full" />
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="mx-auto flex w-full max-w-2xl flex-1 items-center px-4 py-16 sm:px-6">
        <EmptyState
          className="w-full"
          icon={Bot}
          title="Sign in to consult Career Agent"
          description="Chat with the stateful LangGraph agent, inspect executed search tools, and confirm explicit vs. inferred preferences."
          action={
            <Link href="/login">
              <Button>Sign in</Button>
            </Link>
          }
        />
      </main>
    );
  }

  const activePrefs = (preferencesQuery.data ?? []).filter((p) => p.status === "active");
  const pendingPrefs = (preferencesQuery.data ?? []).filter(
    (p) => p.status === "pending_confirmation"
  );

  function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!messageInput.trim() || sendMessageMutation.isPending) return;
    sendMessageMutation.mutate(messageInput.trim());
  }

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
      <PageHeader
        title="Career Agent"
        description="Stateful LangGraph copilot with typed retrieval tools, durable checkpoints, and explicit vs. inferred preference governance."
        actions={
          <Button
            variant="outline"
            disabled={createConvMutation.isPending}
            onClick={() => createConvMutation.mutate()}
          >
            <MessageSquarePlus aria-hidden="true" className="h-4 w-4" />
            {createConvMutation.isPending ? "Creating..." : "New session"}
          </Button>
        }
      />

      {createConvMutation.error && (
        <AlertBanner variant="error">
          {getErrorMessage(createConvMutation.error, "Unable to create a new conversation session.")}
        </AlertBanner>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <section aria-label="Agent conversation" className="flex flex-col gap-4 lg:col-span-2">
          <Card className="flex flex-1 flex-col overflow-hidden">
            <CardHeader className="border-b border-border bg-secondary/35 pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                  <Bot aria-hidden="true" className="h-4 w-4 text-primary" />
                  Conversation Thread
                </CardTitle>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Recent sessions">
                  {(conversationsQuery.data ?? []).slice(0, 4).map((c) => {
                    const isSelected = c.id === activeConvId;
                    return (
                      <Button
                        key={c.id}
                        size="sm"
                        aria-pressed={isSelected}
                        variant={isSelected ? "default" : "outline"}
                        onClick={() => setSelectedConvId(c.id)}
                      >
                        {c.title.slice(0, 20)}
                      </Button>
                    );
                  })}
                </div>
              </div>
            </CardHeader>

            <CardContent className="flex flex-1 flex-col justify-between gap-4 pt-4">
              {messagesQuery.error && (
                <AlertBanner variant="error">
                  {getErrorMessage(messagesQuery.error, "Unable to load messages.")}
                </AlertBanner>
              )}

              <div className="min-h-[360px] max-h-[520px] space-y-4 overflow-y-auto pr-1">
                {messagesQuery.isLoading ? (
                  <div className="space-y-3">
                    <Skeleton className="h-16 w-3/4" />
                    <Skeleton className="ml-auto h-14 w-2/3" />
                    <Skeleton className="h-20 w-4/5" />
                  </div>
                ) : messagesQuery.data?.length ? (
                  messagesQuery.data.map((msg) => {
                    const isUser = msg.role === "user";
                    return (
                      <div
                        key={msg.id}
                        className={cn(
                          "animate-panel-enter flex gap-3",
                          isUser ? "justify-end" : "justify-start"
                        )}
                      >
                        {!isUser && (
                          <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-primary/25 bg-accent text-primary">
                            <Bot aria-hidden="true" className="h-3.5 w-3.5" />
                          </div>
                        )}
                        <div
                          className={cn(
                            "max-w-[85%] rounded-xl border px-4 py-3 text-sm",
                            isUser
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border bg-secondary/35 text-foreground"
                          )}
                        >
                          <div
                            className={cn(
                              "mb-1 flex items-center justify-between gap-4 text-[11px]",
                              isUser ? "text-blue-100" : "text-muted-foreground"
                            )}
                          >
                            <span className="font-semibold capitalize">{msg.role}</span>
                            {msg.latency_ms && (
                              <span className="tabular-nums font-mono">
                                {msg.latency_ms.toFixed(0)} ms
                              </span>
                            )}
                          </div>
                          <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                          {msg.tool_calls.length > 0 && (
                            <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-border/70 pt-2">
                              {msg.tool_calls.map((tc, idx) => (
                                <Badge key={idx} variant="outline" className="font-mono text-[11px]">
                                  <Wrench aria-hidden="true" className="h-3 w-3 text-primary" />
                                  {String(tc.name ?? "tool")}
                                </Badge>
                              ))}
                            </div>
                          )}
                        </div>
                        {isUser && (
                          <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border bg-secondary text-foreground">
                            <UserIcon aria-hidden="true" className="h-3.5 w-3.5" />
                          </div>
                        )}
                      </div>
                    );
                  })
                ) : (
                  <div className="flex flex-col items-center justify-center gap-4 py-10 text-center">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-secondary text-primary">
                      <Sparkles aria-hidden="true" className="h-5 w-5" />
                    </div>
                    <div className="max-w-md space-y-1">
                      <div className="text-sm font-semibold text-foreground">
                        Start a career search or constraint prompt
                      </div>
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        Select a prompt below or type your own query to execute hybrid job tools and
                        inspect extracted preference rules.
                      </p>
                    </div>
                    <div className="flex max-w-lg flex-wrap justify-center gap-2">
                      {PROMPT_STARTERS.map((prompt) => (
                        <button
                          key={prompt}
                          type="button"
                          disabled={sendMessageMutation.isPending}
                          onClick={() => sendMessageMutation.mutate(prompt)}
                          className="cursor-pointer rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                        >
                          {prompt}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {sendMessageMutation.isPending && (
                  <div className="flex items-center gap-2.5 text-xs text-muted-foreground">
                    <div className="flex h-7 w-7 items-center justify-center rounded-md border border-border bg-secondary text-primary">
                      <Bot aria-hidden="true" className="h-3.5 w-3.5 animate-pulse" />
                    </div>
                    <span>Running LangGraph tools and reasoning...</span>
                  </div>
                )}
                <div ref={scrollEndRef} />
              </div>

              {sendMessageMutation.error && (
                <AlertBanner variant="error">
                  {getErrorMessage(sendMessageMutation.error, "Unable to send message.")}
                </AlertBanner>
              )}

              <form onSubmit={handleSend} className="flex gap-2 border-t border-border pt-3">
                <Input
                  aria-label="Message Career Agent"
                  placeholder="Ask CareerOS to search roles, set constraints, or compare matches..."
                  value={messageInput}
                  onChange={(e) => setMessageInput(e.target.value)}
                />
                <Button type="submit" disabled={sendMessageMutation.isPending || !messageInput.trim()}>
                  <Send aria-hidden="true" className="h-4 w-4" />
                  {sendMessageMutation.isPending ? "Running..." : "Send"}
                </Button>
              </form>
            </CardContent>
          </Card>
        </section>

        <aside aria-label="Preference memory" className="space-y-4">
          {confirmPrefMutation.error && (
            <AlertBanner variant="error">
              {getErrorMessage(confirmPrefMutation.error, "Unable to update preference.")}
            </AlertBanner>
          )}

          <Card className={cn(pendingPrefs.length > 0 && "border-amber-500/40")}>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <ShieldAlert aria-hidden="true" className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                Pending Confirmations ({pendingPrefs.length})
              </CardTitle>
              <CardDescription className="text-xs">
                Inferred preferences require explicit confirmation before activating.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5 text-sm">
              {preferencesQuery.isLoading ? (
                <Skeleton className="h-20 w-full" />
              ) : pendingPrefs.length ? (
                pendingPrefs.map((pref) => (
                  <div
                    key={pref.id}
                    className="space-y-2.5 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold capitalize text-foreground">
                        {pref.category}
                      </span>
                      <Badge variant="warning">{pref.preference_type}</Badge>
                    </div>
                    <p className="font-mono text-xs text-muted-foreground">
                      {pref.key}: {JSON.stringify(pref.value)}
                    </p>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="success"
                        className="flex-1"
                        disabled={confirmPrefMutation.isPending}
                        onClick={() => confirmPrefMutation.mutate({ id: pref.id, approved: true })}
                      >
                        <Check aria-hidden="true" className="h-3.5 w-3.5" /> Confirm
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="flex-1"
                        disabled={confirmPrefMutation.isPending}
                        onClick={() => confirmPrefMutation.mutate({ id: pref.id, approved: false })}
                      >
                        <X aria-hidden="true" className="h-3.5 w-3.5" /> Reject
                      </Button>
                    </div>
                  </div>
                ))
              ) : (
                <p className="rounded-lg border border-dashed border-border py-5 text-center text-xs text-muted-foreground">
                  No pending inferred preferences.
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold">
                Active Memory ({activePrefs.length})
              </CardTitle>
              <CardDescription className="text-xs">
                Hard constraints and soft preferences applied to search.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {preferencesQuery.isLoading ? (
                <Skeleton className="h-20 w-full" />
              ) : activePrefs.length ? (
                activePrefs.map((pref) => (
                  <div
                    key={pref.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-border bg-secondary/35 px-3 py-2"
                  >
                    <div className="min-w-0 truncate">
                      <span className="font-semibold capitalize text-foreground">
                        {pref.category}
                      </span>
                      :{" "}
                      <span className="font-mono text-muted-foreground">
                        {String(pref.value.val ?? "")}
                      </span>
                    </div>
                    <Badge
                      variant={
                        pref.preference_type === "hard_constraint" ? "info" : "secondary"
                      }
                    >
                      {pref.preference_type === "hard_constraint" ? "Hard" : "Soft"}
                    </Badge>
                  </div>
                ))
              ) : (
                <p className="rounded-lg border border-dashed border-border py-5 text-center text-muted-foreground">
                  No active preferences stored yet.
                </p>
              )}
            </CardContent>
          </Card>
        </aside>
      </div>
    </main>
  );
}
