import { z } from "zod";

export const SkillItemSchema = z.object({
  name: z.string(),
  category: z.string().nullable().optional(),
  proficiency: z.string().nullable().optional(),
  years: z.number().nullable().optional(),
});

export const EducationItemSchema = z.object({
  institution: z.string(),
  degree: z.string().nullable().optional(),
  field_of_study: z.string().nullable().optional(),
  start_year: z.number().nullable().optional(),
  end_year: z.number().nullable().optional(),
});

export const ExperienceItemSchema = z.object({
  company: z.string(),
  title: z.string(),
  location: z.string().nullable().optional(),
  start_date: z.string().nullable().optional(),
  end_date: z.string().nullable().optional(),
  is_current: z.boolean().optional(),
  highlights: z.array(z.string()).optional(),
});

export const ProjectItemSchema = z.object({
  name: z.string(),
  description: z.string().nullable().optional(),
  technologies: z.array(z.string()).optional(),
  url: z.string().nullable().optional(),
});

export const CandidateProfileSchema = z.object({
  id: z.string().uuid(),
  user_id: z.string().uuid(),
  headline: z.string().nullable(),
  summary: z.string().nullable(),
  location: z.string().nullable(),
  years_experience: z.number().nullable(),
  current_title: z.string().nullable(),
  desired_roles: z.array(z.string()),
  skills: z.array(SkillItemSchema),
  education: z.array(EducationItemSchema),
  experience: z.array(ExperienceItemSchema),
  projects: z.array(ProjectItemSchema),
  achievements: z.array(z.string()),
  links: z.record(z.string(), z.string()),
  created_at: z.string(),
  updated_at: z.string(),
});

export const ResumeSchema = z.object({
  id: z.string().uuid(),
  user_id: z.string().uuid(),
  candidate_id: z.string().uuid(),
  filename: z.string(),
  content_type: z.string(),
  storage_key: z.string(),
  file_size_bytes: z.number(),
  sha256_hash: z.string(),
  raw_text: z.string().nullable(),
  parsed_json: z.record(z.string(), z.unknown()).nullable(),
  parse_status: z.string(),
  parse_error: z.string().nullable(),
  is_primary: z.boolean(),
  created_at: z.string(),
  updated_at: z.string(),
});

export type CandidateProfile = z.infer<typeof CandidateProfileSchema>;
export type ResumeItem = z.infer<typeof ResumeSchema>;
