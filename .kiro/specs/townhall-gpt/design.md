# Design: TownHall GPT (Stage 2)

Sources: `requirements.md`, `seminarnotes.md` (Stage 2 rules), `docs/partyrock/partyrock-export.md` (Stage 1 behaviour and directory).

## 1. Key design decisions

| # | Decision | Why |
|---|---|---|
| D1 | **The model collects the details; code decides the agency.** The model fills a structured case (category, location, road type) through tools. A deterministic TypeScript routing engine picks the agency from curated JSON. | PartyRock put the whole directory in the prompt and let the model choose. That's fragile and can produce invented contacts. Deterministic routing can be tested (30-case table) and contacts can't be made up. This is the main upgrade to pitch. |
| D2 | **Submission is simulated** but stored for real: DynamoDB case, reference number, status timeline, "dispatched" event, and (since 7 Dec) a case email to a **demo** agency inbox whose signed buttons update the case. | No public agency intake APIs exist. Real emails to agencies would be inappropriate for a demo, so every email goes to `DEMO_AGENCY_INBOX` and only names the real address. The email shows the full loop to judges with the tool agencies already use. |
| D3 | **Stateless chat API.** The client sends the text history plus a `caseState` JSON. The server returns the reply, UI blocks and the updated `caseState`. Tool calls happen inside one request and aren't replayed. | No session store needed, nothing to keep in sync, easy to debug. |
| D4 | **One Lambda, one HTTP API, one DynamoDB table, two S3 buckets, one CloudFront distribution.** All in one CDK stack, deployed with `npm run deploy`. | Boring and cheap; fits the seminar's reference architecture (S3 + CloudFront + API Gateway + Lambda + Bedrock). |
| D5 | **TypeScript everywhere** (web, api, infra) in npm workspaces. | One language and shared types (`CaseState`, `Agency`). Claude Code is strong at it. |
| D6 | **Claude Haiku on Bedrock** as the primary model, with Amazon Nova as the throttling fallback. | Fast (needed for chat), cheap (the sandbox has $20), good at BM/ZH/TA and tool use. Sonnet only if the routing eval shows Haiku below 90 %. |
| D7 | **Curated data is deep where we demo and broad everywhere else.** Verified contacts and sample schedules for KL, PJ and Penang Island. Council names for every state. Agency rules nationwide. | Reliable nationwide routing within 3 days. Gaps degrade gracefully to "Suggested" and BPA/SISPAA. |

## 2. Architecture

```
 Browser (React SPA, mobile-first)
   │  HTTPS
   ▼
 Amazon CloudFront ──── default ──▶ S3 WebBucket (private, OAC)  [web/dist]
   │ /api/*
   ▼
 API Gateway HTTP API (throttle 10 rps / burst 20)
   │
   ▼
 AWS Lambda "ApiFn" (Node 22, arm64, 1024 MB, 29 s)
   ├── /api/chat ──▶ Amazon Bedrock Converse (ap-southeast-5 → APAC/global inference profile)
   │                 Claude Haiku (primary) → Amazon Nova (fallback)
   │                 tools → routing engine + local-info lookup (bundled JSON data)
   ├── /api/cases, /api/respond/* ──▶ DynamoDB "Cases" (on-demand, GSI byAgency)
   └── /api/uploads ──▶ presigned PUT/GET ──▶ S3 PhotoBucket (private, 30-day expiry)
```
- Region `ap-southeast-5` for everything except CloudFront, which is global.
- Same origin for the SPA and the API (CloudFront `/api/*` behaviour), so there's no CORS for the API. The PhotoBucket needs CORS for browser PUTs.
- The SPA is served by CloudFront with 403/404 → `/index.html` (200) so client-side routes work.

### Repo layout
```
web/      Vite + React + TS + Tailwind SPA
  src/pages/{ChatPage,TrackPage,AgencyInboxPage}.tsx
  src/components/cards/{EmergencyBanner,AgencyCard,ConfirmCard,InfoCard,SubmittedCard}.tsx
  src/api.ts  src/i18n.ts  src/types.ts (re-export from api/src/shared)
api/      Lambda source
  src/handler.ts          # tiny router: method + path → function
  src/local.ts            # local dev server wrapping handler (port 3001)
  src/shared/types.ts     # CaseState, Agency, UIBlock … (imported by web)
  src/chat/{chat.ts,systemPrompt.ts,tools.ts,bedrock.ts,redact.ts}
  src/routing/{route.ts,councils.ts,route.test.ts}
  src/cases/{cases.ts,store.ts,ref.ts,status.ts}
  src/data/{agencies.json,states.json,councils.json,schedules.json}
infra/    CDK app (bin/app.ts, lib/stack.ts)
scripts/  check-aws.sh, eval-routing.ts, deploy helpers
docs/partyrock/   Stage 1 export (source of prompts and directory)
```

## 3. API

| Method & path | Body / params | Returns |
|---|---|---|
| `POST /api/chat` | `{ messages: {role:'user'\|'assistant', text}[], caseState: CaseState, preferredLanguage: 'auto'\|'en'\|'ms'\|'zh'\|'ta' }` | `{ reply: string, blocks: UIBlock[], caseState: CaseState }` |
| `POST /api/cases` | `{ caseState, contact?: {name?, phone?, email?} }` | `Case` (with `ref`) |
| `GET /api/cases/{ref}` | — | `Case` with derived status (lazy `RECEIVED`), photo GET URLs |
| `GET /api/respond/{ref}?s=&t=` | signed link from the case email | case summary for the `/respond` page; 403 `bad_token` / `expired_token` |
| `POST /api/cases/{ref}/events` | `{ status: 'IN_PROGRESS'\|'RESOLVED'\|'REJECTED', note?, t }` | case summary; 403 bad/expired token, 409 `closed` |
| `POST /api/uploads` | `{ contentType }` | `{ key, putUrl }` (5-min expiry, ≤ 5 MB) |
| `GET /api/health` | — | `{ ok, model, version }` |

Limits: message text ≤ 2,000 characters, `messages` ≤ 40, ≤ 3 photos per case. Errors return `{ error: { code, message } }`, and the UI shows a Retry button.

## 4. Data model

```ts
type Lang = 'en' | 'ms' | 'zh' | 'ta';
type Level = 'federal' | 'state' | 'local' | 'utility' | 'emergency';
type Contact = { kind: 'phone'|'whatsapp'|'email'|'web'|'app'; value: string; label?: string };

interface Agency {            // agencies.json
  id: string;                 // 'jkr', 'swcorp', 'air-selangor', 'tnb', 'dbkl', 'klccc', 'mbpj', 'mbpp', 'pbapp', 'bpa' …
  name: string; shortName: string; level: Level;
  handles: string;            // one line, shown as "why"
  contacts: Contact[];        // ONLY verified values (PartyRock directory or official site)
  verified: boolean; source?: string; verifiedAt?: string;
}
interface StateInfo {         // states.json: 13 states + 3 federal territories
  code: 'JHR'|'KDH'|'KTN'|'MLK'|'NSN'|'PHG'|'PRK'|'PLS'|'PNG'|'SBH'|'SWK'|'SGR'|'TRG'|'KUL'|'LBN'|'PJY';
  name: string; aliases: string[];
  region: 'peninsular' | 'sabah' | 'sarawak';      // Labuan → 'sabah' (SESB)
  waterOperatorId: string;                         // e.g. 'air-selangor', 'pbapp', 'ranhill-saj' (name-only if unverified)
  electricityId: 'tnb' | 'sesb' | 'sarawak-energy';
  wasteBy: 'swcorp' | 'council';                   // SWCorp: KUL, PJY, PHG, JHR, MLK, NSN, KDH, PLS (PartyRock list)
  iwk: boolean;                                    // IWK sewerage coverage (verify; false for KTN, SBH, SWK)
}
interface Council {           // councils.json: ~155 PBTs
  id: string; name: string; shortName?: string; state: StateInfo['code'];
  aliases: string[];          // towns / areas / tamans → this council (deep for demo areas)
  contacts: Contact[];        // verified only; may be empty → show website/BPA
  website?: string; verified: boolean;
}
interface Schedule {          // schedules.json (sample data, demo areas)
  councilId: string; areaAliases: string[]; collector: string;   // e.g. 'Alam Flora (SWCorp)', 'KDEB Waste Management (MBPJ)'
  domestic: { days: string[]; window: string }; recycling?: { days: string[]; window: string };
  bulky?: string; sample: true;
}

type Category = 'road_damage'|'traffic_light'|'streetlight'|'council_public_nuisance'|'stray_animals'
 |'rubbish_dumping'|'power_outage'|'water_supply'|'sewage'|'public_transport'|'pollution'|'consumer'
 |'telco_internet_courier'|'jpj'|'lost_mykad'|'online_scam'|'event_road_closure'|'police_non_emergency'
 |'lost_items'|'abandoned_vehicle'|'flooding'|'taxi_ehailing_bus'|'no_action_escalation'|'family_personal'|'other';

interface CaseState {         // round-trips between client and /api/chat
  lang?: Lang;
  requestType?: 'complaint' | 'application';
  category?: Category; subtype?: string;           // e.g. 'blocked drain'
  summary?: string;                                // one line, user's language
  location?: { state?: string; stateCode?: string; city?: string; area?: string; street?: string; landmark?: string };
  roadType?: 'federal' | 'state' | 'municipal' | 'toll' | 'unknown';
  floodSource?: 'river' | 'town_drain' | 'unknown';
  councilGuess?: string;                           // model's guess, used only if the alias lookup fails
  details: Record<string, string>;                 // checklist answers (label → answer)
  photos: string[];                                // S3 keys
  routing?: RoutingResult;
  stage: 'collecting' | 'confirming' | 'submitted' | 'emergency' | 'not_applicable';
  ref?: string;
}
interface RoutingResult {
  primary: AgencyRef; secondary: AgencyRef[];
  confidence: 'verified' | 'suggested';
  reason: string;                                  // "Municipal road in Petaling Jaya → MBPJ"
}
type AgencyRef = { id?: string; name: string; level: Level; contacts: Contact[]; website?: string };

interface Case {              // DynamoDB item, PK ref
  ref: string; createdAt: string; lang: Lang; requestType; category; subtype?; summary;
  location; details; photos: string[]; routing: RoutingResult;
  agencyId: string;           // GSI byAgency (PK agencyId, SK createdAt); 'bpa' for suggested-only
  contact?: { name?: string; phone?: string; email?: string };
  status: Status; events: { status: Status; at: string; by: 'system'|'agency'; note?: string }[];
}
type Status = 'SUBMITTED'|'ROUTED'|'RECEIVED'|'IN_PROGRESS'|'RESOLVED'|'REJECTED';
```

**Agency directory and delivery channels (7 Dec):**
- Source: `data/agency-directory.csv` (the "Directory" sheet, 432 rows; columns A–R as researched, plus Delivery Channel, Hub System, Hub Source, Delivery Address, Delivery Notes, Delivery Check, then Logo Domain, Logo Source, Logo URL, Google Maps URL, Maps Embed URL, Maps Query Basis for the agency card). Missing values are `NOT FOUND`.
- `npx tsx scripts/import-directory.ts` regenerates `api/src/data/directory.json` (`DirectoryEntry[]`). A test fails if the JSON is out of sync with the CSV.
- `agencies.json` / `councils.json` stay the routing data. Each entry may carry `dirId` (e.g. `mbpj → SGR-002`, `air-selangor → SGR-032`). 85 of 101 entries are linked; national agencies link to their HQ or operator row. No routing rule reads it.
- `route()` copies the linked row's delivery into `AgencyRef.delivery`: `{ dirId, channel, hub, address, needsCheck, handoff?: { url?, tel?, whatsapp? } }`. `needsCheck` = "Delivery Check" starts with "Needs manual check". Delivery Notes are not sent to the browser.
- Channels → behaviour (`api/src/shared/delivery.ts`, `web/src/cards.ts`):

| Channel | Submit | Case | After submit |
|---|---|---|---|
| Email | yes | yes, lazy RECEIVED | as before; case email to the demo inbox (see below) |
| Portal / App / App-hotline / WhatsApp / Phone handoff | yes | yes, ROUTED note "Prepared for the citizen to send…", no lazy RECEIVED | "Send it yourself": copy text + portal / wa.me?text= / tel: buttons |
| Emergency handoff | no | no (`buildCase` → 400) | "Call 999" button on the Agency Card |
| Handoff only - do not auto-send (MACC) | no | no (`buildCase` → 400) | official channels only; nothing stored or forwarded |

- Blocked channels set `stage: "not_applicable"`, `ready_to_confirm` refuses, and the model is told not to collect details.

**Agency email loop (replaces the Agency Inbox, 7 Dec):**
- After `POST /api/cases` for an `Email`-channel agency, `notifyAgency()` (`api/src/notify/email.ts`) sends the case email with SESv2 in `SES_REGION` (ap-southeast-1, where the identities are verified; the stack stays in ap-southeast-5). It never throws: a failure is logged and the citizen's submission is unaffected.
- **Always** to `DEMO_AGENCY_INBOX`. The agency's real address is only printed in the body ("Would be delivered to: …"). Footer: "Demo – not sent to the agency".
- Buttons link to `${APP_URL}/respond/{ref}?s={status}&t={token}`; token = `<expiry>.<HMAC-SHA256(ref + status + expiry, RESPOND_SECRET)>` (base64url, 7 days; `api/src/notify/token.ts`). "Not our jurisdiction" is `REJECTED` with that default note.
- `/respond/{ref}` is a separate small page (`web/src/respond.ts`, chosen in `main.ts` by path). Submitting adds `{ by: 'agency' }` to the timeline (writing the lazy `RECEIVED` for real first). Resolved/Rejected are final.
- Config comes from `.env.deploy` (git-ignored): `SES_FROM`, `DEMO_AGENCY_INBOX`, `SES_REGION`, `APP_URL`, `RESPOND_SECRET`. CDK passes them to the Lambda and grants `ses:SendEmail` on the region's identities. Local dev reads the same file, with `APP_URL` = the Vite server. Without them, email is off and everything else works.

**Reference number:** `TH-YYYYMMDD-XXXX` (MYT date plus 4 random digits). On a collision, retry with a DynamoDB conditional put (`attribute_not_exists(ref)`).

**Lazy status:** when reading a case whose status is `ROUTED` and `now − routedAt ≥ 2 min`, return `RECEIVED` with a synthetic event (`by: 'system'`, note "Acknowledged by agency intake (simulated)"). It is written back on the next agency update. No scheduler is needed.

## 5. Routing engine (`api/src/routing/route.ts`)

A pure function, `route(caseState) → RoutingResult | { missing: ('state'|'city'|'roadType')[] }`. It is unit-tested with no AWS calls.

**Step 1: resolve the state.** Match `location.state` against `states.json` names and aliases ("KL", "Kuala Lumpur", "WP", "Pulau Pinang", "Penang" …).

**Step 2: resolve the council**, only when needed:
- normalised exact match of `area`, then `city`, against `councils[].aliases` within that state
- then fuzzy match of `councilGuess` against council names
- KL, Putrajaya and Labuan resolve straight to DBKL, PPj and PL
- if nothing matches, return a suggested council with `name = councilGuess ?? "the local council for <city>"`, the council's website if known, and the BPA contacts

**Step 3: apply the category rules.**

| Category | Primary | Secondary / notes |
|---|---|---|
| road_damage | `roadType ∈ {federal, state}` → JKR; `toll` → suggested "highway concessionaire / LLM" via BPA; otherwise → council | if `unknown`: council, with JKR as secondary ("if it's a main road") |
| traffic_light | KUL → KLCCC; otherwise council | KUL: DBKL secondary |
| streetlight | peninsular → TNB; Sabah/Sarawak → council | peninsular: council secondary |
| council_public_nuisance, stray_animals, abandoned_vehicle | council | — |
| rubbish_dumping | `wasteBy = swcorp` → SWCorp; otherwise council | KUL: note "collected by Alam Flora" |
| power_outage | electricityId (TNB / SESB / Sarawak Energy) | sparks or burning smell → emergency first |
| water_supply | state waterOperatorId | — |
| sewage | `iwk` → IWK; otherwise council | — |
| public_transport | KUL/SGR/PJY rail or Rapid bus → Rapid KL; otherwise APAD | APAD secondary |
| pollution | JAS | — |
| consumer | KPDN | — |
| telco_internet_courier | MCMC | note: complain to the provider first |
| jpj | JPJ | — |
| lost_mykad | JPN | PDRM (police report) |
| online_scam | NSRC (997) | PDRM |
| event_road_closure | council | KUL → JSPT KL; otherwise PDRM |
| police_non_emergency, lost_items | PDRM (KUL → KL hotline + e-Reporting) | — |
| flooding | `river` → JPS; otherwise council | JPS secondary when `unknown` |
| taxi_ehailing_bus | APAD | — |
| no_action_escalation | BPA (SISPAA) | — |
| family_personal | none, not submittable: show Legal Aid + JKM | `stage = not_applicable` |
| other | suggested name from the model (`councilGuess`/`subtype`), contacts = BPA | `confidence = suggested` |

`confidence = 'verified'` only when the primary agency (and the council, if used) has `verified: true`. Contacts always come from JSON. The model never supplies a contact string.

## 6. LLM design

### 6.1 Model choice and settings
- **Primary:** Claude Haiku 4.5 through `global.anthropic.claude-haiku-4-5-20251001-v1:0`, called from `ap-southeast-5` (verified 5 Dec: about 1.3 s). Newer Claude models (Haiku 5.5, Sonnet 5/5.5) are listed but not enabled for this sandbox account. Settings: temperature 0.3, maxTokens 700.
- **Fallback:** `BEDROCK_FALLBACK_MODEL_ID` = `apac.amazon.nova-pro-v1:0` (verified working), used on ThrottlingException, 5xx, or a timeout over 12 s.
- **Upgrade path:** if the routing eval with Haiku is below 90 %, run it on `global.anthropic.claude-sonnet-4-6` (verified working) and use it only if it clears the bar within budget.
- **Prompt caching:** add a `cachePoint` after the system prompt and tool definitions if the profile supports it. That cuts input cost by about 80 %.
- **IAM:** `bedrock:InvokeModel` and `bedrock:InvokeModelWithResponseStream` on `arn:aws:bedrock:*::foundation-model/*` **and** `arn:aws:bedrock:ap-southeast-5:<acct>:inference-profile/*`. Cross-region profiles need both; this was the classic "AccessDenied" in the webinar.

### 6.2 Conversation loop (`chat.ts`)
1. Redact IC and card numbers in the latest user message (`redact.ts`) and set `redacted=true`.
2. Build the system prompt: base prompt plus `CURRENT CASE STATE: <json>` plus `PREFERRED LANGUAGE: <x>` plus `REDACTION NOTICE` if set.
3. Call Converse with the tools. While `stopReason == 'tool_use'` and fewer than 4 iterations: execute the tools (pure functions over `caseState` and the data), append `toolResult`, call again.
4. Return `{ reply: final text, blocks: UI blocks emitted by the tools, caseState }`.
5. If a tool call is malformed, return `{ error }` to the model as the toolResult. It recovers on the next iteration.

### 6.3 Tools (Converse `toolConfig`)
| Tool | Input | Effect | UI block |
|---|---|---|---|
| `flag_emergency` | `{ kind: 'medical'\|'fire'\|'gas'\|'flood'\|'trapped'\|'electrical'\|'scam', tips: string[] }` | `stage='emergency'` (scam: flow continues) | `emergency` (999 or 997, tel: link) |
| `update_case` | partial `CaseState` fields: requestType, category, subtype, summary, location, roadType, floodSource, councilGuess, details | merge into caseState; if routable, run `route()` and return `{routing: {primary name, reason, confidence}, missing}` to the model | `agency_card` when the routing changes |
| `ready_to_confirm` | `{ summary, details }` (final, in the user's language) | validate (category, state, city, routing present) → `stage='confirming'`; if invalid, return the missing fields | `confirm_card` |
| `lookup_local_info` | `{ topic: 'waste_schedule'\|'other', state, city, area }` | look up `schedules.json` → `{found:true, data}` or `{found:false, agencyHint}` | `info_card` (when found) |

Submission is **not** a tool. Only the Submit button (or a typed "yes/ya/ok/betul/是/ஆம்" while a confirm card is pending, detected on the client) calls `POST /api/cases`. The client then renders the `submitted_card` from the API response using fixed i18n templates in 4 languages. The confirmation text is therefore deterministic and can't contain hallucinations.

### 6.4 System prompt (`systemPrompt.ts`): changes from PartyRock
Port the PartyRock prompt (`docs/partyrock/partyrock-export.md`) **nearly verbatim** for: the LANGUAGE RULE, STEP 1 SAFETY, application/permit handling, ENQUIRIES WITH DEMO DATA, STEP 3 checklists (all issue checklists, verbatim) and PRIVACY. Then change:
1. **Remove the DIRECTORY from the prompt.** Replace it with: "Call `update_case` as soon as you learn the category or the location, and every time new details arrive. The system decides the responsible agency and shows the user an agency card with the contacts. Mention the agency by the name returned in `routing.primary.name`. **Never write phone numbers, emails or websites yourself.** The card shows them."
2. **STEP 2 ROUTE:** keep "match by meaning", and "if nothing matches, name the most likely agency (as `councilGuess`/`subtype`) with 'most likely'". Keep "never say it's not in my directory".
3. **Safety:** "Call `flag_emergency` and reply only with the emergency message."
4. **STEP 4 CONFIRM:** "When the checklist is done, call `ready_to_confirm` with a bullet summary in the user's language, then say one short sentence asking them to check the card and tap Submit (or tell you what to change)."
5. **STEP 5:** "After submission the app shows the reference number itself. If asked, say the case was submitted and they can track it on the Track page." Drop the letter and the AP- reference format; use TH-.
6. **Enquiries:** "Call `lookup_local_info` first. If found, summarise it in one or two sentences (the card shows the details). If not found, use the PartyRock demo-data behaviour with the '(demo data)' tag." Keep the "Would you like to report …?" offer.
7. Keep the prompt under ~3.5k tokens. Put the checklists last for cache friendliness.

### 6.5 Cost (for the deck's "unit economics")
A completed complaint is about 8 turns × about 1.4 Converse calls, with about 4.5k input tokens per call (prompt + tools + history) and about 200 output tokens.
- Haiku, at about USD 1 / 5 per million input/output tokens (check the current Bedrock price): about 50k input + 2.2k output ≈ **USD 0.06** per complaint, or **about USD 0.015** with prompt caching.
- Lambda, API Gateway, DynamoDB and CloudFront: under USD 0.001 per complaint.
- At 100k complaints a month, that's about USD 1.5–6k a month for AI. Compare the cost of a call-centre agent handling misrouted complaints.
- The sandbox's $20 covers about 300 full uncached dev and demo conversations. Use the routing unit tests (no Bedrock) for most iteration.

## 7. Frontend

**Stack (changed 5 Dec):** the teammate's prototype UI, built with Vite + vanilla TypeScript, replaces the planned React + Tailwind SPA. The legacy behaviour is in `web/src/legacy/app.js` (one IIFE). `web/src/api.ts` is the typed client (`window.THApi`) using the shared types from `api/src/shared/types.ts` through the `@shared` alias. A React port is deferred until after the competition. Conventions: interactive elements inside the chat use `data-*` attributes and one delegated click handler (threads are restored from `innerHTML`), all dynamic text goes through `esc()`, and there are no emojis.

- **Chat (home view):** sidebar (New, Search, My reports, Who handles this?, Recents, language selector Auto/EN/BM/中文/தமிழ்), message thread, streamed replies with safe markdown, a "Thinking" indicator, composer (+ menu for photos, dictation, voice conversation), demo openers from §10, a demo note under the composer, and Retry on error. Each conversation keeps its `messages` and `caseState` in `sessionStorage`.
- **Cards** (Task 9, rendered inside assistant messages with the existing `.card`, `.kv`, `.chips` and `.pill` classes):
  - EmergencyBanner: red, tap to call
  - AgencyCard: name, level badge, reason, contact chips, Verified/Suggested badge
  - ConfirmCard: bullet summary, photo thumbnails, agency, optional contact fields, Submit/Edit
  - InfoCard: schedule table, "Sample schedule" tag, follow-up button
  - SubmittedCard: the `.pipeline` animation ending with the routed agency, then the ref (copy button), agency, next steps, Track button and DEMO label
- **Track = "My reports" view:** ref input, recent refs (localStorage), list with status pills and progress, and a detail view with the timeline (`.steps`), events (`.feed`) and "Handled by" (agency, never an officer). Polls every 10 s.
- **Who handles this?:** agency directory from `GET /api/agencies` (Day 3). Until then, static examples with no contacts.
- **Agency response page** (replaces the Agency Inbox view): `/respond/{ref}` from the case email buttons; case summary, chosen status, note, Submit, "Demo agency view" banner (§4 "Agency email loop").
- **Style:** the teammate's dark theme (tokens in `styles.css` `:root`, Source Serif 4 + Inter, accent `#CF7B59`) and their own question-mark logo. **No Jata Negara or government crests as app branding.** Agency cards may show each agency's website favicon (Google favicon service) as an identifier, plus a Google Maps embed of the office. Everything is labelled as a demo.

## 8. Infra (CDK, `infra/lib/stack.ts`)
`TownhallGptStack` in `ap-southeast-5`:
- `Cases` table: PK `ref`, GSI `byAgency` (`agencyId`, `createdAt`), PAY_PER_REQUEST, RemovalPolicy.DESTROY (sandbox).
- `PhotoBucket`: private, block public access, CORS PUT/GET from `*` (demo; tighten to the CloudFront domain later), lifecycle 30 days.
- `ApiFn`: `NodejsFunction` (esbuild bundles the JSON data), Node 22, arm64, 1024 MB, 29 s timeout. Env: `TABLE_NAME`, `PHOTO_BUCKET`, `BEDROCK_MODEL_ID`, `BEDROCK_FALLBACK_MODEL_ID`, `APP_VERSION`.
- `HttpApi`: route `ANY /api/{proxy+}` → ApiFn; default stage throttle 10 rps, burst 20.
- `WebBucket` plus `Distribution`:
  - default → S3 (OAC)
  - `/api/*` → HttpApi origin, CachingDisabled, `AllViewerExceptHostHeader`
  - error responses 403/404 → `/index.html`
- `BucketDeployment` of `web/dist` with distribution invalidation.
- Output `AppUrl`.

**Deploy:** `npm run deploy` = `npm run build -w web && cd infra && npx cdk deploy --require-approval never`, using `AWS_PROFILE=thgpt` and region `ap-southeast-5`. One-time: `npx cdk bootstrap aws://<acct>/ap-southeast-5`.

**Local dev:** `npm run dev` runs Vite (5173, proxies `/api` to 3001) and `api/src/local.ts` (3001), using your AWS profile for Bedrock. With no `TABLE_NAME`, it uses an in-memory case store. Photos need the deployed bucket (`PHOTO_BUCKET` env).

## 9. Scope

### MVP (must be live by the evening of 7 Dec)
Requirements 1–13:
- multilingual chat with the PartyRock checklists
- emergency triage
- deterministic routing with agency cards
- confirm, submit and reference number
- tracking with a simulated timeline
- Agency email loop (SES case email to a demo inbox + `/respond` page)
- garbage-schedule enquiries for the demo areas
- photo attachments
- privacy redaction
- one-command deploy
- 30-case routing tests and a routing eval

### Nice if time (only after the Day 3 demo-ready checkpoint, in this order)
1. Letter/Document Explainer (PartyRock Section 2, Requirement 14). Bedrock Converse document input, about 2 h.
2. Photo understanding with Claude vision to pre-fill category and description (Requirement 15), about 1.5 h.
3. "N residents reported this" grouping in the inbox (Requirement 16), about 1 h.
4. Streaming responses, a PWA install prompt, and a ZH/TA UI chrome.

### NOT building
- Real submission to agencies (email, API, SISPAA scraping) and Amazon SES
- User accounts, login, Cognito; agency auth
- Native mobile apps, WhatsApp/Telegram bots, voice input
- Postcode or GPS → council geolocation, maps
- Verified contacts for all ~155 councils; real garbage schedules beyond the sample data
- RAG or Bedrock Knowledge Bases or OpenSearch (OpenSearch Serverless alone would exceed the $20 credit)
- Payments or fees, appointment booking
- GitHub Actions CI/CD (deploy from the laptop; GitHub is only the code backup)
- Analytics dashboards, multiple environments, custom domain

## 10. Demo script (≤ 5-minute video; also the acceptance test)

Before recording: the live CloudFront URL in a desktop browser at a phone-sized viewport, plus the demo agency inbox (`DEMO_AGENCY_INBOX`) open on a phone or in a second tab. Have a pothole photo ready on disk.

**Scenario A: Local-council complaint, English, Petaling Jaya → MBPJ (about 2 min, the hero flow)**
1. The user types: "There's a huge pothole on Jalan SS2/24 near the SS2 morning market, I almost fell off my motorbike."
2. The assistant asks one question at a time: roughly how big, since when, any accidents. Then it asks for a photo, and the user attaches it.
3. The Agency Card appears: **Majlis Bandaraya Petaling Jaya (MBPJ)**, Local council, "Municipal road in Petaling Jaya", Verified, contact chips.
4. The Confirm Card appears. The user taps Submit, and the Submitted Card shows `TH-20261207-xxxx`.
5. Tap Track to see the timeline (Submitted → Sent to MBPJ). The Agency Card said "Delivered via: Email to agency · tracked in SISPAA".
6. The case email arrives in the demo agency inbox: reference, category, location with map link, details, "Would be delivered to: aduan@mbpj.gov.my", "Demo – not sent to the agency". Tap **In progress**, add the note "Team scheduled for Thursday", Submit.
7. Back on Track, the status updates within 10 s.

Must work: tools loop, routing (SGR + PJ alias → MBPJ), photo upload, case write/read, SES email, signed `/respond` link, status event, polling.

**Scenario B: Garbage-collection question in BM, KL → SWCorp/Alam Flora (about 1 min)**
1. "Bila lori sampah datang ke Taman Tun Dr Ismail?"
2. If needed, the assistant asks for the street or house type. The InfoCard shows the domestic days and time, recycling day and bulky-waste day, collector "Alam Flora (SWCorp)", tagged "Contoh jadual".
3. The assistant offers "Nak laporkan sampah tak dikutip?" The user taps yes and says "Dah 4 hari tak kutip". The Agency Card shows **SWCorp**, since KL is a SWCorp state, then confirm, then submit.
4. Optional 10-second contrast: the same question for SS2 Petaling Jaya returns **MBPJ**, because Selangor isn't a SWCorp state. This shows location-aware routing.

Must work: `lookup_local_info` with KL/TTDI sample data, BM replies, rubbish rule by state.

**Scenario C: State agency case, Penang → PBAPP (water operator), plus a quick federal and emergency cameo (about 1 min)**
1. "No water in my house in Bayan Lepas since 6am, the whole street also no water."
2. The assistant confirms it affects the whole area and asks the street. The Agency Card shows **Perbadanan Bekalan Air Pulau Pinang (PBAPP)**, State water operator. Then confirm and submit.
3. Cameo (about 15 s): "Someone collapsed at the bus stop and isn't breathing" shows the red 999 banner immediately, with no complaint flow.

Must work: Penang state resolution, water rule → PBAPP with verified contacts, emergency tool.

Backup clip if C is flaky: "Kedai ni jual minyak masak lebih mahal dari harga kawalan" → **KPDN** (federal; routing depends only on the category).

## 11. Risks and fallbacks

| Risk | Likelihood | Mitigation | Fallback |
|---|---|---|---|
| Sandbox IAM blocks `cdk bootstrap` or creating roles | Med | Run `check-aws.sh` and bootstrap on Day 1, before writing features | Deploy the same resources with SAM (`sam deploy --resolve-s3`), or create the Lambda, API and bucket in the console and push with the AWS CLI |
| Claude not enabled or not reachable from `ap-southeast-5` | Med | Check on Day 1 with `check-aws.sh`; try both `apac.` and `global.` profiles | Use Amazon Nova Pro as the primary (the prompt and tools are model-agnostic through Converse) |
| Bedrock throttling (low sandbox quotas) | Med | Retry once, then the fallback model; API throttling; no Bedrock calls in unit tests | Pre-record the demo video once it works; the live URL still degrades gracefully |
| The model misroutes or skips `update_case` | Med | Deterministic routing; 30-case unit tests; 30-message eval; the prompt forces tool use when category or location is known | The confirm step shows the agency, so the user can correct it. "Suggested" plus BPA when unsure |
| Model invents contacts in the text | Low–Med | Prompt rule; the agency card is the only source of contacts | Post-filter: strip phone numbers and emails from the assistant text that aren't in the directory (`redact.ts`, about 30 min) |
| Missing council or agency data | High outside demo areas | Council names for all states; state-level rules; "Suggested" badge | BPA/SISPAA contacts (they forward complaints) |
| Wrong or outdated contact data | Med | Port the PartyRock directory verbatim (you curated it); verify the 3 new demo bodies (MBPJ, MBPP, PBAPP) on official sites with the source URL | Show the website only, with no phone number |
| Sandbox credit runs out | Low–Med | Haiku, caching, caps, throttling, tests without AI | Nova Lite fallback (cheaper) |
| CloudFront deploy or invalidation delays | Low | Deploy on Day 1; later deploys only update files | Wait 5–10 min; the API path is independent of the web cache |
| Running out of time | Med | Freeze features at 17:00 on 7 Dec; nice-if-time only after the checkpoint | Cut in this order: photos → Penang data (use KPDN for C) |
| Deadline ambiguity (12:00 vs midnight) | — | Submit by 11:00 on 8 Dec | — |
