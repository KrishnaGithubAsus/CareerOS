"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  FileText,
  FileUp,
  Save,
  Sparkles,
  UploadCloud,
  UserCheck,
} from "lucide-react";
import { z } from "zod";
import { useAuth } from "@/components/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { apiFetch, apiUpload } from "@/lib/api-client";
import {
  CandidateProfileSchema,
  ResumeSchema,
  type CandidateProfile,
} from "@/lib/schemas/candidate";
import { cn } from "@/lib/utils";

function ProfileEditorForm({
  profile,
  onSaved,
}: {
  profile: CandidateProfile;
  onSaved: () => void;
}) {
  const [headline, setHeadline] = React.useState(profile.headline ?? "");
  const [currentTitle, setCurrentTitle] = React.useState(profile.current_title ?? "");
  const [location, setLocation] = React.useState(profile.location ?? "");
  const [yearsExp, setYearsExp] = React.useState(
    profile.years_experience !== null ? String(profile.years_experience) : ""
  );
  const [summary, setSummary] = React.useState(profile.summary ?? "");
  const [skillsText, setSkillsText] = React.useState(profile.skills.map((s) => s.name).join(", "));
  const [desiredRolesText, setDesiredRolesText] = React.useState(profile.desired_roles.join(", "));
  const [achievementsText, setAchievementsText] = React.useState(profile.achievements.join("\n"));
  const [saveMessage, setSaveMessage] = React.useState<string | null>(null);

  const updateMutation = useMutation({
    mutationFn: (payload: Partial<CandidateProfile>) =>
      apiFetch("/api/v1/candidates/me", CandidateProfileSchema, {
        method: "PUT",
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      setSaveMessage("Profile saved & vector embedding updated.");
      onSaved();
    },
  });

  const parsedSkillsPreview = skillsText
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSaveMessage(null);
    const skills = parsedSkillsPreview.map((name) => ({ name }));
    const desiredRoles = desiredRolesText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const achievements = achievementsText
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);

    updateMutation.mutate({
      headline: headline || null,
      current_title: currentTitle || null,
      location: location || null,
      years_experience: yearsExp ? Number(yearsExp) : null,
      summary: summary || null,
      desired_roles: desiredRoles,
      skills,
      achievements,
      education: profile.education,
      experience: profile.experience,
      projects: profile.projects,
      links: profile.links,
    });
  }

  return (
    <form onSubmit={handleSaveProfile} className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Headline
          </label>
          <Input
            value={headline}
            onChange={(e) => setHeadline(e.target.value)}
            placeholder="Senior Backend & AI Systems Engineer"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Current Title
          </label>
          <Input
            value={currentTitle}
            onChange={(e) => setCurrentTitle(e.target.value)}
            placeholder="Senior Software Engineer"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Location
          </label>
          <Input
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="San Francisco, CA / Remote"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Years of Experience
          </label>
          <Input
            type="number"
            step="0.5"
            min="0"
            max="70"
            value={yearsExp}
            onChange={(e) => setYearsExp(e.target.value)}
            placeholder="5"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Professional Summary
        </label>
        <Textarea
          rows={3}
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          placeholder="Concise summary of your engineering background..."
        />
      </div>

      <div className="space-y-2">
        <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Skills (comma-separated)
        </label>
        <Input
          value={skillsText}
          onChange={(e) => setSkillsText(e.target.value)}
          placeholder="Python, FastAPI, PostgreSQL, pgvector, TypeScript, Next.js"
        />
        {parsedSkillsPreview.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {parsedSkillsPreview.slice(0, 16).map((skill) => (
              <Badge key={skill} variant="secondary" className="text-[11px]">
                {skill}
              </Badge>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Desired Roles (comma-separated)
        </label>
        <Input
          value={desiredRolesText}
          onChange={(e) => setDesiredRolesText(e.target.value)}
          placeholder="AI Engineer, Backend Engineer, ML Platform Engineer"
        />
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Key Achievements (one per line)
        </label>
        <Textarea
          rows={3}
          value={achievementsText}
          onChange={(e) => setAchievementsText(e.target.value)}
          placeholder="Reduced search latency by 45%..."
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-4">
        {saveMessage ? (
          <span className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="h-4 w-4" />
            {saveMessage}
          </span>
        ) : (
          <span className="text-xs text-muted-foreground">
            Changes automatically refresh your 384-d profile embedding.
          </span>
        )}
        <Button type="submit" variant="gradient" disabled={updateMutation.isPending}>
          <Save className="h-4 w-4" />
          {updateMutation.isPending ? "Saving..." : "Save Profile"}
        </Button>
      </div>
    </form>
  );
}

export default function ProfilePage() {
  const { user, isLoading: authLoading } = useAuth();
  const queryClient = useQueryClient();
  const [uploadError, setUploadError] = React.useState<string | null>(null);
  const [applyMessage, setApplyMessage] = React.useState<string | null>(null);
  const [isDragging, setIsDragging] = React.useState(false);

  const profileQuery = useQuery({
    queryKey: ["candidate", "me"],
    queryFn: () => apiFetch("/api/v1/candidates/me", CandidateProfileSchema),
    enabled: Boolean(user),
  });

  const resumesQuery = useQuery({
    queryKey: ["resumes"],
    queryFn: () => apiFetch("/api/v1/resumes", z.array(ResumeSchema)),
    enabled: Boolean(user),
  });

  const uploadMutation = useMutation({
    mutationFn: (file: File) => {
      const fd = new FormData();
      fd.append("file", file);
      return apiUpload("/api/v1/resumes/upload?parse_sync=true", ResumeSchema, fd);
    },
    onSuccess: () => {
      setUploadError(null);
      void queryClient.invalidateQueries({ queryKey: ["resumes"] });
    },
    onError: (err) => {
      setUploadError(err instanceof Error ? err.message : "Upload failed.");
    },
  });

  const applyMutation = useMutation({
    mutationFn: (resumeId: string) =>
      apiFetch(`/api/v1/resumes/${resumeId}/apply-to-profile`, CandidateProfileSchema, {
        method: "POST",
      }),
    onSuccess: () => {
      setApplyMessage("Extracted resume fields merged into your profile.");
      void queryClient.invalidateQueries({ queryKey: ["candidate", "me"] });
    },
  });

  if (authLoading) {
    return (
      <main className="mx-auto w-full max-w-6xl space-y-4 p-6">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-96 w-full" />
      </main>
    );
  }

  if (!user) {
    return (
      <main className="mx-auto flex max-w-lg flex-1 flex-col items-center justify-center gap-4 px-6 py-16 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent text-primary">
          <UserCheck className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-semibold">Sign in to manage your Candidate Profile</h1>
        <p className="text-sm text-muted-foreground">
          Upload resumes, extract structured skills, and power semantic job matching.
        </p>
        <div className="flex gap-2">
          <Link href="/login">
            <Button variant="gradient">Sign in</Button>
          </Link>
          <Link href="/register">
            <Button variant="outline">Create account</Button>
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-6 py-8">
      <div className="animate-fade-in-up flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Candidate Intelligence & Resumes</h1>
          <p className="text-sm text-muted-foreground">
            Upload a PDF or DOCX resume to MinIO, extract structured data, and edit your validated
            profile.
          </p>
        </div>
        {profileQuery.data && (
          <Badge variant="outline" className="w-fit">
            {profileQuery.data.skills.length} skills indexed
          </Badge>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="animate-fade-in-up lg:col-span-1">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileUp className="h-4 w-4 text-primary" />
              Resume Upload
            </CardTitle>
            <CardDescription>PDF or DOCX up to 10 MB</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const file = e.dataTransfer.files?.[0];
                if (file) uploadMutation.mutate(file);
              }}
              className={cn(
                "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed p-6 text-center transition-all",
                isDragging
                  ? "border-primary bg-accent/80 scale-[1.01]"
                  : "border-border hover:border-primary/50 hover:bg-secondary/40"
              )}
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent text-primary">
                <UploadCloud className="h-5 w-5" />
              </div>
              <div className="text-sm font-medium">
                {uploadMutation.isPending ? "Uploading & parsing..." : "Drop resume or click to browse"}
              </div>
              <div className="text-xs text-muted-foreground">Stored encrypted in MinIO/S3</div>
              <input
                type="file"
                className="hidden"
                accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                disabled={uploadMutation.isPending}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) uploadMutation.mutate(file);
                }}
              />
            </label>

            {uploadError && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-2.5 text-xs text-rose-600 dark:text-rose-400">
                {uploadError}
              </div>
            )}
            {applyMessage && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-xs text-emerald-700 dark:text-emerald-300">
                {applyMessage}
              </div>
            )}

            <div className="space-y-3 pt-1">
              <h4 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Uploaded Resumes ({resumesQuery.data?.length ?? 0})
              </h4>
              {resumesQuery.isLoading ? (
                <Skeleton className="h-20 w-full" />
              ) : resumesQuery.data?.length ? (
                resumesQuery.data.map((res) => (
                  <div
                    key={res.id}
                    className="space-y-2.5 rounded-xl border border-border/80 bg-secondary/30 p-3 text-sm"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 truncate font-medium">
                        <FileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                        <span className="truncate">{res.filename}</span>
                      </span>
                      <Badge variant={res.parse_status === "completed" ? "success" : "secondary"}>
                        {res.parse_status}
                      </Badge>
                    </div>
                    {res.parse_error && (
                      <p className="text-xs text-destructive">{res.parse_error}</p>
                    )}
                    {res.parse_status === "completed" && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="w-full"
                        disabled={applyMutation.isPending}
                        onClick={() => applyMutation.mutate(res.id)}
                      >
                        <Sparkles className="h-3.5 w-3.5 text-primary" />
                        Apply Extracted Data to Profile
                      </Button>
                    )}
                  </div>
                ))
              ) : (
                <p className="text-xs text-muted-foreground">No resumes uploaded yet.</p>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="animate-fade-in-up lg:col-span-2">
          <CardHeader>
            <CardTitle>Structured Candidate Profile</CardTitle>
            <CardDescription>
              Validated fields powering hybrid retrieval, deterministic ranking, and resume
              tailoring.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {profileQuery.data ? (
              <ProfileEditorForm
                key={profileQuery.data.updated_at}
                profile={profileQuery.data}
                onSaved={() => {
                  void queryClient.invalidateQueries({ queryKey: ["candidate", "me"] });
                }}
              />
            ) : (
              <div className="space-y-3">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
