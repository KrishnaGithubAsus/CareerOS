"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, FileUp, Sparkles } from "lucide-react";
import { z } from "zod";
import { useAuth } from "@/components/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { apiFetch, apiUpload } from "@/lib/api-client";
import {
  CandidateProfileSchema,
  ResumeSchema,
  type CandidateProfile,
} from "@/lib/schemas/candidate";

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
      setSaveMessage("Profile saved.");
      onSaved();
    },
  });

  function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSaveMessage(null);
    const skills = skillsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .map((name) => ({ name }));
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
    <form onSubmit={handleSaveProfile} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label className="text-sm font-medium">Headline</label>
          <Input
            value={headline}
            onChange={(e) => setHeadline(e.target.value)}
            placeholder="Senior Backend & AI Systems Engineer"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-sm font-medium">Current Title</label>
          <Input
            value={currentTitle}
            onChange={(e) => setCurrentTitle(e.target.value)}
            placeholder="Senior Software Engineer"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-sm font-medium">Location</label>
          <Input
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="San Francisco, CA / Remote"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-sm font-medium">Years of Experience</label>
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
        <label className="text-sm font-medium">Professional Summary</label>
        <Textarea
          rows={3}
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          placeholder="Concise summary of your engineering background..."
        />
      </div>

      <div className="space-y-1.5">
        <label className="text-sm font-medium">Skills (comma-separated)</label>
        <Input
          value={skillsText}
          onChange={(e) => setSkillsText(e.target.value)}
          placeholder="Python, FastAPI, PostgreSQL, pgvector, TypeScript, Next.js"
        />
      </div>

      <div className="space-y-1.5">
        <label className="text-sm font-medium">Desired Roles (comma-separated)</label>
        <Input
          value={desiredRolesText}
          onChange={(e) => setDesiredRolesText(e.target.value)}
          placeholder="AI Engineer, Backend Engineer, ML Platform Engineer"
        />
      </div>

      <div className="space-y-1.5">
        <label className="text-sm font-medium">Achievements (one per line)</label>
        <Textarea
          rows={3}
          value={achievementsText}
          onChange={(e) => setAchievementsText(e.target.value)}
          placeholder="Reduced search latency by 45%..."
        />
      </div>

      <div className="flex items-center justify-between pt-2">
        {saveMessage ? (
          <span className="inline-flex items-center gap-1.5 text-sm text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="h-4 w-4" />
            {saveMessage}
          </span>
        ) : (
          <span />
        )}
        <Button type="submit" disabled={updateMutation.isPending}>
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
      setApplyMessage("Parsed resume merged into profile.");
      void queryClient.invalidateQueries({ queryKey: ["candidate", "me"] });
    },
  });

  if (authLoading) {
    return <main className="mx-auto max-w-5xl p-6 text-sm text-muted-foreground">Loading...</main>;
  }

  if (!user) {
    return (
      <main className="mx-auto flex max-w-lg flex-1 flex-col items-center justify-center gap-4 px-6 py-16 text-center">
        <h1 className="text-xl font-semibold">Sign in required</h1>
        <p className="text-sm text-muted-foreground">
          Create an account or sign in to upload resumes and manage your structured candidate profile.
        </p>
        <div className="flex gap-2">
          <Link href="/login">
            <Button>Sign in</Button>
          </Link>
          <Link href="/register">
            <Button variant="outline">Create account</Button>
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-6 py-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Candidate Intelligence & Resumes</h1>
        <p className="text-sm text-muted-foreground">
          Upload a PDF or DOCX resume, inspect structured extraction, and edit your validated profile.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileUp className="h-4 w-4" />
              Resume Upload
            </CardTitle>
            <CardDescription>PDF or DOCX (max 10 MB)</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Input
              type="file"
              accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              disabled={uploadMutation.isPending}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) uploadMutation.mutate(file);
              }}
            />
            {uploadMutation.isPending && (
              <p className="text-xs text-muted-foreground">Uploading and parsing resume...</p>
            )}
            {uploadError && <p className="text-xs text-destructive">{uploadError}</p>}
            {applyMessage && (
              <p className="text-xs text-emerald-600 dark:text-emerald-400">{applyMessage}</p>
            )}

            <div className="space-y-3 pt-2">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Uploaded Resumes
              </h4>
              {resumesQuery.data?.length ? (
                resumesQuery.data.map((res) => (
                  <div
                    key={res.id}
                    className="space-y-2 rounded-lg border border-border p-3 text-sm"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-medium">{res.filename}</span>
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
                        <Sparkles className="h-3.5 w-3.5" />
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

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Structured Candidate Profile</CardTitle>
            <CardDescription>
              Validated fields used by hybrid search, deterministic ranking, and resume tailoring.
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
              <p className="text-sm text-muted-foreground">Loading profile...</p>
            )}
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
