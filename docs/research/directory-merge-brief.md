# Brief: merging the agency directory spreadsheet (for a new planning session)

Written Sun 6 Dec 2026, ~14:30 MYT. Status: **planned, not started. Do it after Task 8, before the 17:00 Mon 7 Dec freeze.**

## Decisions (planning session, 6 Dec)
- **Timing:** after Task 8, not on today's critical path.
- **Verified:** any official source counts: a `.gov.my` page (second-hand state/KPKT directories too) or the operator's own site. SAINS (`NSN-026`) and SATU (`TRG-021`) stay name + website only.
- **Contacts:** store all of them, ordered hotline → WhatsApp → portal/app → phone 1/2 → email 1/2 (website in `website`). The Task 9 AgencyCard shows the first 3 plus "More contacts".
- **Scope:** Local + Utility rows only (skip DBKL/Labuan sub-departments). Ignore Complaint Categories. Federal branches are post-competition.
- **Demo four** (MBPJ, MBPP, DBKL, PBAPP): keep the 6 Dec contacts and sources. Add sheet contacts only if confirmed (MBPP `aduan@mbpp.gov.my` only if its complaint page shows it).
- **Kelantan KUM:** name-only in `agencies.json`, no routing rule.
- **Converter:** export the Directory sheet once to `docs/research/agency-directory.csv`, then a re-runnable `scripts/import-directory.ts` (npx tsx). Commit the xlsx in `docs/research/`.
- **Routing additions:** Sabah sewage → `jpp-sabah`; Sarawak water gets `jbalb` as secondary. Each gets a `route.test.ts` row.
- **Alias collisions:** demote to `weakAliases`, don't delete.

## Context
- Tasks 6 (data files) and 7 (routing engine + tests) are done: commits `0c1c144`, `e79c96d`, not pushed yet. 70 tests pass.
- Next on the critical path is **Task 8** (AI tools). The Day 2 checkpoint needs Tasks 8–10. Data and routing freeze at 17:00 Mon 7 Dec.
- The teammate/owner researched a full directory: `TownHall GPT – Malaysian Agency Directory.xlsx` in the repo root (untracked).

## The spreadsheet
Sheets: `Directory` (432 rows), `Summary` (formulas), `Gaps` (research notes per row).
Columns: ID (e.g. `JHR-001`), State, Agency Name (Malay), Agency Name (English), Level, Complaint Categories, Phone 1, Phone 2, Hotline / Toll-free, WhatsApp, Email 1, Email 2, Website, Complaint Portal / App, Address, Operating Hours, Source URL, Notes. Missing values are the string `NOT FOUND`.

| Level | Rows | Relevance |
|---|---|---|
| Local (councils) | 117 | High: contacts for our 63 councils + ~55 councils we don't have. Includes DBKL and Labuan sub-departments (skip those) |
| Utility | 57 | High: every water operator, SESB, Sarawak Energy, IWK branches, waste contractors (Alam Flora, SWM, E-Idaman, KDEB) |
| State | 96 | Low now: no routing rule targets state departments |
| Federal-branch | 154 | Later: state branches of JPJ, PDRM, JKR etc. We route to HQ; branches would be a new feature |
| HQ | 8 | Cross-check only; PartyRock contacts stay |

Reading it: there's no openpyxl on the system. I used a scratch venv (`python3 -m venv … && pip install openpyxl`). A converter script could live in `scripts/` and use the same approach, or the sheet can be exported to CSV once.

## Quality findings
- All source URLs are on `.my` domains, mostly `.gov.my` or the operator's own site.
- 172 of the 174 Local + Utility rows pass the "official source" rule. They fail for:
  - `NSN-026` SAINS: the source is a Google Play listing → keep name-only
  - `TRG-021` SATU: the source is a Malaysiakini article → keep name-only
- Some sources are a state or KPKT directory rather than the agency's own page (e.g. `jkt.kpkt.gov.my`, `selangor.gov.my`, `mufti.perak.gov.my` PDF for LAP, `pl.gov.my` for Labuan water). These are official but second-hand. Decide whether that counts as verified.
- The rows for MBPJ, MBPP, DBKL and PBAPP match the contacts verified on 6 Dec. MBPP's complaint email from the sheet is `aduan@mbpp.gov.my`, but its source URL is a mayor-profile page, so re-check it.
- The JKM HQ phone is 03-8000 8000, the same number as BPA. It's probably the shared government line. Not needed, since PartyRock JKM stays.

## Corrections to our current data
- Perlis water: **Syarikat Air Perlis (SAP)** (we have a generic name)
- Labuan water: **Jabatan Bekalan Air Labuan (JBA Labuan)**
- Sarawak water: **Sarawak Water Sdn Bhd** + **JBALB** (rural). We currently have a generic "Sarawak water supply authority"
- Penampang: **Majlis Perbandaran** Penampang (we have Majlis Daerah)
- Sabah sewerage: **JPP Sabah** (Jabatan Perkhidmatan Pembetungan Sabah), not the council → a new routing rule plus a test row
- Kelantan: Kelantan Utilities Mubaarakan (KUM) appears as a utility. Its role is unclear; check before using it for sewage
- Kajang and Selayang are still Majlis Perbandaran (our names are right)

## Proposed plan (from the last session; re-plan before starting)
1. A converter (`scripts/import-directory.ts` or Python) maps Local + Utility rows to `councils.json` / `agencies.json`.
   - Contacts: Phone 1/2, Hotline, WhatsApp, Email 1/2, Portal/App, Website
   - Set `verified: true`, `source` = Source URL, `verifiedAt` = research date
   - Skip `NOT FOUND`, and keep the existing ids
2. Add the missing councils, with the town in each council's name as an alias (e.g. "Majlis Daerah Baling" → `baling`).
3. Apply the corrections above, add the Sabah sewage rule plus a test, and keep SAINS and SATU name-only.
4. Contacts: decide whether to keep the 6 Dec verified values for MBPJ, MBPP, DBKL and PBAPP or replace them with the sheet's (they agree).
5. Keep `data.test.ts` green (unique ids and aliases, verified ⇒ source). `npm test`, then commit. Move the xlsx to `docs/research/` and commit it as the evidence trail.
6. Add a change-log line in `docs/integration-handoff.md`.

Estimate: 30–45 min, no Bedrock cost.

## Open questions for the planning session
- Do it before or after Task 8? Task 8 is on today's critical path.
- Do second-hand official sources (a state or KPKT directory) count as `verified`?
- Which contacts to show on cards: all of them, or the top 3 (hotline, WhatsApp, portal)? Cards could get long.
- Use the sheet's `Complaint Categories` column at all? It isn't needed for routing, so probably not.
- Federal branches (e.g. "JPJ Johor") as secondary contacts: post-competition, or Day 3 if there's time?
