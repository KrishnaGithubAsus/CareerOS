"""Unit tests for zero-fabrication resume tailoring grounding verifier."""

from app.modules.tailoring.grounding import verify_grounded_rewrite


def test_grounding_blocks_fabricated_metrics_and_skills() -> None:
    source = (
        "Backend Engineer with 4 years of experience in Python, FastAPI, and PostgreSQL. "
        "Reduced query latency by 35%."
    )
    ok_bad_metric, warn_metric = verify_grounded_rewrite(
        source_corpus=source,
        candidate_skills=["Python", "FastAPI", "PostgreSQL"],
        modified_text="Reduced query latency by 85% using Python and FastAPI.",
    )
    assert not ok_bad_metric
    assert any("85%" in w for w in warn_metric)

    ok_bad_skill, warn_skill = verify_grounded_rewrite(
        source_corpus=source,
        candidate_skills=["Python", "FastAPI", "PostgreSQL"],
        modified_text="Architected Kubernetes and Rust services with Python.",
    )
    assert not ok_bad_skill
    assert any("kubernetes" in w.lower() for w in warn_skill)


def test_grounding_allows_verified_rewrite() -> None:
    source = (
        "Backend Engineer with 4 years of experience in Python, FastAPI, and PostgreSQL. "
        "Reduced query latency by 35%."
    )
    ok, warnings = verify_grounded_rewrite(
        source_corpus=source,
        candidate_skills=["Python", "FastAPI", "PostgreSQL"],
        modified_text=(
            "FastAPI & Python Backend Engineer (4 years of experience) who reduced "
            "PostgreSQL query latency by 35%."
        ),
    )
    assert ok
    assert warnings == []
