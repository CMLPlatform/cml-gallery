# Which search fits the gallery?

Use exact-name matching and ranked keywords on the static site. The gallery
has 12 public project records. Search uses the text on each listing, the project
kind, and any reviewed example. The browser does not download a separate index
or send queries to a service. Query links are shareable, filters apply to every
result, and visitors can browse the catalogue without JavaScript.

Checked tool versions on 3 December 2026.

## Options for the catalogue

| Option | Use it when | Trade-off |
| --- | --- | --- |
| Local exact-first keyword ranking | Readers search this list by project name, author or topic. | No separate index or request. Conservative rules can miss a topic phrased without any shared vocabulary. |
| [MiniSearch 7.2.0](https://www.npmjs.com/package/minisearch/v/7.2.0) | The catalogue needs field weights, prefix and typo matching, or suggestions beyond what the local ranker can maintain. | Browser-local and designed for a small in-memory index. Still needs exact-name priority and testing of which partial results to show. |
| [Pagefind 1.6.0](https://github.com/Pagefind/pagefind/releases/tag/v1.6.0) | Readers need to search the full text of project pages or a larger static site. | Builds and chunks a static index and supports filters, weights and excerpts. It is not semantic search. [Pagefind guide](https://pagefind.app/docs/) |
| Hosted or self-hosted search | A larger, frequently updated catalogue needs one index across several sites. | [Algolia NeuralSearch](https://www.algolia.com/products/features/neuralsearch) and [Meilisearch](https://www.meilisearch.com/docs/capabilities/hybrid_search/getting_started) combine keywords and vectors, but require a running service and send queries off the gallery. |

Prefer exact names and identifiers over approximate matches. Apply filters
before showing ranked results. Preserve the catalogue order when the query
is empty. Give readers an actual no-results state if the catalogue cannot
answer the query, rather than always suggesting the nearest project.

## When to try embeddings

First test a browser-local model on the kinds of questions that keyword
search misses. Compute the catalogue vectors at build time and compare the
query vector with them directly. A dozen vectors do not need a vector
database. If the experiment helps, load the model only for a separate search
action. Keep keyword results available while the model loads. Test cold
download size, time to first result, memory use, and ranking on phones.
[Transformers.js 4.3.2](https://github.com/huggingface/transformers.js/releases/tag/4.3.2)
runs ONNX models on the CPU via WebAssembly or uses WebGPU when supported.
Its quantization options depend on the files the model publisher provides.
[Transformers.js documentation](https://huggingface.co/docs/transformers.js/en/index)

| Model | Licence | Published model files and fit |
| --- | --- | --- |
| [Snowflake Arctic Embed XS](https://huggingface.co/Snowflake/snowflake-arctic-embed-xs) | Apache-2.0 | [23 MB INT8 ONNX](https://huggingface.co/Snowflake/snowflake-arctic-embed-xs/tree/main/onnx). A small candidate for English retrieval. |
| [BAAI BGE-small 1.5](https://huggingface.co/BAAI/bge-small-en-v1.5) | MIT | [33.8 MB INT8 ONNX](https://huggingface.co/Xenova/bge-small-en-v1.5/tree/main/onnx). The original gallery trial used the full-precision model, not this browser export. |
| [Multilingual E5-small](https://huggingface.co/intfloat/multilingual-e5-small) | MIT | [118 MB INT8 ONNX](https://huggingface.co/Xenova/multilingual-e5-small/tree/main/onnx). A multilingual candidate if search across languages becomes a requirement. |
| [Potion retrieval 32M](https://huggingface.co/minishlab/potion-retrieval-32M) | MIT | [129 MB ONNX](https://huggingface.co/minishlab/potion-retrieval-32M/tree/main/onnx). Pools static token vectors, so inference is cheap but the published model still has a large download. |
| [EmbeddingGemma 2](https://huggingface.co/google/embeddinggemma-2) | Apache-2.0 | [About 158 MB for q4f16 text inference](https://huggingface.co/onnx-community/embeddinggemma-2-ONNX/tree/main/onnx). The October 2026 release also supports images and audio. Neither modality helps this text-only catalogue. |

These file sizes exclude the runtime and tokenizer. They are not measured
gallery downloads. Editing or quantizing an export can change ranking, so a
browser trial needs its own evaluation.

## What the holdout showed

A second [set of 24 queries](../scripts/search-queries-holdout.json) was
written and judged before running the new ranker. It has six known names,
12 topic searches, and six questions that none of the 12 projects answer.
It is a hand-written test set, not visitor traffic.

| Method | Known item first | Topic first | Topic in first three | No result when none fits |
| --- | ---: | ---: | ---: | ---: |
| Previous literal phrase match | 2/6 | 0/12 | 0/12 | 6/6 |
| v0.1 exact-first keyword ranking | 6/6 | 9/12 | 10/12 | 6/6 |
| Snowflake Arctic Embed XS | 6/6 | 12/12 | 12/12 | 0/6 |
| Multilingual E5-small | 6/6 | 12/12 | 12/12 | 0/6 |
| BGE-small 1.5 | 6/6 | 11/12 | 12/12 | 0/6 |
| Potion retrieval 32M | 6/6 | 9/12 | 12/12 | 0/6 |

The models returned a top result for every query because this test used raw
cosine ranking, with no cutoff. Snowflake and E5 found three additional
topics first, but the keyword ranker did not suggest a project on any of
the six unanswerable searches. E5's strongest scores happened to separate
answerable from unanswerable queries on the holdout. They overlapped on
the [original query set](search-benchmark.md). A cutoff chosen from the
holdout is not a reliable decision.

Snowflake is the first model to test in a browser if keyword discovery
remains a problem. It tied E5 on this set and its separate INT8 export is
about one fifth the size of E5's. On one CPU thread after loading the
publisher's Python weights, median query time was 9.54 ms for Snowflake,
16.3 ms for E5, 17.9 ms for BGE, and 0.21 ms for Potion. These are not
browser inference measurements.

## Short search phrases in v0.1

The catalogue can match an explicit alternative name or phrase such as
“DPP” or “product repair”. An alias matches only a whole query, after
exact DOIs and names. It does not add terms to broader topic searches.

The [six short queries](../scripts/search-queries-aliases.json) that prompted
this change went from 0 to 6 first-place matches. Scores on the original
set and holdout did not change. This fixes those short phrases, not the
broader topic misses.

## Find projects by kind or example

Both the catalogue and the evaluator search the displayed type and example text.
Terms from examples can make a result eligible when they help match at least
half the query's content words, with at least two for a multiword query. A shared
phrase like “machine learning” is not enough to match an exam-grading question.
Exact project names, DOIs, and whole-query aliases still have priority.

The [discovery set](../scripts/search-queries-discovery.json) includes the four
short terms that previously failed and five new research questions. The questions
use details from published examples and are not a measure of visitor behavior.

| Query set and measure | v0.1 fields | With types and examples |
| --- | ---: | ---: |
| Original topic queries, relevant result first | 5/12 | 6/12 |
| Holdout topic queries, relevant result first | 9/12 | 10/12 |
| Discovery browse terms, relevant result first | 0/4 | 4/4 |
| Discovery research questions, relevant result first | 0/5 | 4/5 |
| Unanswerable queries across all three sets, no result | 16/17 | 16/17 |

Known items and aliases still come first in all 21 cases. The new text helps
with questions about the specific examples. The catalogue also finds EXIOBASE
for “find data to trace a supply chain”. At that point it missed “emissions driven by
imported goods”.

## Match whole words and use the reader’s terms

Phrase matches now start and end at word boundaries. A final unfinished
word such as “emission” still works, but “missions” no longer matches
“emissions”. Project summaries use familiar terms such as imports, a
graphical interface and a Raspberry Pi camera where the descriptions
support them.

Compared with the preceding catalogue, relevant first results rose from
10/12 to 11/12 on the previous holdout topics and from 4/5 to 5/5 on the
original discovery topics. The original topic set stayed at 6/12. All 21
known names and aliases still rank first. Correct abstentions rose from
16/17 to 17/17 because “Raspberry Pi” counts as one clue in a longer
query. It still finds r9cam by itself, but is not enough on its own for
a question about carbon dioxide sensors. The previous holdout was already
known when this change was made. The two follow-up queries check the
reported problems and are not a new holdout.

The final copy pass describes what the remaining records actually let readers
do, including comparing product footprints and finding data on herbicides.
All 74 existing queries now found a relevant first result or correctly
returned none. These queries guided the wording, so this is a regression
check, not evidence of accuracy on new visitor queries.

The PR review added twelve new examples before changing the copy again.
Eight of nine topic searches found the right project first, and all three
out-of-scope searches returned no result. EXIOBASE missed the query about
flows between industries and countries. Its summary now names those flows,
which the [EXIOBASE documentation](https://exiobase.eu/about-exiobase/)
describes. The catalogue now also recognises the exact release DOIs shown in citations,
while preserving the project concept DOIs. All 90 queries pass as a regression
check, including four release DOI lookups.

The catalogue also recognises DOI links listed under `links.paper` and exact
GitHub URLs listed under `links.repo`. The paper search does not change which
DOI appears in a project's citation. The regression set now includes 95 queries,
with positive and negative identifier cases.

## Run the comparison

The evaluator uses the same search document as the rendered catalogue. The
document indexes each topic's displayed name once. CI runs
`node scripts/search-eval.mjs --check` after the build and fails on a wrong first
result or an unexpected match. Run it without `--check` for the diagnostic
comparison.

```sh
pnpm build
node scripts/search-eval.mjs
uv run --script scripts/search-benchmark.py --queries holdout --model snowflake
```

Change `--model` to `e5`, `bge`, or `potion` for the other comparisons.
The script pins the model revisions and downloads public weights if they
are not in the local cache. It computes query embeddings locally. Pass
`--model-dir` to use a local copy of that revision.

## How to judge a change

Compare it with the current keyword ranker on known names, topic requests,
and questions the published projects cannot answer. Keep the queries and
relevance judgments separate from ranking changes. Check whether a useful
result appears first or within three results, as well as how often the
ranker correctly shows no answer. Check short identifiers and filter
combinations in the browser. If you move a listed project back to draft,
review any query judgments that name it. The CI check flags those explicitly. The [first trial](search-benchmark.md) found
overlap in model scores for relevant and irrelevant projects, so a raw
cosine cutoff is not a reliable decision on its own.
