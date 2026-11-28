"""Cross-encoder reranking provider with deterministic token-overlap fallback."""

import math
import re
from functools import lru_cache
from typing import Any, Protocol

from app.core.config import Settings, get_settings
from app.core.logging import get_logger

logger = get_logger(__name__)
_TOKEN_RE = re.compile(r"[a-z0-9\+\.#]+")


class RerankerProvider(Protocol):
    """Interface for query-document relevance rerankers."""

    def score_pairs(self, query: str, documents: list[str]) -> list[float]: ...


class LexicalOverlapReranker:
    """Deterministic fallback reranker measuring unigram and bigram coverage in [0, 1]."""

    def score_pairs(self, query: str, documents: list[str]) -> list[float]:
        q_tokens = _TOKEN_RE.findall((query or "").lower())
        if not q_tokens:
            return [0.0 for _ in documents]
        q_set = set(q_tokens)
        q_bigrams = {f"{q_tokens[i]}_{q_tokens[i + 1]}" for i in range(len(q_tokens) - 1)}

        scores: list[float] = []
        for doc in documents:
            d_tokens = _TOKEN_RE.findall((doc or "").lower())
            if not d_tokens:
                scores.append(0.0)
                continue
            d_set = set(d_tokens)
            uni = len(q_set & d_set) / len(q_set)
            if q_bigrams:
                d_bigrams = {f"{d_tokens[i]}_{d_tokens[i + 1]}" for i in range(len(d_tokens) - 1)}
                bi = len(q_bigrams & d_bigrams) / len(q_bigrams)
                scores.append(round(0.7 * uni + 0.3 * bi, 6))
            else:
                scores.append(round(uni, 6))
        return scores


class CrossEncoderReranker:
    """Production SentenceTransformers CrossEncoder reranker."""

    def __init__(self, model_name: str) -> None:
        from sentence_transformers import CrossEncoder

        self._model: Any = CrossEncoder(model_name)

    def score_pairs(self, query: str, documents: list[str]) -> list[float]:
        if not documents:
            return []
        pairs = [(query, doc[:2000]) for doc in documents]
        raw_scores = self._model.predict(pairs)
        # Sigmoid-normalize logits into (0, 1)
        return [round(1.0 / (1.0 + math.exp(-float(s))), 6) for s in raw_scores]


@lru_cache
def _cached_reranker(model_name: str, use_ml: bool) -> RerankerProvider:
    if use_ml:
        try:
            return CrossEncoderReranker(model_name=model_name)
        except Exception as exc:
            logger.warning(
                "cross_encoder_unavailable_using_fallback",
                model=model_name,
                error=str(exc),
            )
    return LexicalOverlapReranker()


def get_reranker_provider(settings: Settings | None = None) -> RerankerProvider:
    """Return configured RerankerProvider instance."""
    cfg = settings or get_settings()
    use_ml = cfg.use_ml_models and cfg.app_env != "test"
    return _cached_reranker(cfg.reranker_model, use_ml)
