# TownHall GPT: handoff (as of Sat 5 Dec 2026, ~22:30 MYT)

## What this is
TownHall GPT is our entry for **AWS CendekiAwan 2026 Stage 2 (GovTech & Social Impact)**. It is a chat assistant where anyone in Malaysia can raise a complaint, enquiry or application in English, Bahasa Melayu, 中文 or தமிழ். It asks follow-up questions, works out which agency is responsible (federal, state, local council or utility), simulates submission (reference `TH-YYYYMMDD-XXXX` plus a tracking timeline) and answers local questions such as garbage schedules. It never shows letter drafts or "how to submit" instructions.

Stage 2 must keep the core idea of our Stage 1 PartyRock app, whose prompt and agency directory we reuse.

## Deadlines
- **Submission:** 12:00 PM MYT, Tue 8 Dec 2026 (aim for 11:00). Deliverables: live URL, pitch deck PDF, demo video (≤ 5 min), via Google Form.
- **Feature freeze:** 17:00, Mon 7 Dec.

## Team
- Me: solo builder of the backend, infra and integration, working with Claude Code.
- Teammate: built the frontend design (dark, Claude-like chat UI with their own question-mark logo). They own the visual design.

## Where things are
- **Live site:** https://dbj7knrngr2md.cloudfront.net (health check: `/api/health`)
- **Repo:** https://github.com/chonkyy/townhall-gpt (public, branch `main`)
- **Key docs in the repo:** `.kiro/specs/townhall-gpt/{requirements,design,tasks}.md` (the plan; design.md is authoritative), `docs/integration-handoff.md` (frontend ↔ backend notes for the teammate), `docs/partyrock/partyrock-export.md` (Stage 1 prompt and directory)

## Architecture
- **Frontend (`web/`):** the teammate's UI (HTML/CSS/JS), built with Vite + TypeScript. React was considered and deferred until after the competition, because a rewrite would cost half a day.
- **Backend (`api/`):** one AWS Lambda (Node 22, TypeScript) behind API Gateway at `/api/*`. It calls Amazon Bedrock with **Claude Haiku 4.5** as the primary model and **Amazon Nova Pro** as the fallback.
- **Infra (`infra/`):** AWS CDK, one stack, region **ap-southeast-5 (Malaysia)**. S3 + CloudFront host the site, DynamoDB stores cases, and S3 stores photos. `npm run deploy` deploys everything with one command.
- **Core design idea:** *the AI collects the details; our code decides the agency.* A rules engine picks the agency from curated data files, so contacts can't be invented and routing can be tested. This is the main upgrade over Stage 1 to pitch.

## Decisions made
1. Keep the teammate's UI; wire it to the real API (Vite + vanilla TS now, React later).
2. Where the teammate's prototype conflicted with the spec, the spec won:
   - No login; cases are tracked by `TH-` reference.
   - No made-up officers or phone numbers; contacts must be verified, with a source.
   - Nationwide routing, not Sarawak-only. Demo areas: Petaling Jaya, Kuala Lumpur, Penang.
   - An "Agency Inbox" demo view is in scope.
3. Voice input stays in the app but won't be shown in the demo video.
4. Everything is labelled as a demo. No government logos. Never ask for IC, bank or password details.

## Done (Day 1, Tasks 1–5) ✅
- AWS access checked. Claude Haiku works (it was briefly blocked by the Anthropic use-case form, then cleared).
- Repo scaffolded, CDK stack deployed, site live.
- `/api/chat` uses the PartyRock prompt verbatim, with prompt caching.
- The teammate's UI talks to the real AI:
  - Removed: the keyword mock, the fake login, the fake officers.
  - Added: a language selector, a demo note, a Retry button and chat history saved across reloads.
- Tested live: an English pothole report (→ MBPJ), a Malay garbage question, an emergency (→ "call 999") and the mobile layout (360 px).
- **Day 1 checkpoint passed.**

## Known problems
- The AI still chooses the agency from memory, as PartyRock did, and sometimes gets it wrong. Live example: "No water in Bayan Lepas" (Penang) was sent to Terengganu's water operator instead of PBAPP. Day 2 fixes this.
- There are no cards, Submit button, reference numbers or tracking yet.
- "My reports" is empty, and "Who handles this?" shows only static examples.

## Cost so far
About **US$0.02** for ~15 AI replies, roughly US$0.0015 per message. The budget is a **US$20** sandbox credit. Nothing runs 24/7 (everything is pay-per-use), and the API is throttled to 10 requests/s. The routing evaluation costs about US$0.20 per run, so use it sparingly.

## Next: Day 2 (Sun 6 Dec), Tasks 6–10
| # | Task | In plain words |
|---|---|---|
| 6 | Data files | Agencies (verified contacts copied from the PartyRock directory), 16 states (water operator, electricity provider, who collects rubbish), local councils with the towns they cover. Check the MBPJ, MBPP and PBAPP contacts on their official sites |
| 7 | Routing rules + tests | e.g. *pothole on a PJ town road → MBPJ*, *water in Penang → PBAPP*, *rubbish in KL → SWCorp*, *federal road → JKR*, *family matter → Legal Aid/JKM, not submittable*; ≥ 30 automatic test cases (free, no AI) |
| 8 | AI tools | The AI fills in a structured case through tools (`update_case`, `flag_emergency`, `ready_to_confirm`) instead of naming agencies itself. The agency directory is removed from the prompt. IC and card numbers are masked |
| 9 | Chat cards | Red emergency banner, agency card (badge, reason, contacts, Verified/Suggested), confirm card with Submit/Edit |
| 10 | Submit + tracking | Save the case in DynamoDB, issue `TH-YYYYMMDD-XXXX`, and turn "My reports" into a tracking page with a status timeline |

**Day 2 checkpoint:** on the live site, a pothole in SS2 PJ goes chat → MBPJ card → confirm → submit → reference → tracking timeline. Emergencies still show 999.

## Later
- **Day 3 (Mon 7 Dec, freeze at 17:00):**
  - garbage-schedule cards with sample data for TTDI, SS2 and George Town
  - Agency Inbox view (the agency updates the status; the citizen sees it change)
  - photo upload
  - routing accuracy evaluation (target ≥ 90 %)
  - polish
  - record the demo video
- **Tue 8 Dec morning:** pitch deck PDF, final video edit, checks, submit by 11:00.

## Demo script (video)
- **A:** a pothole on Jalan SS2/24, PJ → MBPJ → submit → track → Agency Inbox updates the status.
- **B:** "Bila lori sampah datang ke Taman Tun Dr Ismail?" (Malay) → schedule → report a missed collection → SWCorp.
- **C:** no water in Bayan Lepas → PBAPP. Cameo: "someone collapsed, not breathing" → 999 banner.

## Questions I may want to discuss
- Pitch deck structure and the "fresh idea" angle (deterministic routing; one front door for every agency).
- How to explain the model choice (Haiku: fast, cheap, multilingual; Nova fallback) and the unit economics (~US$0.015–0.06 per complaint).
- What to cut first if time runs short: inbox detail panel → photos → Penang data.
