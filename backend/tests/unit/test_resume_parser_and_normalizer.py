"""Unit tests for resume extraction/parsing and job normalization."""

import io

import pytest
from docx import Document

from app.core.exceptions import DomainValidationError
from app.modules.job_ingestion.connectors import parse_jobs_csv
from app.modules.job_ingestion.normalizer import normalize_job_record
from app.modules.resumes.parser import deterministic_fallback_parse, extract_text_from_bytes


def _make_docx_bytes(paragraphs: list[str]) -> bytes:
    doc = Document()
    for p in paragraphs:
        doc.add_paragraph(p)
    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


def test_docx_extraction_and_deterministic_parse() -> None:
    docx_bytes = _make_docx_bytes(
        [
            "Alex Rivera",
            "Senior Backend Engineer | Python & FastAPI",
            "Summary",
            (
                "5+ years of experience building distributed APIs with Python, "
                "FastAPI, PostgreSQL, and Docker."
            ),
            "Experience",
            "Senior Engineer at Acme Cloud",
            "- Built semantic job search with pgvector and Redis",
            "Education",
            "B.S. Computer Science, State University",
            "Projects",
            "CareerOS: Open-source career agent with LangGraph",
            "https://github.com/alexrivera",
        ]
    )
    text = extract_text_from_bytes(
        "alex_resume.docx",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        docx_bytes,
    )
    parsed = deterministic_fallback_parse(text)
    skill_names = {s.name for s in parsed.skills}
    assert {"Python", "FastAPI", "PostgreSQL", "Docker", "Redis", "pgvector", "LangGraph"}.issubset(
        skill_names
    )
    assert parsed.years_experience == 5.0
    assert parsed.links["github"] == "https://github.com/alexrivera"
    assert len(parsed.experience) == 1
    assert parsed.experience[0].company == "Acme Cloud"
    assert len(parsed.education) == 1


def test_normalize_job_record_extracts_fields_and_hash() -> None:
    dto = normalize_job_record(
        source="greenhouse:acme",
        external_id="42",
        title="Senior ML Platform Engineer",
        company="Acme AI",
        location="Remote - US",
        description_raw=(
            "<p>We need 4+ years of experience with <b>Python</b>, FastAPI, "
            "PostgreSQL, and AWS.</p>"
            "<p>Compensation: $150,000 - $185,000.</p>"
        ),
        tags=["LangGraph"],
    )
    assert dto.remote_type == "remote"
    assert dto.experience_level == "senior"
    assert dto.min_years_experience == 4.0
    assert dto.salary_min == 150000
    assert dto.salary_max == 185000
    assert "Python" in dto.required_skills
    assert "LangGraph" in dto.required_skills
    assert "<p>" not in dto.description_clean


def test_parse_jobs_csv_validates_headers() -> None:
    bad_csv = b"name,company\nEngineer,Acme\n"
    with pytest.raises(DomainValidationError):
        parse_jobs_csv(bad_csv)
