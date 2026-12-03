# /// script
# requires-python = ">=3.12,<3.16"
# dependencies = ["sentence-transformers==6.3.0", "transformers==5.25.1", "torch==2.15.0+cpu"]
# [[tool.uv.index]]
# name = "pytorch-cpu"
# url = "https://download.pytorch.org/whl/cpu"
# explicit = true
# [tool.uv.sources]
# torch = { index = "pytorch-cpu" }
# ///
"""Compare keyword and embedding methods on the published gallery catalogue."""

import json
import re
from argparse import ArgumentParser
from collections import Counter
from math import log
from pathlib import Path
from statistics import median
from time import perf_counter

from sentence_transformers import SentenceTransformer
from sklearn.feature_extraction.text import ENGLISH_STOP_WORDS
from torch import set_num_threads

ROOT = Path(__file__).resolve().parents[1]
RETRIEVAL_PROMPT = "Represent this sentence for searching relevant passages: "
MODELS = {
    # Model ID, revision, query prefix, document prefix.
    "bge": ("BAAI/bge-small-en-v1.5", "5c38ec7c405ec4b44b94cc5a9bb96e735b38267a", RETRIEVAL_PROMPT, ""),
    "e5": ("intfloat/multilingual-e5-small", "614241f622f53c4eeff9890bdc4f31cfecc418b3", "query: ", "passage: "),
    "potion": ("minishlab/potion-retrieval-32M", "6fc8051fab2a1e0ee76689cf08c853792ac285e7", "", ""),
    "snowflake": (
        "Snowflake/snowflake-arctic-embed-xs",
        "d8c86521100d3556476a063fc2342036d45c106f",
        RETRIEVAL_PROMPT,
        "",
    ),
}
QUERY_SETS = {"trial": "search-queries.json", "holdout": "search-queries-holdout.json"}


def _card_text(project: dict) -> str:
    fields = [project["name"], project["summary"], *project["authors"], *project["tags"]]
    return " ".join(fields + [tag.replace("-", " ") for tag in project["tags"]])


def _tokens(text: str) -> list[str]:
    return [word for word in re.findall(r"[^\W_]+", text.lower()) if word not in ENGLISH_STOP_WORDS]


def _bm25(tally: Counter, terms: set, df: Counter, count: int, avg: float) -> float:
    # Robertson's standard k1=1.2 and b=0.75, with positive IDF.
    length_factor = 1.2 * (0.25 + 0.75 * tally.total() / avg)
    return sum(
        log(1 + (count - df[word] + 0.5) / (df[word] + 0.5)) * (frequency * 2.2) / (frequency + length_factor)
        for word in terms
        if (frequency := tally[word])
    )


def _metrics(rows: list) -> dict:
    positives = [(relevant, ranked) for relevant, ranked in rows if relevant]
    negatives = sum(not relevant for relevant, _ in rows)
    return {
        "hit@1": sum(bool(ranked and ranked[0] in relevant) for relevant, ranked in positives),
        "hit@3": sum(bool(relevant.intersection(ranked[:3])) for relevant, ranked in positives),
        "no answer": sum(not ranked for relevant, ranked in rows if not relevant),
        "queries with answer": len(positives),
        "queries without answer": negatives,
    }


def _main() -> None:
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--model", default="bge", choices=MODELS, help="embedding model to compare")
    parser.add_argument("--queries", default="trial", choices=QUERY_SETS, help="query set to score")
    parser.add_argument("--model-dir", type=Path, help="local copy of the selected model revision")
    args = parser.parse_args()
    model_id, revision, query_prefix, document_prefix = MODELS[args.model]
    projects = json.loads((ROOT / "dist/projects.json").read_text())
    queries = json.loads((Path(__file__).with_name(QUERY_SETS[args.queries])).read_text())
    ids = [project["id"] for project in projects]
    if unknown := {project for rows in queries.values() for _, target in rows for project in target}.difference(ids):
        message = f"Judgments name missing projects: {sorted(unknown)}"
        raise SystemExit(message)

    texts = list(map(_card_text, projects))
    tallies = [Counter(_tokens(text)) for text in texts]
    df = Counter(term for tally in tallies for term in tally)
    avg = sum(tally.total() for tally in tallies) / len(texts)

    set_num_threads(1)
    start = perf_counter()
    model = SentenceTransformer(
        str(args.model_dir.resolve()) if args.model_dir else model_id,
        revision=revision,
        device="cpu",
        local_files_only=args.model_dir is not None,
    )
    init_seconds = perf_counter() - start
    start = perf_counter()
    vectors = model.encode([document_prefix + text for text in texts], normalize_embeddings=True)
    index_seconds = perf_counter() - start

    summary = {}
    timings = []
    similarities = {"answerable": [], "no answer": []}
    for group, rows in queries.items():
        results = {"literal": [], "bm25": [], "embeddings": []}
        for query, relevant in rows:
            expected = set(relevant)
            literal = [id_ for id_, text in zip(ids, texts, strict=True) if query.strip().lower() in text.lower()]
            terms = set(_tokens(query))
            scores = [_bm25(tally, terms, df, len(texts), avg) for tally in tallies]
            lexical = [ids[i] for i in sorted(range(len(ids)), key=lambda i: -scores[i]) if scores[i] > 0]

            start = perf_counter()
            vector = model.encode(query_prefix + query, normalize_embeddings=True)
            semantic = vectors @ vector
            timings.append((perf_counter() - start) * 1000)
            ranked = sorted(range(len(ids)), key=lambda i: -semantic[i])
            similarities["answerable" if expected else "no answer"].append(float(semantic[ranked[0]]))

            for method, ranking in zip(results, (literal, lexical, [ids[i] for i in ranked]), strict=True):
                results[method].append((expected, ranking))
            print(  # noqa: T201
                query,
                json.dumps(
                    {
                        "expected": relevant,
                        "literal": literal[:3],
                        "bm25": lexical[:3],
                        "embeddings": [(ids[i], round(float(semantic[i]), 3)) for i in ranked[:3]],
                    }
                ),
                sep=" | ",
            )

        summary[group] = {method: _metrics(rows) for method, rows in results.items()}

    report = {
        "projects": len(ids),
        "query set": args.queries,
        "model": model_id,
        "revision": revision,
        "model init seconds": round(init_seconds, 2),
        "index seconds": round(index_seconds, 2),
        "median CPU query milliseconds": round(median(timings), 2),
        "embedding top-score range": {
            kind: [round(min(values), 3), round(max(values), 3)] for kind, values in similarities.items()
        },
        "groups": summary,
    }
    print(json.dumps(report, indent=2))  # noqa: T201


if __name__ == "__main__":
    _main()
