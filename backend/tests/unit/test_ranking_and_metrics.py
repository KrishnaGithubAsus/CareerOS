"""Unit tests for deterministic ranking, hard constraints, RRF, and IR metrics."""

from types import SimpleNamespace
from uuid import uuid4

from app.modules.evaluation.metrics import mrr, ndcg_at_k, precision_at_k, recall_at_k
from app.modules.recommendations.constraints import evaluate_hard_constraints
from app.modules.recommendations.schemas import (
    HardConstraintsInput,
    ScoringWeights,
    SoftPreferencesInput,
)
from app.modules.recommendations.scorer import (
    compute_experience_fit,
    compute_skill_overlap,
    score_job_for_candidate,
)


def _fake_job(**overrides: object) -> object:
    defaults = {
        "id": uuid4(),
        "title": "Senior Python Engineer",
        "company": "Acme",
        "location": "Remote",
        "remote_type": "remote",
        "employment_type": "full_time",
        "experience_level": "senior",
        "min_years_experience": 4.0,
        "max_years_experience": 7.0,
        "salary_min": 140000,
        "salary_max": 180000,
        "salary_currency": "USD",
        "required_skills": ["Python", "FastAPI", "PostgreSQL"],
        "preferred_skills": ["Redis"],
        "embedding": [1.0, 0.0, 0.0],
    }
    defaults.update(overrides)
    return SimpleNamespace(**defaults)


def test_hard_constraints_detect_violations() -> None:
    onsite_low_pay = _fake_job(
        remote_type="onsite",
        salary_max=90000,
        company="BlockedCo",
        min_years_experience=8.0,
    )
    constraints = HardConstraintsInput(
        remote_policies=["remote"],
        min_salary=120000,
        excluded_companies=["blockedco"],
        max_experience_gap_years=2.0,
    )
    passed, violations = evaluate_hard_constraints(
        onsite_low_pay,  # type: ignore[arg-type]
        candidate_years=3.0,
        constraints=constraints,
    )
    assert not passed
    assert len(violations) == 4


def test_deterministic_scoring_is_reproducible() -> None:
    strong_job = _fake_job()
    weak_job = _fake_job(
        title="Junior Frontend Intern",
        required_skills=["React", "CSS"],
        preferred_skills=[],
        min_years_experience=0.0,
        max_years_experience=1.0,
        embedding=[0.0, 1.0, 0.0],
    )
    weights = ScoringWeights()
    soft = SoftPreferencesInput(
        preferred_roles=["Senior Python Engineer"],
        preferred_remote="remote",
    )

    s1, b1, m1, miss1 = score_job_for_candidate(
        job=strong_job,  # type: ignore[arg-type]
        profile_embedding=[1.0, 0.0, 0.0],
        candidate_skills=["Python", "FastAPI", "PostgreSQL", "Docker"],
        candidate_years=5.0,
        candidate_desired_roles=["Senior Python Engineer"],
        candidate_location="Remote",
        soft_prefs=soft,
        weights=weights,
    )
    s2, _, _, _ = score_job_for_candidate(
        job=weak_job,  # type: ignore[arg-type]
        profile_embedding=[1.0, 0.0, 0.0],
        candidate_skills=["Python", "FastAPI", "PostgreSQL", "Docker"],
        candidate_years=5.0,
        candidate_desired_roles=["Senior Python Engineer"],
        candidate_location="Remote",
        soft_prefs=soft,
        weights=weights,
    )
    assert s1 > s2
    assert b1.skill_overlap == 0.85
    assert m1 == ["Python", "FastAPI", "PostgreSQL"]
    assert miss1 == []
    assert compute_experience_fit(5.0, 4.0, 7.0) == 1.0
    score_cov, matched, missing = compute_skill_overlap(["Python"], ["Python", "Go"])
    assert score_cov == 0.5
    assert matched == ["Python"]
    assert missing == ["Go"]


def test_ir_metrics_precision_recall_ndcg_mrr() -> None:
    j1, j2, j3, j4 = uuid4(), uuid4(), uuid4(), uuid4()
    ranked = [j2, j1, j4, j3]
    relevant = {j1, j3}
    grades = {j1: 3, j2: 0, j3: 2, j4: 0}

    assert precision_at_k(ranked, relevant, k=2) == 0.5
    assert recall_at_k(ranked, relevant, k=2) == 0.5
    assert recall_at_k(ranked, relevant, k=4) == 1.0
    assert mrr(ranked, relevant) == 0.5
    ndcg = ndcg_at_k(ranked, grades, k=4)
    assert 0.0 < ndcg < 1.0
    assert ndcg_at_k([j1, j3, j2, j4], grades, k=4) == 1.0
