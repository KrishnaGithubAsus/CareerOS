import { z } from "zod";

export const JobSchema = z.object({
  id: z.string().uuid(),
  source: z.string(),
  external_id: z.string(),
  title: z.string(),
  company: z.string(),
  location: z.string().nullable(),
  remote_type: z.string(),
  employment_type: z.string(),
  experience_level: z.string(),
  min_years_experience: z.number().nullable(),
  max_years_experience: z.number().nullable(),
  salary_min: z.number().nullable(),
  salary_max: z.number().nullable(),
  salary_currency: z.string(),
  description_clean: z.string(),
  required_skills: z.array(z.string()),
  preferred_skills: z.array(z.string()),
  benefits: z.array(z.string()),
  apply_url: z.string().nullable(),
  posted_at: z.string().nullable(),
  is_active: z.boolean(),
  created_at: z.string(),
  updated_at: z.string(),
});

export const JobListResponseSchema = z.object({
  items: z.array(JobSchema),
  total: z.number(),
  limit: z.number(),
  offset: z.number(),
});

export const SavedJobSchema = z.object({
  id: z.string().uuid(),
  user_id: z.string().uuid(),
  job_id: z.string().uuid(),
  status: z.string(),
  notes: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
  job: JobSchema,
});

export const JobIngestionRunSchema = z.object({
  id: z.string().uuid(),
  source: z.string(),
  status: z.string(),
  items_fetched: z.number(),
  items_created: z.number(),
  items_updated: z.number(),
  items_skipped: z.number(),
  error_message: z.string().nullable(),
  started_at: z.string(),
  finished_at: z.string().nullable(),
});

export type Job = z.infer<typeof JobSchema>;
export type JobListResponse = z.infer<typeof JobListResponseSchema>;
export type SavedJob = z.infer<typeof SavedJobSchema>;
export type JobIngestionRun = z.infer<typeof JobIngestionRunSchema>;
