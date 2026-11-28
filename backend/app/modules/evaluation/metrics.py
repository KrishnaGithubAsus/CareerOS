"""Information Retrieval and recommendation evaluation metrics."""

import math
from uuid import UUID


def precision_at_k(ranked_ids: list[UUID], relevant_ids: set[UUID], k: int) -> float:
    """Compute Precision@K for binary relevance."""
    if k <= 0:
        return 0.0
    top_k = ranked_ids[:k]
    if not top_k:
        return 0.0
    hits = sum(1 for item_id in top_k if item_id in relevant_ids)
    return round(hits / k, 6)


def recall_at_k(ranked_ids: list[UUID], relevant_ids: set[UUID], k: int) -> float:
    """Compute Recall@K for binary relevance."""
    if k <= 0 or not relevant_ids:
        return 0.0
    top_k = ranked_ids[:k]
    hits = sum(1 for item_id in top_k if item_id in relevant_ids)
    return round(hits / len(relevant_ids), 6)


def ndcg_at_k(ranked_ids: list[UUID], relevance_grades: dict[UUID, int], k: int) -> float:
    """Compute Normalized Discounted Cumulative Gain (NDCG@K) for graded relevance (0..3)."""
    if k <= 0:
        return 0.0
    top_k = ranked_ids[:k]

    def _dcg(rels: list[int]) -> float:
        return float(
            sum(((2**rel) - 1) / math.log2(idx + 2) for idx, rel in enumerate(rels) if rel > 0)
        )

    actual_rels = [max(0, relevance_grades.get(item_id, 0)) for item_id in top_k]
    ideal_rels = sorted((max(0, r) for r in relevance_grades.values()), reverse=True)[:k]
    idcg = _dcg(ideal_rels)
    if idcg == 0.0:
        return 0.0
    return round(_dcg(actual_rels) / idcg, 6)


def mrr(ranked_ids: list[UUID], relevant_ids: set[UUID]) -> float:
    """Compute Mean Reciprocal Rank (single-query reciprocal rank)."""
    for idx, item_id in enumerate(ranked_ids, start=1):
        if item_id in relevant_ids:
            return round(1.0 / idx, 6)
    return 0.0


def aggregate_query_metrics(per_query: list[dict[str, float]]) -> dict[str, float]:
    """Average metric dictionaries across evaluation queries."""
    if not per_query:
        return {
            "precision_at_k": 0.0,
            "recall_at_k": 0.0,
            "ndcg_at_k": 0.0,
            "mrr": 0.0,
            "constraint_violation_rate": 0.0,
            "query_count": 0.0,
        }
    keys = ["precision_at_k", "recall_at_k", "ndcg_at_k", "mrr", "constraint_violation_rate"]
    result = {
        key: round(sum(row.get(key, 0.0) for row in per_query) / len(per_query), 6)
        for key in keys
    }
    result["query_count"] = float(len(per_query))
    return result
