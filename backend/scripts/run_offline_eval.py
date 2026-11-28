"""Reproducible offline IR & ranking evaluation CLI script.

Evaluates keyword, vector, hybrid, and hybrid_rerank modes against labelled
queries in PostgreSQL (`eval_queries` & `eval_judgments`) and prints a JSON
and Markdown comparison report without fabricating results.
"""

import argparse
import asyncio
import json
from pathlib import Path

from app.core.config import get_settings
from app.db.session import AsyncSessionLocal
from app.modules.evaluation.schemas import EvalCompareRequest
from app.modules.evaluation.service import EvaluationService


async def _run(k: int, prefix: str, output: Path | None) -> int:
    settings = get_settings()
    async with AsyncSessionLocal() as session:
        service = EvaluationService(session, settings)
        queries = await service.list_queries()
        if not queries:
            print(
                "No labelled evaluation queries found in database. "
                "Create queries via POST /api/v1/evaluation/queries against ingested jobs first."
            )
            return 1

        report = await service.compare_modes(EvalCompareRequest(run_name_prefix=prefix, k=k))
        payload = report.model_dump(mode="json")

        print(f"\n### CareerOS Retrieval Ablation Report (K={k}, Queries={len(queries)})\n")
        print("| Mode | P@K | R@K | NDCG@K | MRR | Violations |")
        print("| :--- | ---: | ---: | ---: | ---: | ---: |")
        for run in report.runs:
            m = run.metrics
            print(
                f"| {run.retrieval_mode} | "
                f"{float(m.get('precision_at_k', 0)):.3f} | "
                f"{float(m.get('recall_at_k', 0)):.3f} | "
                f"{float(m.get('ndcg_at_k', 0)):.3f} | "
                f"{float(m.get('mrr', 0)):.3f} | "
                f"{float(m.get('constraint_violation_rate', 0)):.3f} |"
            )

        if output is not None:
            output.parent.mkdir(parents=True, exist_ok=True)
            output.write_text(json.dumps(payload, indent=2), encoding="utf-8")
            print(f"\nSaved JSON report to {output}")
    return 0


def main() -> None:
    parser = argparse.ArgumentParser(description="Run reproducible CareerOS retrieval evaluation.")
    parser.add_argument("--k", type=int, default=5, help="Cutoff K for P@K, R@K, NDCG@K.")
    parser.add_argument("--prefix", type=str, default="cli-ablation", help="Run name prefix.")
    parser.add_argument("--output", type=Path, default=None, help="Optional JSON output path.")
    args = parser.parse_args()
    raise SystemExit(asyncio.run(_run(args.k, args.prefix, args.output)))


if __name__ == "__main__":
    main()
