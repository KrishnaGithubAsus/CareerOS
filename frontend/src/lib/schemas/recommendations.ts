import { z } from "zod";
import { JobSchema } from "@/lib/schemas/jobs";

export const ScoreBreakdownSchema = z.object({
  semantic: z.number(),
  skill_overlap: z.number(),
  experience_fit: z.number(),
  soft_preference: z.number(),
  rerank_score: z.number().nullable(),
});

export const RecommendationItemSchema = z.object({
  job: JobSchema,
  rank: z.number(),
  total_score: z.number(),
  score_breakdown: ScoreBreakdownSchema,
  hard_constraints_passed: z.boolean(),
  constraint_violations: z.array(z.string()),
  matched_skills: z.array(z.string()),
  missing_skills: z.array(z.string()),
  explanation: z.string(),
});

export const RecommendationResponseSchema = z.object({
  items: z.array(RecommendationItemSchema),
  total_evaluated: z.number(),
  filtered_out_count: z.number(),
  reranker_used: z.boolean(),
});

export const JobSearchHitSchema = z.object({
  job: JobSchema,
  rank: z.number(),
  score: z.number(),
  keyword_rank: z.number().nullable(),
  vector_rank: z.number().nullable(),
  keyword_score: z.number(),
  vector_score: z.number(),
});

export const JobSearchResponseSchema = z.object({
  mode: z.enum(["keyword", "vector", "hybrid"]),
  query: z.string(),
  total_hits: z.number(),
  hits: z.array(JobSearchHitSchema),
});

export type RecommendationResponse = z.infer<typeof RecommendationResponseSchema>;
export type JobSearchResponse = z.infer<typeof JobSearchResponseSchema>;
