"""Job description normalization, skill/salary/experience extraction, and content hashing."""

import hashlib
import html
import re
from datetime import datetime
from typing import Literal

from app.modules.jobs.schemas import JobCreateNormalized
from app.modules.resumes.parser import KNOWN_TECH_SKILLS

_TAG_RE = re.compile(r"<[^>]+>")
_WHITESPACE_RE = re.compile(r"\s+")


def clean_html_text(raw_html: str) -> str:
    """Strip HTML tags and normalize whitespace while preserving readable content."""
    unescaped = html.unescape(raw_html or "")
    # Replace block tags with newlines before stripping remaining tags
    with_breaks = re.sub(r"</?(?:p|div|li|br|h[1-6]|tr)[^>]*>", "\n", unescaped, flags=re.I)
    stripped = _TAG_RE.sub(" ", with_breaks)
    lines = [_WHITESPACE_RE.sub(" ", line).strip() for line in stripped.splitlines()]
    return "\n".join(line for line in lines if line)


def extract_skills_from_text(text: str, extra_tags: list[str] | None = None) -> list[str]:
    """Extract canonical technical skills mentioned in text or source tags."""
    found: list[str] = []
    seen: set[str] = set()

    for tag in extra_tags or []:
        cleaned = tag.strip()
        if cleaned and cleaned.lower() not in seen:
            seen.add(cleaned.lower())
            found.append(cleaned)

    for skill in KNOWN_TECH_SKILLS:
        pattern = rf"(?<![A-Za-z0-9]){re.escape(skill)}(?![A-Za-z0-9])"
        if re.search(pattern, text, flags=re.IGNORECASE) and skill.lower() not in seen:
            seen.add(skill.lower())
            found.append(skill)
    return found


def infer_remote_type(
    location: str | None,
    title: str,
    description_clean: str,
    explicit: str | None = None,
) -> Literal["remote", "hybrid", "onsite", "unknown"]:
    combined = f"{explicit or ''} {location or ''} {title}".lower()
    if "remote" in combined or "anywhere" in combined or "wfh" in combined:
        return "remote"
    if "hybrid" in combined:
        return "hybrid"
    if "on-site" in combined or "onsite" in combined or "in-office" in combined:
        return "onsite"
    desc_head = description_clean[:800].lower()
    if "fully remote" in desc_head or "100% remote" in desc_head:
        return "remote"
    if "hybrid" in desc_head:
        return "hybrid"
    return "unknown"


def infer_employment_type(
    raw_type: str | None,
    title: str,
) -> Literal["full_time", "part_time", "contract", "internship", "unknown"]:
    combined = f"{raw_type or ''} {title}".lower()
    if "intern" in combined:
        return "internship"
    if "contract" in combined or "freelance" in combined:
        return "contract"
    if "part" in combined and "time" in combined:
        return "part_time"
    if "full" in combined or "permanent" in combined or "regular" in combined:
        return "full_time"
    return "full_time"


def infer_experience_level(
    title: str,
    min_years: float | None,
) -> Literal["entry", "mid", "senior", "staff", "lead", "unknown"]:
    lower_title = title.lower()
    if any(k in lower_title for k in ("staff", "principal", "distinguished")):
        return "staff"
    if any(k in lower_title for k in ("lead", "head of", "manager", "director")):
        return "lead"
    if any(k in lower_title for k in ("senior", "sr.", "sr ")):
        return "senior"
    if any(k in lower_title for k in ("junior", "jr.", "entry", "intern", "graduate", "associate")):
        return "entry"
    if min_years is not None:
        if min_years >= 7:
            return "staff"
        if min_years >= 4:
            return "senior"
        if min_years >= 2:
            return "mid"
        return "entry"
    return "mid"


def extract_years_range(text: str) -> tuple[float | None, float | None]:
    range_match = re.search(
        r"(\d+)\s*[-–to]{1,3}\s*(\d+)\+?\s+years?\s+(?:of\s+)?experience",
        text,
        flags=re.IGNORECASE,
    )
    if range_match:
        return float(range_match.group(1)), float(range_match.group(2))
    single_match = re.search(
        r"(\d+)\+?\s+years?\s+(?:of\s+)?experience",
        text,
        flags=re.IGNORECASE,
    )
    if single_match:
        return float(single_match.group(1)), None
    return None, None


def extract_salary_range(raw_salary: str | None, text: str) -> tuple[int | None, int | None, str]:
    target = f"{raw_salary or ''}\n{text[:2500]}"
    # Match $120,000 - $160,000 or $120k - $160k
    match = re.search(
        r"\$\s*(\d{2,3}(?:,\d{3})|\d{2,3}k)\s*[-–to]+\s*\$?\s*(\d{2,3}(?:,\d{3})|\d{2,3}k)",
        target,
        flags=re.IGNORECASE,
    )
    if match:
        return _parse_money(match.group(1)), _parse_money(match.group(2)), "USD"
    return None, None, "USD"


def _parse_money(token: str) -> int:
    cleaned = token.lower().replace(",", "").strip()
    if cleaned.endswith("k"):
        return int(cleaned[:-1]) * 1000
    return int(cleaned)


def compute_content_hash(
    title: str,
    company: str,
    location: str | None,
    description_clean: str,
) -> str:
    payload = f"{title.strip()}|{company.strip()}|{(location or '').strip()}|{description_clean}"
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def normalize_job_record(
    *,
    source: str,
    external_id: str,
    title: str,
    company: str,
    description_raw: str,
    location: str | None = None,
    remote_hint: str | None = None,
    employment_hint: str | None = None,
    salary_hint: str | None = None,
    salary_min: int | None = None,
    salary_max: int | None = None,
    salary_currency: str = "USD",
    tags: list[str] | None = None,
    apply_url: str | None = None,
    posted_at: datetime | None = None,
) -> JobCreateNormalized:
    """Convert raw source job fields into a validated JobCreateNormalized DTO."""
    clean_desc = clean_html_text(description_raw)
    min_years, max_years = extract_years_range(clean_desc)
    sal_min, sal_max, sal_cur = extract_salary_range(salary_hint, clean_desc)
    if salary_min is not None:
        sal_min = salary_min
    if salary_max is not None:
        sal_max = salary_max

    skills = extract_skills_from_text(f"{title}\n{clean_desc}", extra_tags=tags)
    content_hash = compute_content_hash(title, company, location, clean_desc)

    return JobCreateNormalized(
        source=source.lower().strip(),
        external_id=str(external_id).strip(),
        content_hash=content_hash,
        title=title.strip()[:300],
        company=company.strip()[:255],
        location=location.strip()[:255] if location else None,
        remote_type=infer_remote_type(location, title, clean_desc, remote_hint),
        employment_type=infer_employment_type(employment_hint, title),
        experience_level=infer_experience_level(title, min_years),
        min_years_experience=min_years,
        max_years_experience=max_years,
        salary_min=sal_min,
        salary_max=sal_max,
        salary_currency=(salary_currency or sal_cur)[:8],
        description_raw=description_raw,
        description_clean=clean_desc,
        required_skills=skills,
        preferred_skills=[],
        benefits=[],
        apply_url=apply_url,
        posted_at=posted_at,
        is_active=True,
    )
