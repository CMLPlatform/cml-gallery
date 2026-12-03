# Gallery search trial

This trial compared the original literal phrase match with ranked keywords
and BGE-small. The [December follow-up](search-options.md) tested exact-first
keyword ranking and three more models on a second set of queries.

Both ranked approaches found a relevant project first on 7 of 12 topic
searches. The embedding model found one more in the first three but suggested
a result on every search the gallery could not answer.

| Method | Known item first | Topic first | Topic in first three | No result when none fits |
|---|---:|---:|---:|---:|
| Original literal phrase match | 5/6 | 0/12 | 0/12 | 6/6 |
| BM25 keyword ranking | 5/6 | 7/12 | 9/12 | 3/6 |
| BGE-small embeddings | 4/6 | 7/12 | 10/12 | 0/6 |

Both ranked methods found all six known items within the first three. The
literal match missed “ramascene explorer” because the catalogue spells it
“RaMa-Scene Explorer”. The embedding model put r9cam above R9lab for “r9lab”
and the base RaMa-Scene project above the Explorer for “RaMa-Scene Explorer”.

The embedding model found r9cam first for “automate taking teardown pictures at
a workbench”, which both text methods missed. It also suggested Dutch Pesticide
Atlas for “predicting flood risk for Dutch rivers”. Its top cosine score was
0.604 for the useful camera result and 0.687 for the irrelevant flood result.
The highest scores for answerable and unanswerable searches overlap, so a
single score cutoff would not preserve the useful results and reject all six
unanswerable queries.

## Run it

```sh
pnpm build
uv run --script scripts/search-benchmark.py
```

The benchmark uses the 12 public entries in the site's `dist/projects.json`,
including entries marked as proposals but excluding unpublished drafts. The 24
English [queries and relevant project IDs](../scripts/search-queries.json) were
written and fixed before running any ranking. They exercise six known-item
lookups, twelve topic or task searches, and six searches with no relevant
project among the published entries. They are hand-written examples, not
collected visitor queries. “In first three” means at least one of the judged
relevant projects appears there, not that every suggestion is relevant.

Each method used the project's name, summary, authors and tags. The first
method used the full typed phrase and site ordering. BM25 ranked projects by
matched terms after removing common English words. Embeddings ranked by cosine
similarity and used the publisher's retrieval prompt only on queries. A raw embedding ranker always returns something, so the
table measures that behaviour without choosing a score cutoff after seeing the
answers.

The script uses the pinned [BGE-small-en-v1.5 model](https://huggingface.co/BAAI/bge-small-en-v1.5/tree/5c38ec7c405ec4b44b94cc5a9bb96e735b38267a).
The first run may download dependencies and model files. It does not send
project text or query text to an inference service. The cached 133 MB weights
loaded in about 0.2 s, and median query time was 19 ms on one CPU thread after
load. That is a local Python measurement, not a browser download or inference
estimate.

This set is small and judged by one person. In particular, it does not isolate
whether ranking page descriptions, adding common aliases, or changing the
display of approximate matches matters more than the ranker. Compare those
changes on a fresh set before adopting either ranker in the gallery.
