"""Embedding provider abstraction using SentenceTransformers with deterministic fallback."""

import hashlib
import math
import re
from functools import lru_cache
from typing import Any, Protocol

from app.core.config import Settings, get_settings
from app.core.logging import get_logger

logger = get_logger(__name__)

EMBEDDING_DIMENSION = 384
_TOKEN_RE = re.compile(r"[a-z0-9\+\.#]+")


class EmbeddingProvider(Protocol):
    """Interface for text embedding providers."""

    @property
    def dimension(self) -> int: ...

    def embed_text(self, text: str) -> list[float]: ...

    def embed_batch(self, texts: list[str]) -> list[list[float]]: ...


class DeterministicHashEmbedder:
    """Fast, deterministic 384-d n-gram projection embedder for tests and offline fallback."""

    def __init__(self, dimension: int = EMBEDDING_DIMENSION) -> None:
        self._dimension = dimension

    @property
    def dimension(self) -> int:
        return self._dimension

    def embed_text(self, text: str) -> list[float]:
        vec = [0.0] * self._dimension
        tokens = _TOKEN_RE.findall((text or "").lower())
        if not tokens:
            return vec

        # Project unigrams and bigrams into fixed 384-d space using signed hashing
        features = list(tokens) + [f"{tokens[i]}_{tokens[i + 1]}" for i in range(len(tokens) - 1)]
        for feat in features:
            digest = hashlib.blake2b(feat.encode("utf-8"), digest_size=8).digest()
            idx = int.from_bytes(digest[:4], "big") % self._dimension
            sign = 1.0 if (digest[4] & 1) == 0 else -1.0
            vec[idx] += sign

        norm = math.sqrt(sum(v * v for v in vec))
        if norm > 0:
            vec = [v / norm for v in vec]
        return vec

    def embed_batch(self, texts: list[str]) -> list[list[float]]:
        return [self.embed_text(t) for t in texts]


class SentenceTransformerEmbedder:
    """Production SentenceTransformers embedding provider."""

    def __init__(self, model_name: str, dimension: int = EMBEDDING_DIMENSION) -> None:
        from sentence_transformers import SentenceTransformer

        self._model_name = model_name
        self._dimension = dimension
        self._model: Any = SentenceTransformer(model_name)

    @property
    def dimension(self) -> int:
        return self._dimension

    def embed_text(self, text: str) -> list[float]:
        encoded = self._model.encode(text or "", normalize_embeddings=True)
        return [float(x) for x in encoded.tolist()]

    def embed_batch(self, texts: list[str]) -> list[list[float]]:
        encoded = self._model.encode([t or "" for t in texts], normalize_embeddings=True)
        return [[float(x) for x in row] for row in encoded.tolist()]


def cosine_similarity(a: list[float] | None, b: list[float] | None) -> float:
    """Compute normalized cosine similarity clamped to [0.0, 1.0]."""
    if not a or not b or len(a) != len(b):
        return 0.0
    dot = sum(x * y for x, y in zip(a, b, strict=True))
    norm_a = math.sqrt(sum(x * x for x in a))
    norm_b = math.sqrt(sum(y * y for y in b))
    if norm_a == 0.0 or norm_b == 0.0:
        return 0.0
    sim = dot / (norm_a * norm_b)
    return max(0.0, min(1.0, (sim + 1.0) / 2.0 if sim < 0 else sim))


def build_job_embedding_text(
    *,
    title: str,
    company: str,
    required_skills: list[str],
    description_clean: str,
    location: str | None = None,
    remote_type: str = "unknown",
) -> str:
    """Construct canonical text representation for job vector indexing."""
    skills_str = ", ".join(required_skills)
    return (
        f"Title: {title}\nCompany: {company}\nLocation: {location or ''} ({remote_type})\n"
        f"Skills: {skills_str}\nDescription: {description_clean[:3000]}"
    )


def build_profile_embedding_text(
    *,
    headline: str | None,
    current_title: str | None,
    summary: str | None,
    desired_roles: list[str],
    skills: list[dict[str, Any]],
) -> str:
    """Construct canonical text representation for candidate profile vector indexing."""
    skill_names = [str(s.get("name", "")) for s in skills if s.get("name")]
    return (
        f"Headline: {headline or ''}\nTitle: {current_title or ''}\n"
        f"Desired Roles: {', '.join(desired_roles)}\n"
        f"Skills: {', '.join(skill_names)}\nSummary: {(summary or '')[:2000]}"
    )


@lru_cache
def _cached_embedder(model_name: str, use_ml: bool) -> EmbeddingProvider:
    if use_ml:
        try:
            return SentenceTransformerEmbedder(model_name=model_name)
        except Exception as exc:
            logger.warning(
                "sentence_transformers_unavailable_using_deterministic_fallback",
                model=model_name,
                error=str(exc),
            )
    return DeterministicHashEmbedder()


def get_embedding_provider(settings: Settings | None = None) -> EmbeddingProvider:
    """Return configured EmbeddingProvider instance."""
    cfg = settings or get_settings()
    use_ml = cfg.use_ml_models and cfg.app_env != "test"
    return _cached_embedder(cfg.embedding_model, use_ml)
