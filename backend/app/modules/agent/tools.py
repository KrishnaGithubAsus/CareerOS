"""Typed LangGraph career tools backed exclusively by validated application services."""

import asyncio
import json
from typing import Any, Literal, cast
from uuid import UUID

from langchain_core.tools import BaseTool, tool
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.modules.candidates.service import CandidateService
from app.modules.jobs.schemas import SaveJobRequest
from app.modules.jobs.service import JobService
from app.modules.memory.schemas import (
    PreferenceCategory,
    PreferenceSource,
    PreferenceType,
    PreferenceUpsertRequest,
)
from app.modules.memory.service import MemoryService
from app.modules.recommendations.constraints import evaluate_hard_constraints
from app.modules.recommendations.schemas import (
    RecommendationRequest,
    ScoringWeights,
)
from app.modules.recommendations.scorer import (
    build_evidence_explanation,
    compute_skill_overlap,
    score_job_for_candidate,
)
from app.modules.recommendations.service import RecommendationService


def _json_err(message: str) -> str:
    return json.dumps({"ok": False, "error": message})


def build_career_tools(
    *,
    session: AsyncSession,
    settings: Settings,
    user_id: UUID,
    conversation_id: UUID,
    db_lock: asyncio.Lock | None = None,
) -> list[BaseTool]:
    """Create user-scoped LangGraph tools wrapping validated domain services."""
    lock = db_lock or asyncio.Lock()
    candidate_svc = CandidateService(session)
    job_svc = JobService(session)
    memory_svc = MemoryService(session)
    rec_svc = RecommendationService(session, settings)

    @tool
    async def search_jobs(
        query: str,
        remote_type: str | None = None,
        min_salary: int | None = None,
        limit: int = 5,
    ) -> str:
        """Search and rank jobs matching a natural-language query and user's saved constraints."""
        try:
            async with lock:
                constraints, soft_prefs = await memory_svc.compile_recommendation_inputs(user_id)
                if remote_type:
                    constraints.remote_policies = [remote_type]
                if min_salary is not None:
                    constraints.min_salary = min_salary

                resp = await rec_svc.recommend(
                    user_id,
                    RecommendationRequest(
                        query=query,
                        constraints=constraints,
                        soft_preferences=soft_prefs,
                        top_k=min(max(limit, 1), 15),
                        use_reranker=True,
                    ),
                    persist_logs=False,
                )
            results = [
                {
                    "job_id": str(item.job.id),
                    "rank": item.rank,
                    "title": item.job.title,
                    "company": item.job.company,
                    "location": item.job.location,
                    "remote_type": item.job.remote_type,
                    "salary_min": item.job.salary_min,
                    "salary_max": item.job.salary_max,
                    "match_score": item.total_score,
                    "matched_skills": item.matched_skills,
                    "missing_skills": item.missing_skills[:5],
                    "explanation": item.explanation,
                }
                for item in resp.items
            ]
            return json.dumps(
                {
                    "ok": True,
                    "total_evaluated": resp.total_evaluated,
                    "filtered_out_count": resp.filtered_out_count,
                    "jobs": results,
                }
            )
        except Exception as exc:
            return _json_err(str(exc))

    @tool
    async def get_job_details(job_id: str) -> str:
        """Retrieve full normalized job details and check hard-constraint compatibility."""
        try:
            async with lock:
                jid = UUID(job_id)
                job = await job_svc.get_job(jid)
                profile = await candidate_svc.get_or_create_profile(user_id)
                constraints, _ = await memory_svc.compile_recommendation_inputs(user_id)
                passed, violations = evaluate_hard_constraints(
                    job, profile.years_experience, constraints
                )
            return json.dumps(
                {
                    "ok": True,
                    "job_id": str(job.id),
                    "title": job.title,
                    "company": job.company,
                    "location": job.location,
                    "remote_type": job.remote_type,
                    "employment_type": job.employment_type,
                    "experience_level": job.experience_level,
                    "salary_min": job.salary_min,
                    "salary_max": job.salary_max,
                    "required_skills": job.required_skills,
                    "description_clean": job.description_clean[:2500],
                    "apply_url": job.apply_url,
                    "hard_constraints_passed": passed,
                    "constraint_violations": violations,
                }
            )
        except Exception as exc:
            return _json_err(str(exc))

    @tool
    async def update_preferences(
        preference_type: str,
        source: str,
        category: str,
        key: str,
        value: str,
        confidence: float = 1.0,
        reason: str = "",
    ) -> str:
        """Store or update a candidate preference or hard constraint.
        Use source='explicit' when the user directly stated it, and source='inferred' when
        tentatively inferred (which remains pending_confirmation until the user confirms).
        """
        try:
            p_type = cast(
                PreferenceType,
                preference_type
                if preference_type in {"hard_constraint", "soft_preference"}
                else "soft_preference",
            )
            p_source = cast(
                PreferenceSource,
                source if source in {"explicit", "inferred"} else "inferred",
            )
            valid_cats = {
                "location", "remote_policy", "salary_min", "employment_type",
                "role", "industry", "company_size", "visa", "excluded_company", "other",
            }
            p_cat = cast(PreferenceCategory, category if category in valid_cats else "other")

            parsed_val: Any = int(value) if value.isdigit() else value
            async with lock:
                pref = await memory_svc.upsert_preference(
                    user_id,
                    PreferenceUpsertRequest(
                        preference_type=p_type,
                        source=p_source,
                        category=p_cat,
                        key=key,
                        value={"val": parsed_val},
                        confidence=confidence,
                        reason=reason or None,
                    ),
                    actor="agent",
                    conversation_id=conversation_id,
                    auto_commit=False,
                )
            return json.dumps(
                {
                    "ok": True,
                    "preference_id": str(pref.id),
                    "status": pref.status,
                    "preference_type": pref.preference_type,
                    "source": pref.source,
                    "category": pref.category,
                    "key": pref.key,
                    "value": pref.value,
                }
            )
        except Exception as exc:
            return _json_err(str(exc))

    @tool
    async def get_candidate_profile() -> str:
        """Retrieve the candidate's profile, saved jobs, and active/pending preferences."""
        try:
            async with lock:
                profile = await candidate_svc.get_or_create_profile(user_id)
                prefs = await memory_svc.list_preferences(user_id)
                saved = await job_svc.list_saved_jobs(user_id)
            return json.dumps(
                {
                    "ok": True,
                    "headline": profile.headline,
                    "current_title": profile.current_title,
                    "location": profile.location,
                    "years_experience": profile.years_experience,
                    "desired_roles": profile.desired_roles,
                    "skills": [s.get("name") for s in profile.skills if s.get("name")],
                    "achievements": profile.achievements[:5],
                    "saved_jobs": [
                        {
                            "job_id": str(s.job_id),
                            "title": s.job.title,
                            "company": s.job.company,
                            "status": s.status,
                        }
                        for s in saved[:10]
                    ],
                    "preferences": [
                        {
                            "id": str(p.id),
                            "type": p.preference_type,
                            "source": p.source,
                            "status": p.status,
                            "category": p.category,
                            "key": p.key,
                            "value": p.value,
                        }
                        for p in prefs
                        if p.status in {"active", "pending_confirmation"}
                    ],
                }
            )
        except Exception as exc:
            return _json_err(str(exc))

    @tool
    async def compare_jobs(job_ids: list[str]) -> str:
        """Compare 2 to 5 jobs side-by-side against the candidate's profile and constraints."""
        try:
            if len(job_ids) < 1:
                return _json_err("Provide at least one job_id to compare.")
            async with lock:
                profile = await candidate_svc.get_or_create_profile(user_id)
                cand_skills = [str(s.get("name", "")) for s in profile.skills if s.get("name")]
                constraints, soft_prefs = await memory_svc.compile_recommendation_inputs(user_id)

                comparisons: list[dict[str, Any]] = []
                for raw_id in job_ids[:5]:
                    job = await job_svc.get_job(UUID(raw_id))
                    passed, violations = evaluate_hard_constraints(
                        job, profile.years_experience, constraints
                    )
                    total, breakdown, matched, missing = score_job_for_candidate(
                        job=job,
                        profile_embedding=profile.profile_embedding,
                        candidate_skills=cand_skills,
                        candidate_years=profile.years_experience,
                        candidate_desired_roles=profile.desired_roles,
                        candidate_location=profile.location,
                        soft_prefs=soft_prefs,
                        weights=ScoringWeights(),
                    )
                    explanation = build_evidence_explanation(
                        job=job,
                        total_score=total,
                        breakdown=breakdown,
                        matched_skills=matched,
                        missing_skills=missing,
                        hard_passed=passed,
                        violations=violations,
                        candidate_years=profile.years_experience,
                    )
                    comparisons.append(
                        {
                            "job_id": str(job.id),
                            "title": job.title,
                            "company": job.company,
                            "remote_type": job.remote_type,
                            "salary_range": [job.salary_min, job.salary_max],
                            "total_score": total,
                            "hard_constraints_passed": passed,
                            "constraint_violations": violations,
                            "matched_skills": matched,
                            "missing_skills": missing,
                            "explanation": explanation,
                        }
                    )
            comparisons.sort(
                key=lambda c: (c["hard_constraints_passed"], c["total_score"]),
                reverse=True,
            )
            return json.dumps({"ok": True, "comparison": comparisons})
        except Exception as exc:
            return _json_err(str(exc))

    @tool
    async def save_job(job_id: str, status: str = "saved", notes: str = "") -> str:
        """Save or update a job bookmark status (saved, applied, interviewing, archived)."""
        try:
            allowed_statuses = {"saved", "applied", "interviewing", "archived"}
            clean_status = cast(
                Literal["saved", "applied", "interviewing", "archived"],
                status if status in allowed_statuses else "saved",
            )
            async with lock:
                saved = await job_svc.save_job(
                    user_id,
                    UUID(job_id),
                    SaveJobRequest(status=clean_status, notes=notes or None),
                )
            return json.dumps(
                {
                    "ok": True,
                    "job_id": str(saved.job_id),
                    "title": saved.job.title,
                    "status": saved.status,
                }
            )
        except Exception as exc:
            return _json_err(str(exc))

    @tool
    async def tailor_resume(job_id: str) -> str:
        """Analyze skill alignment and grounded resume emphasis opportunities for a specific job."""
        try:
            async with lock:
                job = await job_svc.get_job(UUID(job_id))
                profile = await candidate_svc.get_or_create_profile(user_id)
            cand_skills = [str(s.get("name", "")) for s in profile.skills if s.get("name")]
            coverage, matched, missing = compute_skill_overlap(
                cand_skills, job.required_skills, job.preferred_skills
            )
            return json.dumps(
                {
                    "ok": True,
                    "job_id": str(job.id),
                    "target_role": f"{job.title} at {job.company}",
                    "skill_coverage": coverage,
                    "matched_skills_to_highlight": matched,
                    "missing_skills_gaps": missing,
                    "grounding_note": (
                        "Only highlight verified experience and matched skills already present "
                        "in your profile/resume. Do not fabricate unverified skills."
                    ),
                }
            )
        except Exception as exc:
            return _json_err(str(exc))

    return [
        search_jobs,
        get_job_details,
        update_preferences,
        get_candidate_profile,
        compare_jobs,
        save_job,
        tailor_resume,
    ]
