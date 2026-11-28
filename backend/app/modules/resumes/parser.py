"""Resume text extraction (PDF/DOCX) and structured profile parsing."""

import io
import re

from docx import Document
from pypdf import PdfReader

from app.ai.llm import get_chat_model, invoke_structured
from app.core.config import Settings
from app.core.exceptions import DomainValidationError
from app.core.logging import get_logger
from app.modules.candidates.schemas import (
    EducationItem,
    ExperienceItem,
    ProjectItem,
    SkillItem,
)
from app.modules.resumes.schemas import ParsedResumeData

logger = get_logger(__name__)

KNOWN_TECH_SKILLS = [
    "Python", "TypeScript", "JavaScript", "Java", "Go", "Rust", "C++", "SQL",
    "FastAPI", "Django", "Flask", "React", "Next.js", "Node.js", "Tailwind CSS",
    "PostgreSQL", "pgvector", "Redis", "MongoDB", "Docker", "Kubernetes", "AWS",
    "GCP", "Azure", "Terraform", "Git", "GitHub Actions", "Celery", "LangGraph",
    "LangChain", "PyTorch", "TensorFlow", "Scikit-learn", "Hugging Face",
    "OpenTelemetry", "GraphQL", "REST", "Kafka", "Airflow", "Spark", "dbt",
]

RESUME_PARSE_SYSTEM_PROMPT = """You are an expert technical resume parser.
Extract structured candidate information strictly from the provided resume text.
Rules:
1. Never invent, guess, or fabricate skills, companies, degrees, dates, or metrics.
2. Only include fields supported by explicit evidence in the resume text.
3. Return valid structured fields matching the schema."""


def extract_text_from_bytes(filename: str, content_type: str, data: bytes) -> str:
    """Extract plain text from PDF or DOCX bytes."""
    lower_name = filename.lower()
    if lower_name.endswith(".pdf") or content_type == "application/pdf":
        reader = PdfReader(io.BytesIO(data))
        pages = [page.extract_text() or "" for page in reader.pages]
        text = "\n".join(pages).strip()
    elif lower_name.endswith(".docx") or content_type in {
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    }:
        doc = Document(io.BytesIO(data))
        parts = [p.text.strip() for p in doc.paragraphs if p.text.strip()]
        for table in doc.tables:
            for row in table.rows:
                row_text = " | ".join(c.text.strip() for c in row.cells if c.text.strip())
                if row_text:
                    parts.append(row_text)
        text = "\n".join(parts).strip()
    else:
        raise DomainValidationError(
            "Unsupported resume file type. Only PDF and DOCX files are accepted."
        )

    if not text:
        raise DomainValidationError("Uploaded resume contained no extractable text.")
    return text


def deterministic_fallback_parse(raw_text: str) -> ParsedResumeData:
    """Extract structured resume fields deterministically without external LLM calls."""
    lines = [line.strip() for line in raw_text.splitlines() if line.strip()]
    headline = lines[1][:250] if len(lines) > 1 else (lines[0][:250] if lines else None)

    # Extract skills matched against known vocabulary using word-boundary-like regex
    extracted_skills: list[SkillItem] = []
    seen_skills: set[str] = set()
    for skill in KNOWN_TECH_SKILLS:
        pattern = rf"(?<![A-Za-z0-9]){re.escape(skill)}(?![A-Za-z0-9])"
        if re.search(pattern, raw_text, flags=re.IGNORECASE) and skill.lower() not in seen_skills:
            seen_skills.add(skill.lower())
            extracted_skills.append(SkillItem(name=skill))

    # Extract links (GitHub, LinkedIn, personal URLs)
    links: dict[str, str] = {}
    for url in re.findall(r"https?://[^\s,)>]+", raw_text):
        lower_url = url.lower()
        if "github.com" in lower_url and "github" not in links:
            links["github"] = url
        elif "linkedin.com" in lower_url and "linkedin" not in links:
            links["linkedin"] = url
        elif "website" not in links:
            links["website"] = url

    # Extract years of experience if explicitly stated (e.g., "5+ years of experience")
    years_match = re.search(
        r"(\d+(?:\.\d+)?)\+?\s+years?\s+(?:of\s+)?experience",
        raw_text,
        flags=re.IGNORECASE,
    )
    years_exp = float(years_match.group(1)) if years_match else None

    # Section slicing for summary, experience, education, projects, achievements
    sections = _split_sections(lines)
    summary_lines = sections.get("summary", [])
    summary = " ".join(summary_lines)[:2000] if summary_lines else None

    education = [
        EducationItem(institution=line[:200])
        for line in sections.get("education", [])[:5]
    ]
    experience = _parse_experience_lines(sections.get("experience", []))
    projects = [
        ProjectItem(name=line.split(":", 1)[0][:200], description=line[:1000])
        for line in sections.get("projects", [])[:5]
    ]
    achievements = [
        line.lstrip("-•* ").strip()[:300] for line in sections.get("achievements", [])[:8]
    ]

    return ParsedResumeData(
        headline=headline,
        summary=summary,
        years_experience=years_exp,
        skills=extracted_skills,
        education=education,
        experience=experience,
        projects=projects,
        achievements=achievements,
        links=links,
    )


def _split_sections(lines: list[str]) -> dict[str, list[str]]:
    header_map = {
        "summary": {"summary", "professional summary", "profile", "about"},
        "experience": {"experience", "work experience", "employment", "professional experience"},
        "education": {"education", "academic background"},
        "projects": {"projects", "selected projects", "key projects"},
        "achievements": {"achievements", "awards", "certifications", "honors"},
        "skills": {"skills", "technical skills", "core competencies"},
    }
    sections: dict[str, list[str]] = {}
    current: str | None = None
    for line in lines:
        normalized = re.sub(r"[:\-_]+$", "", line.lower().strip())
        matched_section = next(
            (key for key, aliases in header_map.items() if normalized in aliases),
            None,
        )
        if matched_section is not None:
            current = matched_section
            sections.setdefault(current, [])
        elif current is not None:
            sections[current].append(line)
    return sections


def _parse_experience_lines(lines: list[str]) -> list[ExperienceItem]:
    items: list[ExperienceItem] = []
    for line in lines[:10]:
        if line.startswith(("-", "•", "*")) and items:
            items[-1].highlights.append(line.lstrip("-•* ").strip())
            continue
        if " at " in line:
            title_part, company_part = line.split(" at ", 1)
            items.append(
                ExperienceItem(
                    title=title_part.strip()[:200],
                    company=company_part.strip()[:200],
                )
            )
        elif " | " in line:
            parts = [p.strip() for p in line.split("|")]
            items.append(
                ExperienceItem(
                    title=parts[0][:200],
                    company=(parts[1] if len(parts) > 1 else "Unknown")[:200],
                )
            )
    return items


def parse_resume_text(raw_text: str, settings: Settings) -> ParsedResumeData:
    """Parse resume raw text via configured LLM with deterministic fallback."""
    model = get_chat_model(settings, temperature=0.0)
    if model is not None:
        try:
            return invoke_structured(
                model,
                ParsedResumeData,
                RESUME_PARSE_SYSTEM_PROMPT,
                f"Resume Text:\n\n{raw_text[:18000]}",
            )
        except Exception as exc:
            logger.warning("llm_resume_parse_failed_using_fallback", error=str(exc))

    return deterministic_fallback_parse(raw_text)
