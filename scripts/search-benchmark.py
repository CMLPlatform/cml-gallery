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
"""Compare three search methods with the published gallery catalogue."""

import json
import re
from collections import Counter
from math import log
from pathlib import Path
from statistics import median
from time import perf_counter

from sentence_transformers import SentenceTransformer
from sklearn.feature_extraction.text import ENGLISH_STOP_WORDS
from torch import set_num_threads

ROOT = Path(__file__).resolve().parents[1]
MODEL = "BAAI/bge-small-en-v1.5"
REVISION = "5c38ec7c405ec4b44b94cc5a9bb96e735b38267a"
PROMPT = "Represent this sentence for searching relevant passages: "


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
    projects = json.loads((ROOT / "dist/projects.json").read_text())
    queries = json.loads((Path(__file__).with_name("search-queries.json")).read_text())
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
    model = SentenceTransformer(MODEL, revision=REVISION, device="cpu")
    init_seconds = perf_counter() - start
    start = perf_counter()
    vectors = model.encode(texts, normalize_embeddings=True)
    index_seconds = perf_counter() - start

    summary = {}
    timings = []
    similarities = {"answerable": [], "no answer": []}
    for group, rows in queries.items():
        results = {"literal": [], "bm25": [], "bge": []}
        for query, relevant in rows:
            expected = set(relevant)
            literal = [id_ for id_, text in zip(ids, texts, strict=True) if query.strip().lower() in text.lower()]
            terms = set(_tokens(query))
            scores = [_bm25(tally, terms, df, len(texts), avg) for tally in tallies]
            lexical = [ids[i] for i in sorted(range(len(ids)), key=lambda i: -scores[i]) if scores[i] > 0]

            start = perf_counter()
            vector = model.encode(query, prompt=PROMPT, normalize_embeddings=True)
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
                        "bge": [(ids[i], round(float(semantic[i]), 3)) for i in ranked[:3]],
                    }
                ),
                sep=" | ",
            )

        summary[group] = {method: _metrics(rows) for method, rows in results.items()}

    report = {
        "projects": len(ids),
        "model": MODEL,
        "revision": REVISION,
        "model init seconds": round(init_seconds, 2),
        "index seconds": round(index_seconds, 2),
        "median CPU query milliseconds": round(median(timings), 2),
        "BGE top-score range": {
            kind: [round(min(values), 3), round(max(values), 3)] for kind, values in similarities.items()
        },
        "groups": summary,
    }
    print(json.dumps(report, indent=2))  # noqa: T201


if __name__ == "__main__":
    _main()
