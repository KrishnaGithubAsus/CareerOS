"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  FileText,
  FileUp,
  Save,
  Sparkles,
  UploadCloud,
  UserCheck,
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
import { Textarea } from "@/components/ui/textarea";
import { apiFetch, apiUpload } from "@/lib/api-client";
import {
  CandidateProfileSchema,
  ResumeSchema,
  type CandidateProfile,
} from "@/lib/schemas/candidate";
import { cn, getErrorMessage } from "@/lib/utils";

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
      setSaveMessage("Profile saved and vector embedding updated.");
      onSaved();
    },
  });

  const parsedSkillsPreview = skillsText
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  function removeSkill(skillToRemove: string) {
    const remaining = parsedSkillsPreview.filter(
      (s) => s.toLowerCase() !== skillToRemove.toLowerCase()
    );
    setSkillsText(remaining.join(", "));
  }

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
          <label className="block text-sm font-medium text-foreground" htmlFor="profile-headline">
            Headline
          </label>
          <Input
            id="profile-headline"
            value={headline}
            onChange={(e) => setHeadline(e.target.value)}
            placeholder="Senior Backend & AI Systems Engineer"
          />
        </div>
        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-foreground" htmlFor="profile-title">
            Current title
          </label>
          <Input
            id="profile-title"
            value={currentTitle}
            onChange={(e) => setCurrentTitle(e.target.value)}
            placeholder="Senior Software Engineer"
          />
        </div>
        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-foreground" htmlFor="profile-location">
            Location
          </label>
          <Input
            id="profile-location"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="San Francisco, CA / Remote"
          />
        </div>
        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-foreground" htmlFor="profile-years">
            Years of experience
          </label>
          <Input
            id="profile-years"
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
        <label className="block text-sm font-medium text-foreground" htmlFor="profile-summary">
          Professional summary
        </label>
        <Textarea
          id="profile-summary"
          rows={3}
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          placeholder="Concise overview of your engineering background and domain focus..."
        />
      </div>

      <div className="space-y-2">
        <label className="block text-sm font-medium text-foreground" htmlFor="profile-skills">
          Skills (comma-separated)
        </label>
        <Input
          id="profile-skills"
          value={skillsText}
          onChange={(e) => setSkillsText(e.target.value)}
          placeholder="Python, FastAPI, PostgreSQL, pgvector, TypeScript, Next.js"
        />
        {parsedSkillsPreview.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1" aria-label="Indexed skills preview">
            {parsedSkillsPreview.slice(0, 24).map((skill) => (
              <span
                key={skill}
                className="inline-flex items-center gap-1 rounded-md border border-border bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground"
              >
                {skill}
                <button
                  type="button"
                  aria-label={`Remove ${skill}`}
                  onClick={() => removeSkill(skill)}
                  className="cursor-pointer rounded-xs p-0.5 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <X aria-hidden="true" className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-1.5">
        <label className="block text-sm font-medium text-foreground" htmlFor="profile-roles">
          Desired roles (comma-separated)
        </label>
        <Input
          id="profile-roles"
          value={desiredRolesText}
          onChange={(e) => setDesiredRolesText(e.target.value)}
          placeholder="AI Engineer, Backend Engineer, ML Platform Engineer"
        />
      </div>

      <div className="space-y-1.5">
        <label className="block text-sm font-medium text-foreground" htmlFor="profile-achievements">
          Key achievements (one per line)
        </label>
        <Textarea
          id="profile-achievements"
          rows={3}
          value={achievementsText}
          onChange={(e) => setAchievementsText(e.target.value)}
          placeholder="Reduced search latency by 45% across hybrid retrieval..."
        />
      </div>

      {updateMutation.error && (
        <AlertBanner variant="error">
          {getErrorMessage(updateMutation.error, "Failed to save profile changes.")}
        </AlertBanner>
      )}

      {saveMessage && <AlertBanner variant="success">{saveMessage}</AlertBanner>}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <span className="text-xs text-muted-foreground">
          Saving automatically refreshes your 384-d vector embedding.
        </span>
        <Button type="submit" disabled={updateMutation.isPending}>
          <Save aria-hidden="true" className="h-4 w-4" />
          {updateMutation.isPending ? "Saving changes..." : "Save changes"}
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
      setUploadError(getErrorMessage(err, "Resume upload failed."));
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
      <main className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <Skeleton className="h-20 w-full" />
        <div className="grid gap-6 lg:grid-cols-3">
          <Skeleton className="h-80 w-full" />
          <Skeleton className="h-96 w-full lg:col-span-2" />
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="mx-auto flex w-full max-w-2xl flex-1 items-center px-4 py-16 sm:px-6">
        <EmptyState
          className="w-full"
          icon={UserCheck}
          title="Sign in to manage your Candidate Profile"
          description="Upload PDF or DOCX resumes, inspect extracted skills and experience, and power semantic job matching."
          action={
            <>
              <Link href="/login">
                <Button>Sign in</Button>
              </Link>
              <Link href="/register">
                <Button variant="outline">Create account</Button>
              </Link>
            </>
          }
        />
      </main>
    );
  }

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
      <PageHeader
        title="Candidate Profile & Resumes"
        description="Upload a PDF or DOCX resume to MinIO, extract structured data, and refine the validated profile used for ranking and tailoring."
        actions={
          profileQuery.data && (
            <Badge variant="info" className="tabular-nums">
              {profileQuery.data.skills.length} skills indexed
            </Badge>
          )
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="h-fit lg:col-span-1">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileUp aria-hidden="true" className="h-4 w-4 text-primary" />
              Resume Vault
            </CardTitle>
            <CardDescription>Upload PDF or DOCX files up to 10 MB.</CardDescription>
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
                "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-6 text-center transition-colors focus-within:ring-2 focus-within:ring-ring",
                isDragging
                  ? "border-primary bg-accent/60"
                  : "border-border hover:border-primary/50 hover:bg-secondary/50"
              )}
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-secondary text-primary">
                <UploadCloud aria-hidden="true" className="h-5 w-5" />
              </div>
              <span className="text-sm font-medium text-foreground">
                {uploadMutation.isPending ? "Uploading & parsing..." : "Drop resume or click to browse"}
              </span>
              <span className="text-xs text-muted-foreground">Stored encrypted in MinIO/S3</span>
              <input
                type="file"
                className="sr-only"
                accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                disabled={uploadMutation.isPending}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) uploadMutation.mutate(file);
                }}
              />
            </label>

            {uploadError && <AlertBanner variant="error">{uploadError}</AlertBanner>}
            {applyMutation.error && (
              <AlertBanner variant="error">
                {getErrorMessage(applyMutation.error, "Failed to apply resume data.")}
              </AlertBanner>
            )}
            {applyMessage && <AlertBanner variant="success">{applyMessage}</AlertBanner>}

            <div className="space-y-2.5 border-t border-border pt-4">
              <h4 className="text-xs font-semibold text-muted-foreground">
                Uploaded resumes ({resumesQuery.data?.length ?? 0})
              </h4>
              {resumesQuery.isLoading ? (
                <Skeleton className="h-20 w-full" />
              ) : resumesQuery.error ? (
                <AlertBanner variant="error">
                  {getErrorMessage(resumesQuery.error, "Unable to load resumes.")}
                </AlertBanner>
              ) : resumesQuery.data?.length ? (
                resumesQuery.data.map((res) => (
                  <div
                    key={res.id}
                    className="space-y-2.5 rounded-lg border border-border bg-secondary/30 p-3 text-sm"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-1.5 font-medium text-foreground">
                        <FileText aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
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
                        onClick={() => {
                          setApplyMessage(null);
                          applyMutation.mutate(res.id);
                        }}
                      >
                        <Sparkles aria-hidden="true" className="h-3.5 w-3.5 text-primary" />
                        Apply extracted data
                      </Button>
                    )}
                  </div>
                ))
              ) : (
                <p className="rounded-lg border border-dashed border-border py-6 text-center text-xs text-muted-foreground">
                  No resumes uploaded yet.
                </p>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Structured Candidate Profile</CardTitle>
            <CardDescription>
              Validated fields powering hybrid retrieval, deterministic ranking, and resume tailoring.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {profileQuery.error ? (
              <AlertBanner variant="error">
                {getErrorMessage(profileQuery.error, "Unable to load your candidate profile.")}
              </AlertBanner>
            ) : profileQuery.data ? (
              <ProfileEditorForm
                key={profileQuery.data.updated_at}
                profile={profileQuery.data}
                onSaved={() => {
                  void queryClient.invalidateQueries({ queryKey: ["candidate", "me"] });
                }}
              />
            ) : (
              <div className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-10 w-full" />
                </div>
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-24 w-full" />
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
