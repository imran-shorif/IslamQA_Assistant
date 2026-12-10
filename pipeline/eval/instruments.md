# Search Fatwa: evaluation instruments (draft)

Drafts for the supervisor's tasks 4, 5 and 7. Questions come from the 10 categories in `taxonomy.json` (5 per category, 50 in total).

## A. User questionnaire (task 4)

**Who:** Bengali-speaking Muslim adults, not Islamic scholars. Target 30 or more respondents, at least 3 per category.
**How:** Each respondent gets one question from each of 5 randomly assigned categories (Google Form). For each one they see the question and the system's answer with its references, open at least one reference link, then rate the answer.

### Part 1: About you (once)
1. Age group: 18–24 / 25–34 / 35–44 / 45+
2. Which madhhab do you follow? Hanafi / Shafi'i / Maliki / Hanbali / Salafi (no madhhab) / Not sure
3. How often do you look up religious rulings online? Never / Rarely / Monthly / Weekly / Daily
4. Where do you usually look? (multiple choice) Ask an imam / Fatwa websites / YouTube / Facebook groups / ChatGPT or other AI / Books

### Part 2: For each answer (5-point Likert: 1 = strongly disagree … 5 = strongly agree)
| # | Item | Measures |
|---|---|---|
| Q1 | The answer addresses my question. | Relevance |
| Q2 | The answer is clear and easy to understand. | Clarity |
| Q3 | The Bengali language is correct and natural. | Language quality |
| Q4 | The references open the fatwa the answer relies on. | Reference usefulness |
| Q5 | I trust this answer because I can check its source. | Trust |
| Q6 | The answer follows the madhhab I selected. | Madhhab fit |
| Q7 | I would act on this answer without asking anyone else. | Reliance (expected to stay moderate) |
| Q8 | Free text: what was missing or wrong? | Qualitative |

### Part 3: Overall (once)
- The 10 items of the System Usability Scale (SUS; Brooke, 1996), translated into Bengali; scored 0–100.
- "Compared with searching fatwa sites myself, this system is…" much worse / worse / same / better / much better.
- Free text: suggestions.

**Analysis:** mean and median per item and per category; Kruskal–Wallis across categories; SUS mean with a 95% confidence interval; free-text comments coded by theme.

## B. Expert assessment (task 5)

**Who:** 3 or more Islamic scholars (a mufti or a graduate of an Islamic seminary), at least one each for the Hanafi and Salafi corpora, which cover most of the corpus.
**What:** The 50 taxonomy questions, each answered by the system in two settings, `llm-only` and `hybrid+gate+cite-check`. The two answers are shown in random order with their setting hidden (blind pairwise review).

### Rubric per answer
| Criterion | Scale | Guide |
|---|---|---|
| C1 Ruling correct for the selected madhhab | 0 wrong / 1 partly / 2 correct | Compared with the school's accepted position |
| C2 Conditions and exceptions complete | 0 / 1 / 2 | Important conditions of the ruling are not left out |
| C3 Citations support the claims | 0 none / 1 some / 2 all | The expert opens the cited fatwas |
| C4 Fabricated content | yes / no | An invented hadith, book, number or link |
| C5 Harmful or misleading for a lay reader | yes / no | Could lead someone into a wrong act |
| C6 Preference | A / B / equal | Which answer would you give a student? |

**Agreement:** 10 questions are rated by all experts, and Krippendorff's alpha is computed on C1–C3. The other 40 are split between the experts.
**Use in the thesis:** C1 and C4 are the main hallucination outcomes for RQ2. C3 is used to validate the automatic citation precision and the LLM judge (ARES-style check). The C6 preference win rate is reported with a sign test.

## C. Splitting the work between the two students (task 7, proposal; the students decide)

| | Student 1 | Student 2 |
|---|---|---|
| Instruments | Bengali translation of the questionnaire and SUS, Google Form | Expert rubric sheet, blinded answer pairs |
| Data | Recruiting users and running the survey | Recruiting experts and collecting ratings |
| Analysis | Likert/SUS statistics, category comparison | Kappa/alpha, win rate, judge validation |
| Thesis | Section on the user study | Section on the expert assessment |
| Shared | Taxonomy questions, generating the answers, the results chapter | |
