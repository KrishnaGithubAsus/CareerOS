"""Deterministic multi-factor scoring and evidence-based explanation generator."""

from app.ai.embeddings import cosine_similarity
from app.modules.jobs.models import Job
from app.modules.recommendations.schemas import (
    ScoreBreakdown,
    ScoringWeights,
    SoftPreferencesInput,
)


def compute_skill_overlap(
    candidate_skills: list[str],
    required_skills: list[str],
    preferred_skills: list[str] | None = None,
) -> tuple[float, list[str], list[str]]:
    """Compute skill overlap coverage in [0, 1] along with matched and missing skills."""
    cand_map = {s.lower().strip(): s.strip() for s in candidate_skills if s.strip()}
    req_clean = [s.strip() for s in required_skills if s.strip()]
    pref_clean = [s.strip() for s in (preferred_skills or []) if s.strip()]

    if not req_clean and not pref_clean:
        return 0.5, [], []

    matched: list[str] = []
    missing: list[str] = []
    for req in req_clean:
        if req.lower() in cand_map:
            matched.append(req)
        else:
            missing.append(req)

    req_score = len(matched) / len(req_clean) if req_clean else 0.5
    if pref_clean:
        pref_hits = sum(1 for p in pref_clean if p.lower() in cand_map)
        pref_score = pref_hits / len(pref_clean)
        score = 0.85 * req_score + 0.15 * pref_score
    else:
        score = req_score

    return round(min(1.0, max(0.0, score)), 6), matched, missing


def compute_experience_fit(
    candidate_years: float | None,
    job_min_years: float | None,
    job_max_years: float | None,
) -> float:
    """Compute experience suitability in [0, 1] deterministically."""
    if candidate_years is None or (job_min_years is None and job_max_years is None):
        return 0.65

    low = job_min_years if job_min_years is not None else 0.0
    high = job_max_years if job_max_years is not None else low + 5.0

    if low <= candidate_years <= high:
        return 1.0
    if candidate_years < low:
        deficit = low - candidate_years
        return round(max(0.1, 1.0 - deficit * 0.2), 6)
    # Slightly overqualified decays gently
    excess = candidate_years - high
    return round(max(0.5, 1.0 - excess * 0.06), 6)


def compute_soft_preference_fit(
    job: Job,
    candidate_desired_roles: list[str],
    candidate_location: str | None,
    soft_prefs: SoftPreferencesInput,
) -> float:
    """Evaluate alignment with soft preferences (role title, location, remote, target salary)."""
    signals: list[float] = []

    # Desired / preferred roles match
    raw_roles = soft_prefs.preferred_roles or candidate_desired_roles
    role_targets = [r.lower().strip() for r in raw_roles if r.strip()]
    if role_targets:
        title_lower = job.title.lower()
        best_role = 0.0
        for role in role_targets:
            if role in title_lower:
                best_role = 1.0
                break
            role_words = {w for w in role.split() if len(w) > 2}
            title_words = set(title_lower.split())
            if role_words and (role_words & title_words):
                overlap = len(role_words & title_words) / len(role_words)
                best_role = max(best_role, overlap * 0.85)
        signals.append(best_role)

    # Preferred remote
    if soft_prefs.preferred_remote:
        remote_match = job.remote_type.lower() == soft_prefs.preferred_remote.lower()
        signals.append(1.0 if remote_match else 0.25)

    # Preferred location
    locs = [loc.lower().strip() for loc in soft_prefs.preferred_locations if loc.strip()]
    if not locs and candidate_location:
        locs = [candidate_location.lower().strip()]
    if locs:
        job_loc = (job.location or "").lower()
        if job.remote_type == "remote" or any(loc in job_loc for loc in locs):
            signals.append(1.0)
        else:
            signals.append(0.3)

    # Target salary
    if soft_prefs.target_salary is not None and (job.salary_max or job.salary_min):
        ref_sal = job.salary_max or job.salary_min or 0
        if ref_sal >= soft_prefs.target_salary:
            signals.append(1.0)
        else:
            signals.append(round(max(0.2, ref_sal / soft_prefs.target_salary), 6))

    if not signals:
        return 0.6
    return round(sum(signals) / len(signals), 6)


def score_job_for_candidate(
    *,
    job: Job,
    profile_embedding: list[float] | None,
    candidate_skills: list[str],
    candidate_years: float | None,
    candidate_desired_roles: list[str],
    candidate_location: str | None,
    soft_prefs: SoftPreferencesInput,
    weights: ScoringWeights,
    fallback_semantic: float = 0.0,
) -> tuple[float, ScoreBreakdown, list[str], list[str]]:
    """Compute deterministic composite score and component breakdown."""
    sem = (
        round(cosine_similarity(profile_embedding, job.embedding), 6)
        if profile_embedding and job.embedding
        else round(fallback_semantic, 6)
    )
    skill_score, matched_skills, missing_skills = compute_skill_overlap(
        candidate_skills,
        job.required_skills,
        job.preferred_skills,
    )
    exp_score = compute_experience_fit(
        candidate_years,
        job.min_years_experience,
        job.max_years_experience,
    )
    pref_score = compute_soft_preference_fit(
        job,
        candidate_desired_roles,
        candidate_location,
        soft_prefs,
    )

    weight_sum = (
        weights.semantic
        + weights.skill_overlap
        + weights.experience_fit
        + weights.soft_preference
    ) or 1.0
    total = (
        weights.semantic * sem
        + weights.skill_overlap * skill_score
        + weights.experience_fit * exp_score
        + weights.soft_preference * pref_score
    ) / weight_sum

    breakdown = ScoreBreakdown(
        semantic=sem,
        skill_overlap=skill_score,
        experience_fit=exp_score,
        soft_preference=pref_score,
        rerank_score=None,
    )
    return round(total, 6), breakdown, matched_skills, missing_skills


def build_evidence_explanation(
    *,
    job: Job,
    total_score: float,
    breakdown: ScoreBreakdown,
    matched_skills: list[str],
    missing_skills: list[str],
    hard_passed: bool,
    violations: list[str],
    candidate_years: float | None,
) -> str:
    """Produce a concise, evidence-grounded explanation for why a job ranked where it did."""
    parts: list[str] = [
        f"Overall match score {total_score:.0%} for {job.title} at {job.company} "
        f"({job.remote_type}, {job.experience_level})."
    ]
    if matched_skills:
        parts.append(f"Matched skills: {', '.join(matched_skills[:8])}.")
    if missing_skills:
        parts.append(f"Skills to bridge: {', '.join(missing_skills[:5])}.")
    if candidate_years is not None and job.min_years_experience is not None:
        parts.append(
            f"Experience fit ({breakdown.experience_fit:.0%}): candidate has {candidate_years:g}y "
            f"vs {job.min_years_experience:g}y+ requested."
        )
    parts.append(
        f"Signals — semantic {breakdown.semantic:.0%}, skills {breakdown.skill_overlap:.0%}, "
        f"preferences {breakdown.soft_preference:.0%}."
    )
    if not hard_passed and violations:
        parts.append("Constraint violations: " + " ".join(violations))
    return " ".join(parts)
