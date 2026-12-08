# Implementation Plan: TownHall GPT (Stage 2)

Hard deadline: **12:00 PM MYT, Tue 8 Dec 2026**. Target: submit by 11:00. Feature freeze: **17:00, 7 Dec**.
Each task takes 1–3 h. Do them in order. Don't start "nice if time" work before the Day 3 checkpoint passes.
Builder: solo, using Claude Code. Spec: `requirements.md`, `design.md`.

---

## Day 1: Sat 5 Dec (afternoon and evening). Riskiest infrastructure first

- [x] 1. AWS access check and model choice (≈1 h)
  - Install the AWS CLI (`sudo pacman -S --needed aws-cli-v2`) and run `aws configure sso --profile thgpt` (start URL and SSO region from the sandbox email; default region `ap-southeast-5`)
  - Run `AWS_PROFILE=thgpt ./scripts/check-aws.sh`. Record the Haiku inference profile ID, a Nova fallback ID and any service FAILs in CLAUDE.md
  - If Claude isn't reachable: switch to Nova as the primary and note it in design.md §6.1
  - _Requirements: 12.1, 12.2, 13.1_

- [x] 2. Repo scaffold (≈1 h)
  - `git init`, `.gitignore` (node_modules, dist, cdk.out, .env*, *.pem), npm workspaces `web`, `api`, `infra`
  - `web`: Vite + React + TS + Tailwind + react-router. `api`: TS, vitest, esbuild via CDK. `infra`: CDK v2 TS app
  - Root scripts: `dev`, `test`, `build`, `deploy`, `eval`
  - Create a **private** GitHub repo and push
  - _Requirements: 12.3, 12.4_

- [x] 3. CDK stack skeleton and first live deploy (≈2–3 h)
  - Stack per design.md §8: Cases table + GSI, PhotoBucket, ApiFn, HttpApi (throttled), WebBucket + CloudFront (`/api/*` behaviour, SPA error responses), BucketDeployment, `AppUrl` output
  - ApiFn IAM: DynamoDB table, PhotoBucket, Bedrock foundation-model **and** inference-profile ARNs
  - `api/src/handler.ts` router with `GET /api/health`
  - `npx cdk bootstrap` (once), then `npm run deploy`. Open `AppUrl`: the placeholder page loads and `/api/health` returns ok
  - If bootstrap or IAM fails: follow the fallback in design.md §11 **now**, not on Day 3
  - _Requirements: 12.1, 12.4, 12.5, 12.6_

- [x] 4. Bedrock client and chat endpoint at PartyRock parity (≈2 h)
  - `bedrock.ts`: Converse wrapper (model ID from env, temperature 0.3, maxTokens 700, 12 s timeout, retry once, then the fallback model, cachePoint if supported)
  - `systemPrompt.ts`: port the PartyRock prompt **verbatim for now**, directory included (tools come on Day 2)
  - `POST /api/chat` (stateless: messages + caseState + preferredLanguage), input caps (2,000 chars, 40 messages)
  - `local.ts` dev server. Test locally in EN and BM, plus one emergency message
  - _Requirements: 1.2–1.6, 2.1, 2.2, 12.2, 13.1_

- [x] 5. Wire the teammate's chat UI to the API and deploy (≈2 h)
  - The teammate's UI (`web/`, Vite + vanilla TS) replaces the planned React ChatPage. `web/src/api.ts` (typed client, `window.THApi`) calls `POST /api/chat` from `handleText` in `web/src/legacy/app.js`
  - Removed: keyword mock (`mock-api.js`, `data.js`, `data-garbage.js`), login gate, auth modal, user block, made-up officers, seed reports, fake "Use my location"
  - Added: per-conversation `messages` + `caseState` in sessionStorage, language dropdown (also sets dictation/voice language), demo note under the composer, Retry on errors, safe markdown rendering of replies, demo openers from design.md §10
  - Checked at 360 px and on desktop; `npm run deploy`
  - _Requirements: 1.1, 1.3, 10.4, 11.1, 11.3_

**✅ Day 1 demo-ready checkpoint:** on the **live CloudFront URL**, you can chat with TownHall GPT in English and BM. It asks follow-up questions one at a time, names an agency (from the prompt directory, as in PartyRock), and answers an emergency message with 999. *This already counts as a valid submission if everything after it fails.*

---

## Day 2: Sun 6 Dec. Routing, cases, tracking

- [x] 6. Directory data (≈2–3 h)
  - `agencies.json`: port **every** PartyRock directory entry with its contacts verbatim (`verified: true`, `source: "PartyRock directory"`). Add SESB, Sarawak Energy, PBAPP, Ranhill SAJ and other state water operators **by name only**, unless verified
  - `states.json`: all 16 entries (region, water operator, electricity, `wasteBy`, `iwk`)
  - `councils.json`: all PBTs by state (names; `verified: false` except the demo councils). Deep aliases for **DBKL** (TTDI, Bangsar, Cheras-KL, Kepong, Setapak, Bukit Bintang, KLCC, Jalan Tun Razak …), **MBPJ** (SS2, Damansara Utama, Kelana Jaya, Section 14, Ara Damansara …) and **MBPP** (George Town, Bayan Lepas, Air Itam, Tanjung Bungah, Gelugor …)
  - Verify the contacts for MBPJ, MBPP and PBAPP on their official sites (record the `source` URL). If you can't verify one, show only its website
  - _Requirements: 4.2, 4.3, 4.6_

- [x] 7. Routing engine and tests (≈2 h)
  - `route.ts` per design.md §5 (state resolution, council resolution, category rule table, confidence)
  - `route.test.ts`: ≥ 30 table cases covering every category; at least JHR, KDH, PNG, SGR, KUL, SBH, SWK plus one unknown town ("suggested"). Include: PJ rubbish → MBPJ, KL rubbish → SWCorp, Johor rubbish → SWCorp, Kuching power → Sarawak Energy, KL traffic light → KLCCC, federal road → JKR, family → not applicable
  - `npm test` green
  - _Requirements: 4.1–4.5, 4.8, 4.9_

- [x] 8. Tools and tool loop (≈2–3 h)
  - `tools.ts`: `flag_emergency`, `update_case`, `ready_to_confirm` (design.md §6.3); loop of at most 4 iterations; malformed-call handling
  - Update `systemPrompt.ts` per design.md §6.4 (remove the directory, require tool use, no contacts in the text)
  - `redact.ts`: IC and card masking plus a redaction notice
  - Return `{reply, blocks, caseState}`. Test the 3 demo openers locally
  - _Requirements: 2.1–2.3, 3.1–3.5, 4.1, 4.4, 4.5, 10.1, 10.2, 13.2, 13.3_

- [x] 9. Cards UI (≈2 h). Render `blocks` inside the chat with the existing `.card`/`.kv`/`.chips`/`.pill` classes and `data-*` handlers (chats are restored from innerHTML)
  - AgencyCard shows the first 3 contacts plus a "More contacts" toggle (the directory merge stores every contact, ordered hotline → WhatsApp → portal → phone → email)
  - EmergencyBanner (tel: links), AgencyCard (level badge, reason, contact chips, Verified/Suggested), ConfirmCard (Submit/Edit, optional contact fields, typed-"yes" → Submit)
  - Not-applicable state for family matters (Legal Aid + JKM card, no Submit)
  - _Requirements: 2.3, 3.5, 4.7, 5.1, 5.2, 10.3_

- [x] 10. Cases, submission and tracking (≈2–3 h)
  - `ref.ts` (`TH-YYYYMMDD-XXXX`, MYT, conditional put), `store.ts` (DynamoDB with an in-memory fallback), `status.ts` (lazy RECEIVED)
  - `POST /api/cases`, `GET /api/cases/{ref}`; SUBMITTED and ROUTED events
  - SubmittedCard (4-language templates, copy ref, Track button, DEMO label). Reuse the teammate's `.pipeline` animation, ending with the **routed agency name** (never an officer)
  - Track = the "My reports" view (+ detail view with `.steps`/`.feed`): ref input, recent refs (localStorage), timeline, 10 s polling, not-found state
  - Unit tests: ref format, lazy status
  - `npm run deploy`
  - _Requirements: 5.3–5.6, 6.1–6.7_

**✅ Day 2 demo-ready checkpoint:** on the **live URL**, Scenario A works end to end without the photo and the inbox. Pothole in SS2 PJ → follow-up questions → MBPJ Agency Card → Confirm → Submit → ref → Track page timeline. `npm test` is green. Emergency banner works.

---

## Day 3: Mon 7 Dec. Complete the 3 scenarios, polish, record. **Freeze at 17:00**

- [x] 10A. Agency directory and delivery channels (7 Dec)
  - `data/agency-directory.csv` → `scripts/import-directory.ts` → `api/src/data/directory.json` (432 rows, each with `delivery`); `dirId` links from agencies/councils; routing unchanged
  - Agency/Confirm Card "Delivered via" line (EN/BM/中文/தமிழ்); handoff channels get a "Send it yourself" step after submit; Emergency → Call 999, MACC → official channels only, no case
  - Tests: 432 rows with a channel, spot checks (SWK-005, SGR-032, PNG-012, PNG-020), JSON in sync with CSV, handoff case notes, blocked channels get no confirm card
  - _Requirements: 5A.1–5A.6_

- [x] 11. Local info enquiries (≈2 h)
  - `schedules.json`: sample schedules for TTDI, Bangsar, Kepong (KL / Alam Flora); SS2, Damansara Utama, Kelana Jaya (PJ / KDEB for MBPJ); George Town, Bayan Lepas (MBPP). All `sample: true`
  - `lookup_local_info` tool, InfoCard ("Sample schedule" tag, follow-up "Report missed collection" that keeps the location), demo-data fallback in the prompt
  - Check Scenario B in BM locally
  - _Requirements: 8.1–8.4_

- [x] ~~12. Agency Inbox~~ **Replaced 7 Dec by 12A** (an email loop shows the agency side with the tool agencies already use, without a login-less fake portal)

- [x] 12A. Agency email loop (7 Dec)
  - SESv2 case email for `Email`-channel agencies, always to `DEMO_AGENCY_INBOX` ("Would be delivered to: …", "Demo – not sent to the agency"); HTML + text; failures logged, never block the citizen
  - Signed 7-day links (HMAC-SHA256) → `/respond/{ref}`: summary, status, note, Submit → `POST /api/cases/{ref}/events`; Track updates within 10 s
  - `.env.deploy` (git-ignored) → Lambda env; `ses:SendEmail` on the ap-southeast-1 identities
  - _Requirements: 6.5, 7.1–7.5_

- [x] 13. Photo attachments (≈2 h)
  - `POST /api/uploads` (presigned PUT, type and size limits), composer photo button (camera/gallery, max 3), thumbnails in the ConfirmCard, presigned GET on Track and in the Inbox
  - _Requirements: 9.1–9.3_

- [x] 14. Routing eval and Scenario C check (≈1.5 h). **Result 7 Dec: 29/30 = 96.7 % (Haiku 4.5), 30/30 after a Tamil alias fix; see docs/eval-results.md**
  - `scripts/eval-routing.ts`: 30 one-shot user messages (EN/BM/ZH/TA, many states) → `/api/chat` → compare `caseState.routing.primary.id` with the expected value; print accuracy. Target ≥ 90 %. Fix prompt or rules, then rerun (about USD 0.2 per run)
  - Check Scenario C (Bayan Lepas water → PBAPP) and the emergency cameo on the live URL
  - Save the accuracy number for the deck
  - _Requirements: 4.9, 13.4_

- [x] 15. Polish and hardening (≈2 h). **Done 7 Dec**: contact post-filter (`contactFilter.ts`), footer wording, maxlength, contrast fixes, mobile menu button, contact-request prompt rule; caps (2,000 chars / 40 msgs → 400) and throttling (10 rps / 20 burst) confirmed on the live API; deployed
- [x] 15A. Agency logos and office maps (7 Dec). `data/agency-directory.csv` gained 6 logo/maps columns; `officeFor(dirId)` adds `logoUrl`, `mapsUrl`, `mapsEmbedUrl` (full-address rows only) and `officeAddress` to `AgencyRef`; the agency card shows the logo (initials badge without a directory row) and an embedded office map
  - Mobile and desktop layout pass, empty and error states, EN/BM UI strings, demo labels and footer, keyboard/contrast check
  - Contact post-filter in the assistant text (design.md §11) if the eval showed leaks
  - Confirm the caps and throttling; `npm run deploy`
  - _Requirements: 10.4, 11.1–11.5, 12.5_

- [x] 15B. Mobile responsive sweep (8 Dec, early morning, CSS only, scoped to ≤ 800 px)
  - Phase 0: sidebar drawer restored (`position: fixed` was overridden by the glass block), scrim + close on tap, `100dvh` + safe areas, 16 px inputs (no iOS zoom)
  - Phase 1: every view at 360/390/430 px: home, chat + cards, My reports/Track, Who handles this?, Agency Inbox, modals, toast, voice
  - Phase 2: tap targets ≥ 40 px, landscape, hover-only controls; desktop regression screenshots

- [ ] 16. 🧊 FEATURE FREEZE 17:00. Rehearse and record (≈2–3 h)
  - Run the demo script (design.md §10) twice on the **live URL** in a fresh incognito window. Fix only blockers
  - Capture product screenshots (no URLs with tokens, no AWS console with account IDs or keys)
  - Record the demo video (≤ 5 min, voiceover or captions): problem hook (15 s) → Scenario A → B → C plus emergency → architecture (30 s) → impact (15 s)
  - `git push`
  - _Requirements: all MVP_

**✅ Day 3 demo-ready checkpoint:** all 3 scenarios plus the emergency cameo pass on the live URL; the raw video is recorded; the code is pushed. *Only now:* nice-if-time items (Letter Explainer → photo vision → hotspot grouping), each followed by redeploy and retest of Scenario A.

---

## Tue 8 Dec morning: package and submit (deadline 12:00, target 11:00)

- [ ] 17. Pitch deck PDF (08:00–09:30)
  - Slides per seminar notes: Problem & who has it → Solution & fresh idea (deterministic routing, one front door, auto-submit + tracking) → Architecture diagram + model justification (Haiku: speed, cost, multilingual tool use; Nova fallback; why not Opus) → Screenshots → Impact & real-life adopters (BPA/SISPAA, PBTs like MBPJ/DBKL, residents' associations, MPs' service centres) → Scalability & unit economics (design.md §6.5; serverless, pay-per-use, about USD 0.015–0.06 per complaint) → One-line takeaway
  - Include the routing accuracy from Task 14. No credentials in screenshots
  - Export as PDF

- [ ] 18. Final video edit and upload (09:30–10:15)
  - Trim to ≤ 5:00, add captions, upload (unlisted YouTube or Drive with link sharing), check the link in incognito

- [ ] 19. Final checks (10:15–10:45)
  - Secret scan: `git grep -nE 'AKIA|aws_secret|BEGIN .*PRIVATE KEY|sk-'` returns nothing; no `.env` committed
  - Live URL in incognito on a phone: the Scenario A happy path works; `/api/health` ok
  - Repo pushed (private is fine unless the form asks for public)

- [ ] 20. Submit the Google Form by 11:00 (live URL, deck PDF, video link). Keep 11:00–12:00 as buffer.

## Post-submission

- [x] 21. Onboarding tour (8 Dec, after the deadline)
  - Spotlight tour in `web/src/tour.ts`: 7 steps (welcome + language picker, prompt bar, photos, dictate/voice, language, Recent Reports, examples)
  - Runs once after the intro (localStorage `thgpt.tour.v1`); the "?" button in the top tools replays it; Esc skips
  - All strings in EN/BM/中文/தமிழ் (`tour*` keys in `i18n.js`)
