"""Central registry importing all SQLAlchemy ORM models for Alembic autogenerate."""

from app.modules.agent.models import AgentCheckpoint
from app.modules.auth.models import User
from app.modules.candidates.models import CandidateProfile
from app.modules.evaluation.models import EvalJudgment, EvalQuery, EvalRun
from app.modules.job_ingestion.models import JobIngestionRun
from app.modules.jobs.models import Job, SavedJob
from app.modules.memory.models import (
    CandidatePreference,
    Conversation,
    Message,
    PreferenceHistory,
)
from app.modules.recommendations.models import RecommendationLog
from app.modules.resumes.models import Resume
from app.modules.tailoring.models import TailoredResume

__all__ = [
    "AgentCheckpoint",
    "CandidatePreference",
    "CandidateProfile",
    "Conversation",
    "EvalJudgment",
    "EvalQuery",
    "EvalRun",
    "Job",
    "JobIngestionRun",
    "Message",
    "PreferenceHistory",
    "RecommendationLog",
    "Resume",
    "SavedJob",
    "TailoredResume",
    "User",
]
