import { z } from "zod";

export const LivenessResponseSchema = z.object({
  status: z.literal("ok"),
  service: z.string(),
  environment: z.string(),
});

export const DependencyStatusSchema = z.object({
  status: z.enum(["ok", "error"]),
  detail: z.string(),
});

export const ReadinessResponseSchema = z.object({
  status: z.enum(["ready", "degraded"]),
  dependencies: z.record(z.string(), DependencyStatusSchema),
});

export type LivenessResponse = z.infer<typeof LivenessResponseSchema>;
export type ReadinessResponse = z.infer<typeof ReadinessResponseSchema>;
