"""Root API v1 router aggregating domain module routers."""

from fastapi import APIRouter

from app.modules.agent.router import router as agent_router
from app.modules.auth.router import router as auth_router
from app.modules.candidates.router import router as candidates_router
from app.modules.evaluation.router import router as evaluation_router
from app.modules.job_ingestion.router import router as ingestion_router
from app.modules.jobs.router import router as jobs_router
from app.modules.memory.router import router as memory_router
from app.modules.recommendations.router import router as recommendations_router
from app.modules.resumes.router import router as resumes_router
from app.modules.search.router import router as search_router
from app.modules.tailoring.router import router as tailoring_router

api_v1_router = APIRouter()
api_v1_router.include_router(auth_router)
api_v1_router.include_router(candidates_router)
api_v1_router.include_router(resumes_router)
api_v1_router.include_router(jobs_router)
api_v1_router.include_router(ingestion_router)
api_v1_router.include_router(search_router)
api_v1_router.include_router(recommendations_router)
api_v1_router.include_router(evaluation_router)
api_v1_router.include_router(memory_router)
api_v1_router.include_router(agent_router)
api_v1_router.include_router(tailoring_router)


@api_v1_router.get("/info", tags=["system"])
async def api_info() -> dict[str, str]:
    """Return API version metadata."""
    return {"api_version": "v1", "platform": "CareerOS"}
