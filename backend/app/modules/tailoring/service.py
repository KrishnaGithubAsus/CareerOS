"""Resume tailoring domain service with LLM generation + zero-fabrication verification."""

import asyncio
from datetime import UTC, datetime
from uuid import UUID, uuid4

from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.llm import get_chat_model, invoke_structured
from app.ai.observability import LangfuseTracer, ai_span
from app.core.config import Settings, get_settings
from app.core.exceptions import DomainValidationError, NotFoundError
from app.core.logging import get_logger
from app.modules.candidates.service import CandidateService
from app.modules.jobs.service import JobService
from app.modules.recommendations.scorer import compute_skill_overlap
from app.modules.resumes.repository import ResumeRepository
from app.modules.tailoring.grounding import verify_grounded_rewrite
from app.modules.tailoring.models import TailoredResume
from app.modules.tailoring.repository import TailoringRepository
from app.modules.tailoring.schemas import (
    TailoredSectionDiff,
    TailoringDecisionRequest,
)

logger = get_logger(__name__)

TAILORING_SYSTEM_PROMPT = """You are an ethical, factual resume tailoring assistant.
Compare the candidate's verified profile/resume with the target job description.
STRICT RULES:
1. NEVER fabricate qualifications, job titles, companies, degrees, skills, or numeric metrics.
2. Only reframe, reorder, and emphasize verified experience and skills present in the source.
3. Return section diffs showing original vs. tailored text and concise rationale."""


class _LLMSectionEdit(BaseModel):
    section: str
    original: str
    modified: str
    rationale: str


class _LLMTailoringPlan(BaseModel):
    tailored_summary: str
    sections: list[_LLMSectionEdit] = Field(default_factory=list)


class TailoringService:
    """Orchestrates skill-gap analysis, grounded tailoring drafts, and user approval."""

    def __init__(self, session: AsyncSession, settings: Settings | None = None) -> None:
        self._session = session
        self._settings = settings or get_settings()
        self._repo = TailoringRepository(session)
        self._candidates = CandidateService(session)
        self._jobs = JobService(session)
        self._resumes = ResumeRepository(session)
        self._tracer = LangfuseTracer(self._settings)

    async def analyze_and_draft(
        self,
        *,
        user_id: UUID,
        job_id: UUID,
        resume_id: UUID | None = None,
    ) -> TailoredResume:
        job = await self._jobs.get_job(job_id)
        profile = await self._candidates.get_or_create_profile(user_id)

        resume = None
        if resume_id is not None:
            resume = await self._resumes.get_by_id_for_user(resume_id, user_id)
            if resume is None:
                raise NotFoundError("Resume was not found.")
        else:
            user_resumes = await self._resumes.list_for_user(user_id)
            resume = next((r for r in user_resumes if r.parse_status == "completed"), None)

        cand_skills = [str(s.get("name", "")) for s in profile.skills if s.get("name")]
        _, matched_skills, skill_gaps = compute_skill_overlap(
            cand_skills,
            job.required_skills,
            job.preferred_skills,
        )

        orig_summary = profile.summary or (
            f"{profile.current_title or 'Engineer'} with experience in "
            f"{', '.join(cand_skills[:8]) or 'software engineering'}."
        )
        orig_skills_line = ", ".join(cand_skills) if cand_skills else "None listed"
        orig_exp_lines = self._format_experience_lines(profile.experience)

        source_corpus = "\n".join(
            [
                profile.headline or "",
                profile.current_title or "",
                orig_summary,
                orig_skills_line,
                orig_exp_lines,
                "\n".join(profile.achievements),
                resume.raw_text if resume and resume.raw_text else "",
            ]
        )

        with ai_span("tailoring.analyze", {"user_id": user_id, "job_id": job_id}):
            plan = await asyncio.to_thread(
                self._generate_tailoring_plan,
                job_title=job.title,
                company=job.company,
                job_desc=job.description_clean,
                orig_summary=orig_summary,
                orig_skills_line=orig_skills_line,
                orig_exp_lines=orig_exp_lines,
                matched_skills=matched_skills,
                cand_skills=cand_skills,
            )

        # Grounding verification gate on every modified section
        verified_diffs: list[TailoredSectionDiff] = []
        for sec in plan.sections:
            grounded, warnings = verify_grounded_rewrite(
                source_corpus=source_corpus,
                candidate_skills=cand_skills,
                modified_text=sec.modified,
            )
            final_modified = sec.modified if grounded else sec.original
            verified_diffs.append(
                TailoredSectionDiff(
                    section=sec.section,
                    original=sec.original,
                    modified=final_modified,
                    rationale=(
                        sec.rationale
                        if grounded
                        else f"{sec.rationale} (Reverted to original due to grounding check.)"
                    ),
                    verified_grounded=grounded,
                    grounding_warnings=warnings,
                )
            )

        sum_grounded, sum_warnings = verify_grounded_rewrite(
            source_corpus=source_corpus,
            candidate_skills=cand_skills,
            modified_text=plan.tailored_summary,
        )
        final_summary = plan.tailored_summary if sum_grounded else orig_summary
        if not sum_grounded and verified_diffs:
            verified_diffs[0].grounding_warnings.extend(sum_warnings)

        markdown = self._render_markdown(
            headline=profile.headline or profile.current_title or "Candidate Resume",
            target_role=f"{job.title} at {job.company}",
            summary=final_summary,
            diffs=verified_diffs,
            matched_skills=matched_skills,
            skill_gaps=skill_gaps,
        )

        draft = TailoredResume(
            user_id=user_id,
            resume_id=resume.id if resume else None,
            job_id=job.id,
            status="draft",
            matched_skills=matched_skills,
            skill_gaps=skill_gaps,
            sections_diff=[d.model_dump() for d in verified_diffs],
            tailored_summary=final_summary,
            tailored_markdown=markdown,
        )
        await self._repo.create(draft)
        await self._session.commit()
        await self._session.refresh(draft)

        self._tracer.record_trace(
            trace_id=f"tailor_{uuid4().hex[:12]}",
            name="resume_tailoring",
            user_id=str(user_id),
            input_payload={"job_id": str(job_id), "matched_skills": matched_skills},
            output_payload={"draft_id": str(draft.id), "skill_gaps": skill_gaps},
        )
        return draft

    def _generate_tailoring_plan(
        self,
        *,
        job_title: str,
        company: str,
        job_desc: str,
        orig_summary: str,
        orig_skills_line: str,
        orig_exp_lines: str,
        matched_skills: list[str],
        cand_skills: list[str],
    ) -> _LLMTailoringPlan:
        model = get_chat_model(self._settings, temperature=0.0)
        if model is not None:
            try:
                user_prompt = (
                    f"Target Job: {job_title} at {company}\n"
                    f"Job Description:\n{job_desc[:3000]}\n\n"
                    f"Candidate Verified Summary:\n{orig_summary}\n\n"
                    f"Candidate Verified Skills:\n{orig_skills_line}\n\n"
                    f"Candidate Verified Experience:\n{orig_exp_lines}\n"
                )
                return invoke_structured(
                    model,
                    _LLMTailoringPlan,
                    TAILORING_SYSTEM_PROMPT,
                    user_prompt,
                )
            except Exception as exc:
                logger.warning("llm_tailoring_failed_using_deterministic", error=str(exc))

        return self._deterministic_tailoring_plan(
            job_title=job_title,
            company=company,
            orig_summary=orig_summary,
            orig_skills_line=orig_skills_line,
            orig_exp_lines=orig_exp_lines,
            matched_skills=matched_skills,
            cand_skills=cand_skills,
        )

    def _deterministic_tailoring_plan(
        self,
        *,
        job_title: str,
        company: str,
        orig_summary: str,
        orig_skills_line: str,
        orig_exp_lines: str,
        matched_skills: list[str],
        cand_skills: list[str],
    ) -> _LLMTailoringPlan:
        # Reorder candidate skills to put job-matched verified skills first (zero fabrication)
        matched_set = {s.lower() for s in matched_skills}
        prioritized = [s for s in cand_skills if s.lower() in matched_set]
        remaining = [s for s in cand_skills if s.lower() not in matched_set]
        reordered_skills = ", ".join(prioritized + remaining) or orig_skills_line

        focus_skills = ", ".join(prioritized[:6]) if prioritized else orig_skills_line
        tailored_summary = (
            f"{orig_summary} Targeting {job_title} at {company}, emphasizing verified "
            f"experience in {focus_skills}."
            if focus_skills
            else orig_summary
        )

        sections = [
            _LLMSectionEdit(
                section="Professional Summary",
                original=orig_summary,
                modified=tailored_summary,
                rationale=(
                    f"Aligns summary emphasis with {job_title} using only verified skills."
                ),
            ),
            _LLMSectionEdit(
                section="Core Skills (Prioritized)",
                original=orig_skills_line,
                modified=reordered_skills,
                rationale="Prioritizes verified candidate skills matching the job requirements.",
            ),
        ]
        if orig_exp_lines:
            sections.append(
                _LLMSectionEdit(
                    section="Experience Highlights",
                    original=orig_exp_lines,
                    modified=orig_exp_lines,
                    rationale="Preserved verbatim verified experience without metric fabrication.",
                )
            )
        return _LLMTailoringPlan(tailored_summary=tailored_summary, sections=sections)

    def _format_experience_lines(self, experience: list[dict[str, object]]) -> str:
        lines: list[str] = []
        for item in experience[:5]:
            title = str(item.get("title", "")).strip()
            company = str(item.get("company", "")).strip()
            if title or company:
                lines.append(f"- {title} at {company}")
            highlights = item.get("highlights")
            if isinstance(highlights, list):
                for h in highlights[:3]:
                    lines.append(f"  * {h}")
        return "\n".join(lines)

    def _render_markdown(
        self,
        *,
        headline: str,
        target_role: str,
        summary: str,
        diffs: list[TailoredSectionDiff],
        matched_skills: list[str],
        skill_gaps: list[str],
    ) -> str:
        lines = [
            f"# {headline}",
            f"_Tailored for: {target_role}_",
            "",
            "## Summary",
            summary,
            "",
        ]
        for d in diffs:
            if d.section == "Professional Summary":
                continue
            lines.extend([f"## {d.section}", d.modified, ""])
        lines.extend(
            [
                "## Skill Alignment",
                f"- Verified Matched Skills: {', '.join(matched_skills) or 'None'}",
                f"- Identified Skill Gaps (Not Added): {', '.join(skill_gaps) or 'None'}",
            ]
        )
        return "\n".join(lines)

    async def list_drafts(self, user_id: UUID) -> list[TailoredResume]:
        return await self._repo.list_for_user(user_id)

    async def get_draft(self, user_id: UUID, draft_id: UUID) -> TailoredResume:
        draft = await self._repo.get_by_id_for_user(draft_id, user_id)
        if draft is None:
            raise NotFoundError("Tailored resume draft was not found.")
        return draft

    async def decide(
        self,
        user_id: UUID,
        draft_id: UUID,
        req: TailoringDecisionRequest,
    ) -> TailoredResume:
        draft = await self.get_draft(user_id, draft_id)
        draft.status = req.decision
        draft.approval_notes = req.notes
        draft.approved_at = datetime.now(UTC) if req.decision == "approved" else None
        await self._session.commit()
        await self._session.refresh(draft)
        return draft

    async def export_approved(self, user_id: UUID, draft_id: UUID) -> TailoredResume:
        draft = await self.get_draft(user_id, draft_id)
        if draft.status != "approved":
            raise DomainValidationError(
                "Tailored resume draft must be explicitly approved before finalizing/exporting."
            )
        return draft
