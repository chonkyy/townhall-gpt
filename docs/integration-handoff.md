# Handoff: frontend ↔ Stage 2 integration

**For:** the frontend teammate and their coding agent. Read this before changing anything in `web/`.
**Last updated:** Sat 5 Dec 2026, 21:15 MYT (commit `585d68a`, "Scaffold workspaces").
**Keep it current:** whoever changes the integration (moves files, changes the API contract, removes a feature) adds a line to the Change log at the bottom, in the same commit.

> `CLAUDE.md` files are excluded by the repo owner's global git ignore, so they are **not in the repo**. This file is the shared source of truth. The project rules you would normally get from the root `CLAUDE.md` are copied in §6.

---

## 1. What happened

Your prototype (`TownhallGPT-frontend/`) is now the frontend of the AWS CendekiAwan Stage 2 build. It keeps its look and most of its behaviour. It is being connected to a real backend: Amazon Bedrock (Claude Haiku) for the chat, deterministic routing to the right agency, and DynamoDB for cases.

**Hard deadline:** 12:00 MYT, Tue 8 Dec. **Feature freeze:** 17:00, Mon 7 Dec.

## 2. Where your files went

| Before | Now |
|---|---|
| `index.html` | `web/index.html`: the four `<script>` tags were replaced by one `<script type="module" src="/src/main.ts">`; asset paths are now absolute (`/assets/...`) |
| `styles.css` | `web/src/styles.css` (imported by `main.ts`) |
| `app.js`, `data.js`, `data-garbage.js`, `mock-api.js` | `web/src/legacy/`, **unchanged** apart from `assets/` → `/assets/` in `app.js` |
| `assets/*.png` | `web/public/assets/` (copied to the build as-is) |
| `CLAUDE.md` | `web/CLAUDE.md` (local only, not committed), with an override note at the top |

`web/src/main.ts` imports the legacy scripts in the old order (data → data-garbage → mock-api → app). They are still side-effect IIFEs sharing state through `window`. The UI was checked with a headless screenshot after the move and renders as before.

## 3. How to run

```bash
npm install            # once, at the repo root
npm run dev            # web on :5173 (Vite) + API on :3001; Vite proxies /api → :3001
npm run build          # → web/dist (deployed by CDK to S3 + CloudFront)
npm test               # API unit tests (no AWS calls)
```
Chat through the real API needs the owner's AWS login (`AWS_PROFILE=thgpt`). Without it, the UI still works on the mock.

## 4. Decisions that override `web/CLAUDE.md`

The Stage 2 spec (`.kiro/specs/townhall-gpt/design.md`) wins where it conflicts with your prototype's rules:

| Your prototype | Stage 2 | Why |
|---|---|---|
| JKR Sarawak only, one organization | Nationwide, many agencies (federal, state, local council, utilities). Demo areas: KL, Petaling Jaya, Penang | Judging is about routing to the *right* agency |
| Made-up officers with phone numbers and emails | **No invented contacts.** Contacts come only from verified data files in `api/src/data/`, each with a source URL | Invented numbers can belong to real people, and it looks like impersonating an agency |
| Login gate before sending a report | **No accounts.** Cases are tracked by reference `TH-YYYYMMDD-XXXX`, stored in localStorage | Accounts are on the spec's "NOT building" list |
| `JKR-24xxxx` tickets | `TH-YYYYMMDD-XXXX`, issued by the API | Same as above |
| Citizen side only | An **Agency Inbox** view (demo) is in scope | Judges need to see the full loop |
| Keyword mock (`mock-api.js`) | `POST /api/chat` (LLM collects details; **code** picks the agency) | The core of the submission |
| English only | EN / BM / 中文 / தமிழ் replies; a language dropdown | Spec requirement |
| No tests | API has unit tests (routing table etc.). The UI still has no automated tests | |

**Unchanged and still your call:** the visual design (tokens, fonts, dark theme, logo rules, no emojis), the layout, the motion, search, chat history, dictation and voice. Voice stays in, but it won't be in the demo video.

## 5. The integration seam

The only place the UI talks to the "backend" is `handleText` in `web/src/legacy/app.js` (~line 256):
```js
res = await window.MockChat.send({ message, draft, reports, lastLocation, user, topic })
```
This will become:
```ts
const res: ChatResponse = await THApi.chat({ messages, caseState, preferredLanguage })
// messages: [{ role: 'user'|'assistant', text }] (the full history of this conversation)
// res = { reply: string, blocks: UIBlock[], caseState: CaseState }
```
The types are in **`api/src/shared/types.ts`**: `CaseState`, `UIBlock`, `ChatResponse`, `Case`, `RoutingResult`, `Status`. Web imports them through the `@shared/*` path alias. The API is stateless: each conversation keeps its own `messages` and `caseState` and sends them on every call (persisted in sessionStorage).

`blocks` are cards the UI renders inside the chat:

| Block `type` | Replaces in your UI |
|---|---|
| `emergency` | (new) red 999/997 banner with `tel:` links |
| `agency_card` | the "Finding who's in charge" pipeline detail: agency name, level, reason, contact chips, Verified/Suggested |
| `confirm_card` | (new) summary + Submit/Edit. Submit calls `POST /api/cases` |
| `info_card` | your garbage-schedule reply (data now comes from the API, sample KL/PJ/Penang schedules) |
| after submit | your "Report sent" card, showing the `TH-` ref and the agency instead of an officer |

**Keep these conventions.** The new cards rely on them:
- Interactive elements inside the chat work only through `data-*` attributes and the single delegated click handler. Chats are restored from `innerHTML`, so bound listeners break.
- All dynamic text goes through `esc()`.
- Reuse the existing `.card`, `.kv`, `.chips`, `.pipeline`, `.steps`, `.feed` and `.pill` classes for new cards.

## 6. Project rules (copied from the root CLAUDE.md)

- **The model collects the details; code decides the agency.** The model never outputs contact details.
- Add a contact only once it is verified (official site), with a `source` URL. If unsure, show the name and website only.
- Everything is labelled as a **demo**. No government crests or logos. Never ask for IC, bank or password details.
- No secrets anywhere (repo, frontend, screenshots). Don't commit `.env*`.
- The AWS budget is USD 20. Don't put Bedrock calls in loops, tests or scripts.
- Region `ap-southeast-5`. Stack: `web/` (Vite), `api/` (one Node 22 Lambda), `infra/` (CDK).
- Commit after each task with a short message.

## 7. Planned changes to `web/` (owner's side, Day 1–3)

To avoid merge conflicts, **tell the owner before editing these areas of `app.js`**, or take one of them over explicitly:

1. **Today (Task 5):**
   - Replace `MockChat.send` with `THApi.chat`.
   - Remove the login gate, the auth modal, the user block and the seed reports.
   - Remove the officer data from `data.js`, and remove the "Checking JKR Sarawak records" thinking label.
   - Add the language dropdown, a "Demo – not an official government service" footer and a Retry button on errors.
   - Persist conversations in sessionStorage.
2. **Day 2:**
   - Agency, confirm and emergency cards (Task 9).
   - Submit → `TH-` ref.
   - "My reports" becomes Track: refs in localStorage, `GET /api/cases/{ref}`, with statuses `SUBMITTED → ROUTED → RECEIVED → IN_PROGRESS → RESOLVED` (Task 10).
3. **Day 3:**
   - Info card for schedules (Task 11).
   - "Who handles this?" becomes the agency directory from `/api/agencies`.
   - A new Agency Inbox view (Task 12).
   - Photo upload through the + menu (Task 13).
   - Polish (Task 15).

`mock-api.js`, `data.js` and `data-garbage.js` will be deleted once the API replaces them.

**Good places for the teammate to help without conflicts:**
- CSS for the new cards (emergency banner, agency card with level badge and Verified/Suggested tag, confirm card, `TH-` ref with a copy button) in `styles.css`
- Mobile layout check at 360 px
- The mic-contrast issue
- Malay UI strings

## 8. Open questions for the teammate

- Which parts of `app.js` do you want to keep owning? (See §7.)
- Are you happy with the voice features staying but being left out of the demo?
- Any design work still in progress that we should merge before Task 5 lands tonight?

---

## Change log
- **8 Dec**: (1) **Light theme.** Sidebar has Theme: System/Light/Dark (`themeSelect`, i18n keys `theme`, `themeSystem`, `themeLight`, `themeDark`), stored as `thgpt.theme` (localStorage) and applied as `<html data-theme>` by `web/src/theme.ts` (an inline script in `index.html` sets it before first paint). Hard-coded dark colours in `styles.css` are now variables (`--border`, `--border-strong`, `--hover-strong`, `--modal`, `--glass-base*`, `--glass-float`, `--accent-text`, and `--ink` for foreground tints: write `rgba(var(--ink), .1)` instead of `rgba(255,255,255,.1)`). Light values are in the `[data-theme="light"]` block at the end of `styles.css`; use the variables in new CSS so both themes work. (2) **Logo and mic image retired** (owner's decision): the brand mark, favicon (`/favicon.svg`), thinking indicator and reply mark are a red-to-blue ring (`#i-orbmark` symbol); Dictate and the voice orb use a line mic icon (`#i-mic`). The PNGs stay in `public/assets/` only so chats saved earlier in the session still render. (3) **Corner glows orbit**: one 150vmax `.main::before` layer turns clockwise (`glow-orbit`, 60 s); the drift animation is gone. (4) **Orb reacts to typing**: `main.ts` calls `poke()` on `.hero-orb` for each `input` event on `#input` (half strength for deletions).
- **8 Dec**: The two corner glows in `.main` moved from its `background` to `.main::before` (blue, top-right) and `.main::after` (red, bottom-left) and drift slowly (`glow-drift-a/b`, 19 s and 25 s). Only transform and opacity animate (no repaint). Off under reduced motion and `prefers-contrast: more`. `.main` now has `isolation: isolate`, so don't give its children negative z-indexes expecting to go behind the page.
- **8 Dec**: Theme now follows the orb's colours. `--accent` is blue `#3F6FF0` (was orange `#CF7B59`), `--accent-soft` `#7193F5`, new `--accent-2` red `#EE4A4A`. `--on-accent` is now white; on `--accent-soft` backgrounds use the new `--on-accent-soft` (dark navy). The hard-coded orange glows (background, + menu, focus ring, voice orb, guide highlight) are blue/red/violet now. The emergency card's reds, the logo and the mic image are unchanged.
- **8 Dec**: The home-screen logo above "Tell me your problem!" is now the animated WebGL orb `<ai-orb>` (`web/src/orb/AiOrb.ts`, shader `orb.frag` copied unchanged from `ai-orb.html`). It's registered in `main.ts`; `.hero-orb` in `styles.css` sizes it. It draws on black with `mix-blend-mode: screen`, so there's no box over the page; a radial `mask-image` fades out the faint rim bloom at the box edge. Props: `speaking`, `paused`, `settings` (JSON). It only renders while on screen and the tab is visible, idles at 30 fps and falls back to a CSS ring without WebGL. The sidebar brand logo and favicon are unchanged; `.hero-logo` is unused now.
- **8 Dec**: Sidebar **Recent Reports** and **Recent Chats** are each in their own glass container (`.side-dock`) and are **closed on every load**. They open downward with the + menu's spring and wipe, a divider and blur-in rows (`setSection` in `app.js`). The open/closed choice is no longer saved, so `thgpt.sections.v1` is unused. The home suggestions fade out while the bar has text or the + menu is open (`syncChips`).
- **8 Dec**: Composer **+** menu reworked (`web/src/styles.css` "+ menu" block, `toggleMenu`/`drawPocket` in `app.js`). It is now one item, **Add files**: images upload as before, and any non-image file shows a "Document upload is coming soon" toast (`docSoon`, 4 languages). The panel follows the Figma riff "ai-dock" but opens **downward**: the bar's glass and rim stretch down by `--ext`, the panel is revealed by a clip wipe with a hairline divider, 450 ms spring open and 360 ms close. On the home screen the bar stays still; in a chat it rises by the panel's height. The home hero subtitle was removed. No `api/` changes.
- **7 Dec 22:40**, `b52b539`: Merged `feature/sidebar-reports-guide-glass` into `main` (Recent Reports sidebar cards, prompt-bar guide highlight, collapsible sections, liquid glass). The sidebar no longer has Search, My reports or "Who handles this?" buttons (reach them with Ctrl+K, prompt search or **View all**). One conflict (the demo note in `index.html`): main's wording kept. Left out the branch's `CLAUDE.md` (`CLAUDE.md` and `CLAUDE.local.md` are now in `.gitignore`, so each person keeps their own; its frontend rules were copied into the owner's notes) and `docs/riff28-reference/frames/` (2 MB, public repo; still on the feature branch). No `api/` or `infra/` changes. **Pull `main` before the next UI change.**
- **7 Dec (Task 15A)**: Agency logos and office maps. `data/agency-directory.csv` now has Logo Domain/Source/URL, Google Maps URL, Maps Embed URL and Maps Query Basis columns (re-import with `npx tsx scripts/import-directory.ts`). `AgencyRef` (primary and secondary) gained optional `logoUrl` (Google favicon service), `mapsUrl`, `mapsEmbedUrl` (only when the map query used the full address; 26 name-only rows get the link alone) and `officeAddress`; the importer keeps only the expected Google URL prefixes. Agency Card: logo before the name (`.agency-logo`, or `.agency-initials` badge when the agency has no directory row; `.sm` for secondaries), and under the contacts an `.agency-office` block with the address, a lazy 180 px `<iframe class="agency-map">`, an "Open in Google Maps" `a.btn.map-link` and a demo note. Secondary agencies get the small logo and map link only. New strings (4 languages): `officeLocation`, `openMap`, `demoMapNote`. CSS block `/* Agency logo + office map */`. The "no crests/logos" rule now allows agency favicons on cards.
- **7 Dec (Task 15)**: Polish and hardening. API: new `api/src/chat/contactFilter.ts` replaces phone numbers, emails and websites in the assistant reply with "(see the card)" in the conversation language, unless the user wrote them (999/997 pass); runs at the end of `chat()`. Prompt: a plain "what is X's hotline/email" now calls `update_case`, so the agency card shows the verified contacts. Web: the footer note (`demoNote`, 4 languages) now reads "Demo for AWS CendekiAwan 2026. Reports are not sent to real agencies. …" (Req 10.4); the composer has `maxlength="2000"` (the API cap); contrast fixes for WCAG AA: `--dim` is `#B0B0B0`, `.pill` text `#E6A68A`, `.pill.done` (Verified) uses `--on-accent` on the orange; the mobile sidebar button has a `--bg` background so it stays readable over scrolled chat. No API contract changes.
- **7 Dec (Task 14)**: Routing eval. New `scripts/eval-routing.ts` (`npm run eval`, or `npm run eval -- ta-04` for single cases; calls `chat()` in-process, needs `AWS_PROFILE=thgpt`, about USD 0.2 per full run). Result 29/30 = 96.7 %, written to `docs/eval-results.md`. Data only: Butterworth/Seberang Perai got Tamil and Chinese aliases in `councils.json`. No API contract or web changes.
- **7 Dec (Task 13)**: Photo attachments. New `POST /api/uploads` (`{contentType, size}` → 201 `{key, putUrl}`; JPG/PNG/WebP only, ≤ 5 MB; 5-min presigned PUT into the private PhotoBucket; 400 `bad_upload`, 503 `photos_unavailable`). The browser PUTs the file straight to S3 with the same `content-type` (`THApi.uploadPhoto(file)` → key). `caseState.photos` holds only keys that match `uploads/YYYYMMDD/<uuid>.(jpg|png|webp)`; `/api/chat` and `/api/cases` drop anything else (max 3). `GET /api/cases/{ref}`, `POST /api/cases` and `/api/respond` now return `photoUrls[]` (presigned GETs, signed at the start of the hour so polling keeps the same URLs; never stored). Web: the + menu item is now "Add photos" (`accept` JPG/PNG/WebP). Chips show a 160 px thumbnail with a spinner/error state and ×; Send waits for uploads; a photo-only message is allowed ("📷 N photo(s) attached"). Thumbs (dataURLs) are kept in `conv.thumbs[key]`, so the Confirm Card (`renderBlocks(…, thumbs)`) and the user bubble survive a reload. Track detail and `/respond` show linked thumbnails (`THCards.thumbsHtml`). The case email says "Photos: N attached" only (no links, because role credentials expire before 7 days). New CSS: `.photo-tag`. Local dev reads the bucket from `infra/cdk-outputs.json` (`PhotoBucketName`).
- **7 Dec (Task 11)**: Local info enquiries. New tool `lookup_local_info` (`{topic: "waste_schedule"|"other", area, city, state, lang}`) reads the sample schedules in `api/src/data/schedules.json` (8 areas: TTDI, Bangsar, Kepong / SS2, Damansara Utama, Kelana Jaya / George Town, Bayan Lepas; all `sample: true`). When found it emits an `info_card` block, which is now `{type: "info_card", info: LocalInfo}` (was `data: unknown`; new shared types `Schedule`, `LocalInfo`, `Weekday`). It also stores the place in `caseState.location` (unless a case is already under way), so a follow-up report keeps it. Any other area (once the state is known) gets a made-up but stable sample schedule (`generatedSchedule()`, id `generated-…`, same area → same days) in the same card; its collector comes from the routing data (SWCorp / Alam Flora / council name; `""` = an unnamed local council, shown as "the local council for {area}"). Web: `THCards` renders the InfoCard (`infoCard()`: "Sample schedule" pill, household waste days and time, next collection date in MYT, recycling, bulky waste ("first Saturday of each month"), collector, demo note) in EN/BM/中文/தமிழ், using existing classes only (no new CSS). **Card language** now follows the language the user writes in: every tool requires `lang` and stores it in `caseState.lang`, and `cardLang()` in `app.js` checks `caseState.lang` first, then the sidebar setting, then `guessLang()`. Cards already drawn keep their language. Its "Report a missed collection" chip uses the existing `data-say` handler and sends a sentence with the place in the card language.
- **7 Dec (Task 12A, replaces the Agency Inbox)**: Agency email loop. After `POST /api/cases` for an `Email`-channel agency, the API sends a case email with SES, always to the demo inbox (env `DEMO_AGENCY_INBOX`; the real address is only printed in the body). Its buttons open `/respond/{ref}?s=&t=`, a separate small page (`web/src/respond.ts`). `main.ts` now picks it by path and otherwise loads setup → i18n → app.js with chained dynamic imports (same order as before). New endpoints: `GET /api/respond/{ref}?s=&t=` and `POST /api/cases/{ref}/events` (`{status, note?, t}`), both 403 on bad/expired tokens. Track needs no change: agency events show up through the 10 s poll. New CSS block `/* Agency response page */`. Settings live in the git-ignored `.env.deploy`; without it email is simply off.
- **7 Dec (Task 10A)**: Delivery channels. `routing.primary` / `secondary[]` may now carry `delivery: { dirId, channel, hub, address, needsCheck, handoff?: { url?, tel?, whatsapp? } }` from `data/agency-directory.csv` (imported to `api/src/data/directory.json` by `scripts/import-directory.ts`). Cards: the Agency Card and Confirm Card show a "Delivered via" line; Emergency handoff shows a 999 call button and MACC-type agencies show only their official channels, with no Submit (stage `not_applicable`, `POST /api/cases` returns 400 `not_submittable`). For portal/app/WhatsApp/phone handoffs the Submitted Card replaces "What happens next" with a "Send it yourself" step (`.handoff-step`, readonly `.handoff-text`, copy button via the existing `data-copy` handler, portal / wa.me / tel: links); those cases never turn RECEIVED. New exports: `THCards.handoffText(case, lang)`. New CSS block `/* Delivery channels */`.
- **7 Dec**: Merged `feature/i18n-voice-search` (`656c4f6`: UI translations in `web/src/legacy/i18n.js` / `window.THI18n`, hands-free voice mode, prompt-bar search, full-width thread scroller) into `main` with Tasks 8–10. Resolutions: the My reports section in `index.html` stays `<div class="page" id="reports">` (the Track page is rendered by `THCards.trackPage`), so the `reportsTitle/reportsSub/noReports*` keys in `i18n.js` are now unused. Chat cards and the Submitted/Track pages keep their own strings (`THCards.strings()` / `tstrings()`); `THI18n` covers the app chrome. On Auto, the My reports list follows the UI language (English) and a report's detail page follows the report's language. `ask()` runs both the card rendering and the new speak-then-listen loop. `submitCase()` uses the new promise `speak()`: in voice mode it reads out the reference and then ends voice mode (on failure it speaks the error and listens again). The prompt-bar/palette "My reports" result opens the Track page.
- **6 Dec 22:55**: CloudFront fix. The distribution-wide 403/404 → `index.html` error responses also turned API 404s (e.g. an unknown `TH-` ref) into 200 HTML. They are replaced by a CloudFront Function on the web behavior that rewrites extension-less paths (`/track/...`) to `/index.html`; `/api/*` errors now reach the browser unchanged. `THApi` also rejects a non-JSON success response.
- **6 Dec 22:40**: Task 10. Submission and tracking. API: `POST /api/cases` (`{caseState, contact?}` → `Case`, 201) and `GET /api/cases/{ref}` (404 `not_found` for unknown or malformed refs), in `api/src/cases/` (`ref.ts` `TH-YYYYMMDD-XXXX` in MYT, `store.ts` DynamoDB with conditional put, or in memory when `TABLE_NAME` is unset, `status.ts` lazy `RECEIVED` 2 min after `ROUTED`, `cases.ts`). The server **re-runs `route()`** on the submitted `caseState` and ignores the client's `routing`, so contacts still come only from the data files; family matters and unroutable cases get 400. New cases carry `SUBMITTED` + `ROUTED` events. Web: `THApi.createCase/getCase`; `submitCase()` in `app.js` now posts, plays a 4-step `.pipeline` ending "Sending to <agency>", then renders `THCards.submittedCard` (ref with Copy via `data-copy`, agency + contacts, what happens next, BPA/SISPAA 14-day note, Track via `data-track`, "Demo: not sent to a real agency"). It sets `caseState.stage = "submitted"` and `ref`, and the chat is renamed "<summary> · <ref>". "My reports" is now the Track page (`#reports`, rendered by `THCards.trackPage`): ref input, recent refs from localStorage `thgpt.refs.v1` (statuses refreshed on open), not-found message. The detail view (`THCards.trackDetail`) has the `.steps` timeline, `.feed` (newest first), "Handled by" (agency, never an officer) and details, and polls every 10 s while open. Deep link `/track/<ref>` works (CloudFront already serves index.html for unknown paths). All Track and Submitted strings are in EN/BM/中文/தமிழ் (`tstrings()`); system event notes are shown in the page language. New CSS is at the end of `styles.css` under `/* Submission and tracking (Task 10) */`. `index.html`: the reports section is now an empty `<div class="page" id="reports">`.
- **6 Dec 22:10**: Confirm-card fix. Haiku sometimes wrote the case summary and "tap Submit" in its reply without calling `ready_to_confirm`, so no card appeared. `chat.ts` now spots this (stage `collecting`, routing present, no confirm card, reply asks to check or submit) and makes one extra Converse call forcing `toolChoice: ready_to_confirm`. The reply is then replaced with a fixed sentence in 4 languages. The prompt also says to call `ready_to_confirm` when the user has nothing more to add. No UI changes.
- **6 Dec 22:00**: Task 9. Chat cards. Renderers are in `web/src/cards.ts` (typed, exposed as `window.THCards`), and `app.js` calls `THCards.renderBlocks(blocks, caseState, lang)` after each reply. The emergency banner goes above the reply; agency and confirm cards go below it in `.cards`. They are HTML strings using `.card`/`.kv`/`.chips.inline`/`.pill` plus new rules at the end of `styles.css` (`/* Chat cards (Task 9) */`), so restored chats keep working. Click handlers are delegated on `data-more` (contact toggle), `data-submit` and `data-edit`. The AgencyCard sorts contacts on the client (hotline, WhatsApp, portal, app, phone, email), shows the first 3 behind a "More contacts" toggle, and has tap-to-call `tel:`/`wa.me`/`mailto:` links, a level badge, Verified/Suggested, the reason, and an "Also relevant" section. `notSubmittable` shows the Legal Aid + JKM card with no badge and no Submit. The ConfirmCard has bullet summary, "Goes to", collapsible details, optional name/phone/email (typed values are mirrored into `value` attributes so they persist) and Submit/Edit. A newer confirm card, or leaving the `confirming` stage, retires older ones. A typed "yes/ya/ok/betul/是/ஆம்" while a card is pending is handled on the client and is not sent to the model. **Submit is a stub until Task 10**: it shows a toast unless `THApi.createCase` exists. Card labels come in EN/BM/中文/தமிழ், picked from the language selector, then `caseState.lang`, then a guess from the user's last message. Info cards (Task 11) are not rendered yet.
- **6 Dec 21:50**: Task 8. `/api/chat` now runs a tool loop (`api/src/chat/tools.ts`: `flag_emergency`, `update_case`, `ready_to_confirm`, at most 4 Converse calls per request) and returns real `blocks`. At most one block of each type per response (the last one wins). `emergency` = `{kind, number: "999"|"997", tips}` (scam is 997 and the chat continues). `agency_card` = `{routing}`, sent only when the routing changes. `confirm_card` = `{summary, details}`, which sets `caseState.stage = "confirming"`. Family matters come back as an `agency_card` with `routing.notSubmittable` and stage `not_applicable` (no Submit). Contacts reach the UI only through `routing.primary/secondary.contacts`; the model never sees or writes them. IC and card numbers in user messages are masked before Bedrock (`redact.ts`). The PartyRock directory is gone from the prompt. The UI still ignores `blocks` until Task 9.
- **6 Dec 14:10**: Task 7. Routing engine `api/src/routing/route.ts`: `route(caseState)` returns a `RoutingResult` or `{ missing: [...] }` (category/state/city/roadType). `RoutingResult` gained an optional `notSubmittable` flag (family matters: show Legal Aid + JKM, no Submit button). Name-only agencies come back as `confidence: "suggested"` with empty contacts and BPA added as a secondary. 54 table tests plus helper tests in `route.test.ts`. No UI changes yet; cards come in Task 9.
- **6 Dec 13:50**: Task 6. Directory data in `api/src/data/` (`agencies.json`, `states.json` with all 16 states, `councils.json` with 63 councils), loaded through `api/src/data/index.ts`. New shared types `Agency`, `StateInfo`, `Council`, `StateCode`. Contacts for MBPJ, MBPP and PBAPP were checked on their official sites (6 Dec); the other utilities and councils are name-only (`verified: false`, shown as Suggested). No UI changes.
- **5 Dec 22:05**: Task 5 landed in `web/`. `handleText` now calls `THApi.chat` (`web/src/api.ts`, exposed by `web/src/setup.ts`). Deleted `mock-api.js`, `data.js` and `data-garbage.js`. Removed the login gate, auth modal, user block (replaced by a language selector), seed reports, officers and "Use my location". Search tabs are now All/Chats. "My reports" shows an empty state until Task 10; "Who handles this?" shows static examples until `/api/agencies`. New CSS is at the end of `styles.css` under `/* ---- Stage 2 integration ---- */`; the old `.user*`/`.auth*` rules are unused now and can be deleted. The live site runs on Claude Haiku through `/api/chat`.
- **5 Dec 21:20**: Added this handoff (`docs/integration-handoff.md`; the name avoids the owner's global ignore of `HANDOFF.md`).
- **5 Dec 21:15**, `585d68a`: Frontend moved into `web/` under Vite. API skeleton (`/api/health`, `/api/chat` with the PartyRock prompt), CDK stack, shared types. No behaviour changes to the UI yet.
