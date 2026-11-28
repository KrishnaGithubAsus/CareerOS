import { z } from "zod";

export const PreferenceSchema = z.object({
  id: z.string().uuid(),
  user_id: z.string().uuid(),
  preference_type: z.string(),
  source: z.string(),
  status: z.string(),
  category: z.string(),
  key: z.string(),
  value: z.record(z.string(), z.unknown()),
  confidence: z.number(),
  reason: z.string().nullable(),
  conversation_id: z.string().uuid().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
});

export const ConversationSchema = z.object({
  id: z.string().uuid(),
  user_id: z.string().uuid(),
  title: z.string(),
  summary: z.string().nullable(),
  langgraph_thread_id: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
});

export const MessageSchema = z.object({
  id: z.string().uuid(),
  conversation_id: z.string().uuid(),
  user_id: z.string().uuid(),
  role: z.string(),
  content: z.string(),
  tool_calls: z.array(z.record(z.string(), z.unknown())),
  tool_call_id: z.string().nullable(),
  tool_name: z.string().nullable(),
  token_usage: z.record(z.string(), z.unknown()),
  latency_ms: z.number().nullable(),
  trace_id: z.string().nullable(),
  created_at: z.string(),
});

export const ToolExecutionSummarySchema = z.object({
  tool_name: z.string(),
  arguments: z.record(z.string(), z.unknown()),
  success: z.boolean(),
  output_preview: z.string(),
});

export const AgentChatResponseSchema = z.object({
  conversation_id: z.string().uuid(),
  user_message: MessageSchema,
  assistant_message: MessageSchema,
  tools_invoked: z.array(ToolExecutionSummarySchema),
  pending_confirmations: z.array(PreferenceSchema),
  latency_ms: z.number(),
  token_usage: z.record(z.string(), z.unknown()),
});

export type PreferenceItem = z.infer<typeof PreferenceSchema>;
export type ConversationItem = z.infer<typeof ConversationSchema>;
export type MessageItem = z.infer<typeof MessageSchema>;
export type AgentChatResponse = z.infer<typeof AgentChatResponseSchema>;
