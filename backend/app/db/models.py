"""Central registry importing all SQLAlchemy ORM models for Alembic autogenerate."""

from app.modules.auth.models import User
from app.modules.candidates.models import CandidateProfile
from app.modules.evaluation.models import EvalJudgment, EvalQuery, EvalRun
from app.modules.job_ingestion.models import JobIngestionRun
from app.modules.jobs.models import Job, SavedJob
from app.modules.recommendations.models import RecommendationLog
from app.modules.resumes.models import Resume

__all__ = [
    "CandidateProfile",
    "EvalJudgment",
    "EvalQuery",
    "EvalRun",
    "Job",
    "JobIngestionRun",
    "RecommendationLog",
    "Resume",
    "SavedJob",
    "User",
]
