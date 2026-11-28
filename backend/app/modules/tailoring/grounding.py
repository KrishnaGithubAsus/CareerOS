"""Deterministic zero-fabrication grounding verifier for resume tailoring."""

import re

from app.modules.resumes.parser import KNOWN_TECH_SKILLS

_METRIC_RE = re.compile(
    r"(?:\$\s*\d[\d,]*(?:\.\d+)?[kKmMbB]?|\b\d+(?:\.\d+)?%|\b\d+(?:\.\d+)?\+?\s*"
    r"(?:years?|yrs?|x|ms|sec|seconds|users|customers|clients|engineers|requests|rps)\b)",
    flags=re.IGNORECASE,
)


def extract_metrics(text: str) -> set[str]:
    """Extract normalized numeric metrics, percentages, and dollar values from text."""
    return {re.sub(r"\s+", " ", m.strip().lower()) for m in _METRIC_RE.findall(text or "")}


def extract_known_skills(text: str) -> set[str]:
    """Extract canonical technical skills mentioned in text."""
    found: set[str] = set()
    for skill in KNOWN_TECH_SKILLS:
        pattern = rf"(?<![A-Za-z0-9]){re.escape(skill)}(?![A-Za-z0-9])"
        if re.search(pattern, text or "", flags=re.IGNORECASE):
            found.add(skill.lower())
    return found


def verify_grounded_rewrite(
    *,
    source_corpus: str,
    candidate_skills: list[str],
    modified_text: str,
) -> tuple[bool, list[str]]:
    """Verify that modified resume text introduces no ungrounded metrics or unverified skills."""
    warnings: list[str] = []

    source_metrics = extract_metrics(source_corpus)
    modified_metrics = extract_metrics(modified_text)
    ungrounded_metrics = sorted(modified_metrics - source_metrics)
    if ungrounded_metrics:
        warnings.append(
            "Blocked unverified metrics not present in source resume/profile: "
            + ", ".join(ungrounded_metrics)
        )

    allowed_skills = {
        s.lower().strip() for s in candidate_skills if s.strip()
    } | extract_known_skills(source_corpus)
    modified_skills = extract_known_skills(modified_text)
    unverified_skills = sorted(modified_skills - allowed_skills)
    if unverified_skills:
        warnings.append(
            "Blocked unverified skills not present in candidate profile/resume: "
            + ", ".join(unverified_skills)
        )

    return len(warnings) == 0, warnings
