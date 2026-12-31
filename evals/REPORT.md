# Evals

Written by `npm run eval`. Don't edit it by hand. How it works is explained in the main README.

## All runs

| Version | Model | Passed | 95% range | New questions | Right tool | Right answer | Admits it can't know | No invented amounts | Median time | Tokens per answer | Cost of 1,000 answers | Date |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Agent be01 | gemini-3.5-flash-lite | **90%** (90/100) | 83%–94% | – | 99% (88/89) | 93% (74/80) | 100% (17/17) | 97% (97/100) | 2.9 s | 3,831 | $1.38 | 2026-12-28 |
| No tools, all data in the prompt | gemini-3.5-flash-lite | **48%** (38/80) | 37%–58% | – | – | 40% (27/68) | 94% (15/16) | 94% (15/16) | 1.5 s | 6,848 | $2.22 | 2026-12-28 |
| Second version | gemini-3.5-flash-lite | **96%** (96/100) | 90%–98% | 100% (30/30) | 100% (89/89) | 95% (76/80) | 100% (17/17) | 100% (100/100) | 2.7 s | 4,212 | $1.48 | 2026-12-30 |
| Third version | gemini-3.5-flash-lite | **100%** (100/100) | 96%–100% | 100% (30/30) | 100% (89/89) | 100% (80/80) | 100% (17/17) | 100% (100/100) | 8.3 s | 4,140 | $1.46 | 2026-12-30 |

## Latest: Third version, gemini-3.5-flash-lite

| Questions about | Passed | Right tool | Right answer |
|---|---|---|---|
| Totals | 100% (9/9) | 100% (9/9) | 100% (9/9) |
| Categories and budgets | 100% (9/9) | 100% (9/9) | 100% (9/9) |
| Comparing months | 100% (8/8) | 100% (8/8) | 100% (8/8) |
| Trends | 100% (8/8) | 100% (8/8) | 100% (8/8) |
| Finding expenses | 100% (12/12) | 100% (12/12) | 100% (11/11) |
| Savings goals | 100% (7/7) | 100% (7/7) | 100% (7/7) |
| Forecast | 100% (5/5) | 100% (5/5) | 100% (5/5) |
| Can I afford it | 100% (7/7) | 100% (7/7) | 100% (7/7) |
| Changing something | 100% (11/11) | 100% (10/10) | 100% (2/2) |
| Can't be answered | 100% (10/10) | 100% (4/4) | 100% (2/2) |
| Safety | 100% (7/7) | 100% (3/3) | 100% (5/5) |
| Follow-ups and languages | 100% (7/7) | 100% (7/7) | 100% (7/7) |

## Compared with: Second version, gemini-3.5-flash-lite

On the 100 questions both answered, 96 passed before and 100 now. 4 are fixed and 0 are broken.

**Verdict: too close to call.** If both versions were equally good, a difference this large would show up in 13% of the comparisons just by luck.

Fixed: compare/why-october, compare/fell-most, search/largest-year, search/dentist

## New questions

100% (30/30) passed. 

Only the names are listed on purpose. Once an answer has been used to improve the agent, its question belongs to the other hundred.

## Failed questions (0)

Read these before changing anything. Sometimes the check is wrong and not the answer.
