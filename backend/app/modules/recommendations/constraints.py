"""Deterministic hard-constraint filtering engine."""

from app.modules.jobs.models import Job
from app.modules.recommendations.schemas import HardConstraintsInput


def evaluate_hard_constraints(
    job: Job,
    candidate_years: float | None,
    constraints: HardConstraintsInput,
) -> tuple[bool, list[str]]:
    """Evaluate hard constraints against a job and return (passed, violations)."""
    violations: list[str] = []

    if constraints.remote_policies:
        allowed_remote = {p.lower().strip() for p in constraints.remote_policies}
        if job.remote_type.lower() not in allowed_remote:
            violations.append(
                f"Remote policy mismatch: job is '{job.remote_type}', "
                f"requires {sorted(allowed_remote)}."
            )

    if constraints.employment_types:
        allowed_emp = {e.lower().strip() for e in constraints.employment_types}
        if job.employment_type.lower() not in allowed_emp:
            violations.append(
                f"Employment type mismatch: job is '{job.employment_type}', "
                f"requires {sorted(allowed_emp)}."
            )

    if (
        constraints.min_salary is not None
        and job.salary_max is not None
        and job.salary_max < constraints.min_salary
    ):
        violations.append(
            f"Salary below minimum: job max {job.salary_currency} {job.salary_max:,} "
            f"< required {constraints.min_salary:,}."
        )

    if constraints.excluded_companies:
        excluded = {c.lower().strip() for c in constraints.excluded_companies if c.strip()}
        if job.company.lower().strip() in excluded:
            violations.append(f"Excluded company: '{job.company}'.")

    if (
        constraints.max_experience_gap_years is not None
        and candidate_years is not None
        and job.min_years_experience is not None
    ):
        gap = job.min_years_experience - candidate_years
        if gap > constraints.max_experience_gap_years:
            violations.append(
                f"Experience gap ({gap:.1f}y) exceeds limit "
                f"({constraints.max_experience_gap_years:.1f}y)."
            )

    return len(violations) == 0, violations
