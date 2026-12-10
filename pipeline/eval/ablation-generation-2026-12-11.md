# Generation ablation, first run (11 December 2026)

Model `gemini-3.5-flash-lite` for answers and judge; 26 answerable + 6 unanswerable Bengali questions; reranker off.

| Setting | Faithfulness | Citation precision | Links per answer | Answered | Rejected (unanswerable) |
|---|---|---|---|---|---|
| llm-only | 0.649 | 0.000 | 1.84 | 26/26 | 4/6 |
| bm25 | 1.000 | 0.940 | 2.59 | 26/26 | 4/6 |
| hybrid | 1.000 | 0.919 | 2.31 | 26/26 | 5/6 |
| hybrid+gate | 1.000 | 0.934 | 3.31 | 26/26 | 3/6 |
| +cite-check | 1.000 | 1.000 | 3.09 | 26/26 | 3/6 |

Notes:
- The llm-only faithfulness is judged against the hybrid+gate evidence for the same question.
- The first run did not cache the retrieval results. A recompute re-ran the LLM query rewrite and got different evidence, so its citation numbers were invalid and were discarded. The faithfulness and rejection figures above come from the cached judge calls, which saw the first-run evidence. `eval-generation.ts` now caches retrieval too.
- The judge (flash-lite) marked every claim of every RAG answer as supported. It is probably lenient, so faithfulness must be checked against the expert ratings (criterion C3).
