import { z } from "zod";

export const TailoredSectionDiffSchema = z.object({
  section: z.string(),
  original: z.string(),
  modified: z.string(),
  rationale: z.string(),
  verified_grounded: z.boolean(),
  grounding_warnings: z.array(z.string()),
});

export const TailoredResumeSchema = z.object({
  id: z.string().uuid(),
  user_id: z.string().uuid(),
  resume_id: z.string().uuid().nullable(),
  job_id: z.string().uuid(),
  status: z.string(),
  matched_skills: z.array(z.string()),
  skill_gaps: z.array(z.string()),
  sections_diff: z.array(TailoredSectionDiffSchema),
  tailored_summary: z.string(),
  tailored_markdown: z.string(),
  approval_notes: z.string().nullable(),
  approved_at: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
});

export const EvalRunSchema = z.object({
  id: z.string().uuid(),
  run_name: z.string(),
  retrieval_mode: z.string(),
  k: z.number(),
  metrics: z.record(z.string(), z.unknown()),
  agent_metrics: z.record(z.string(), z.unknown()),
  config: z.record(z.string(), z.unknown()),
  created_at: z.string(),
});

export const EvalComparisonResponseSchema = z.object({
  k: z.number(),
  runs: z.array(EvalRunSchema),
});

export const AgentTelemetrySummarySchema = z.object({
  total_agent_turns: z.number(),
  total_tool_calls: z.number(),
  tool_success_rate: z.number(),
  avg_latency_ms: z.number(),
  total_input_tokens: z.number(),
  total_output_tokens: z.number(),
  total_tokens: z.number(),
  recommendation_constraint_violation_rate: z.number(),
});

export type TailoredResume = z.infer<typeof TailoredResumeSchema>;
export type EvalRun = z.infer<typeof EvalRunSchema>;
export type AgentTelemetrySummary = z.infer<typeof AgentTelemetrySummarySchema>;
