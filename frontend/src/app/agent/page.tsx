"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bot, Check, MessageSquarePlus, Send, ShieldAlert, Wrench, X } from "lucide-react";
import { z } from "zod";
import { useAuth } from "@/components/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { apiFetch } from "@/lib/api-client";
import {
  AgentChatResponseSchema,
  ConversationSchema,
  MessageSchema,
  PreferenceSchema,
} from "@/lib/schemas/agent";

export default function AgentPage() {
  const { user, isLoading: authLoading } = useAuth();
  const queryClient = useQueryClient();

  const [selectedConvId, setSelectedConvId] = React.useState<string | null>(null);
  const [messageInput, setMessageInput] = React.useState("");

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
    return <main className="mx-auto max-w-6xl p-6 text-sm text-muted-foreground">Loading...</main>;
  }

  if (!user) {
    return (
      <main className="mx-auto flex max-w-lg flex-1 flex-col items-center justify-center gap-4 px-6 py-16 text-center">
        <h1 className="text-xl font-semibold">Sign in required</h1>
        <p className="text-sm text-muted-foreground">
          Sign in to converse with the stateful LangGraph Career Agent and manage preference memory.
        </p>
        <Link href="/login">
          <Button>Sign in</Button>
        </Link>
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
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-6 py-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Conversational AI Career Agent</h1>
          <p className="text-sm text-muted-foreground">
            Stateful LangGraph agent with typed tools, persistent thread checkpoints, and explicit
            vs. inferred preference governance.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          disabled={createConvMutation.isPending}
          onClick={() => createConvMutation.mutate()}
        >
          <MessageSquarePlus className="h-4 w-4" />
          New Session
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-4 lg:col-span-2">
          <Card className="flex flex-1 flex-col">
            <CardHeader className="border-b border-border pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2">
                  <Bot className="h-4 w-4" />
                  Agent Thread
                </CardTitle>
                <div className="flex flex-wrap gap-1.5">
                  {(conversationsQuery.data ?? []).slice(0, 4).map((c) => (
                    <Button
                      key={c.id}
                      size="sm"
                      variant={c.id === activeConvId ? "default" : "outline"}
                      onClick={() => setSelectedConvId(c.id)}
                    >
                      {c.title.slice(0, 18)}
                    </Button>
                  ))}
                </div>
              </div>
            </CardHeader>
            <CardContent className="flex flex-1 flex-col justify-between gap-4 pt-4">
              <div className="min-h-[340px] max-h-[480px] space-y-3 overflow-y-auto pr-1">
                {messagesQuery.data?.length ? (
                  messagesQuery.data.map((msg) => (
                    <div
                      key={msg.id}
                      className={`rounded-lg border p-3 text-sm ${
                        msg.role === "user"
                          ? "ml-8 border-primary/20 bg-secondary"
                          : "mr-8 border-border bg-card"
                      }`}
                    >
                      <div className="mb-1 flex items-center justify-between text-xs text-muted-foreground">
                        <span className="font-semibold uppercase">{msg.role}</span>
                        {msg.latency_ms && <span>{msg.latency_ms.toFixed(0)} ms</span>}
                      </div>
                      <p className="whitespace-pre-wrap">{msg.content}</p>
                      {msg.tool_calls.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {msg.tool_calls.map((tc, idx) => (
                            <Badge key={idx} variant="outline" className="font-mono text-[11px]">
                              <Wrench className="mr-1 h-3 w-3" />
                              {String(tc.name ?? "tool")}
                            </Badge>
                          ))}
                        </div>
                      )}
                    </div>
                  ))
                ) : (
                  <div className="py-12 text-center text-sm text-muted-foreground">
                    Start by asking e.g. &ldquo;Find remote only Python jobs above $130k&rdquo; or
                    &ldquo;Show my candidate profile&rdquo;.
                  </div>
                )}
              </div>

              <form onSubmit={handleSend} className="flex gap-2 border-t border-border pt-3">
                <Input
                  placeholder="Ask CareerOS to search jobs, set constraints, or compare roles..."
                  value={messageInput}
                  onChange={(e) => setMessageInput(e.target.value)}
                />
                <Button type="submit" disabled={sendMessageMutation.isPending}>
                  <Send className="h-4 w-4" />
                  {sendMessageMutation.isPending ? "Running..." : "Send"}
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2">
                <ShieldAlert className="h-4 w-4" />
                Pending Confirmations ({pendingPrefs.length})
              </CardTitle>
              <CardDescription>
                Inferred preferences require explicit user approval before activation.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5 text-sm">
              {pendingPrefs.length ? (
                pendingPrefs.map((pref) => (
                  <div key={pref.id} className="space-y-2 rounded-lg border border-border p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium">{pref.category}</span>
                      <Badge variant="outline">{pref.preference_type}</Badge>
                    </div>
                    <p className="font-mono text-xs text-muted-foreground">
                      {pref.key}: {JSON.stringify(pref.value)}
                    </p>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        className="flex-1"
                        onClick={() => confirmPrefMutation.mutate({ id: pref.id, approved: true })}
                      >
                        <Check className="h-3.5 w-3.5" /> Confirm
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="flex-1"
                        onClick={() => confirmPrefMutation.mutate({ id: pref.id, approved: false })}
                      >
                        <X className="h-3.5 w-3.5" /> Reject
                      </Button>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-xs text-muted-foreground">No pending inferred preferences.</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle>Active Memory ({activePrefs.length})</CardTitle>
              <CardDescription>Hard constraints & soft preferences applied to search.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {activePrefs.length ? (
                activePrefs.map((pref) => (
                  <div
                    key={pref.id}
                    className="flex items-center justify-between rounded border border-border px-2.5 py-1.5"
                  >
                    <div>
                      <span className="font-medium">{pref.category}</span>:{" "}
                      <span className="font-mono">{String(pref.value.val ?? "")}</span>
                    </div>
                    <Badge
                      variant={
                        pref.preference_type === "hard_constraint" ? "default" : "secondary"
                      }
                    >
                      {pref.preference_type === "hard_constraint" ? "Hard" : "Soft"}
                    </Badge>
                  </div>
                ))
              ) : (
                <p className="text-muted-foreground">No active preferences saved yet.</p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </main>
  );
}
