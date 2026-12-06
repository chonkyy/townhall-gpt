# Requirements: TownHall GPT (Stage 2)

## Introduction

TownHall GPT is a single place for people in Malaysia to raise complaints, enquiries and applications to government. The user describes the problem in their own language. TownHall GPT asks the follow-up questions it needs, works out the responsible agency (federal, state, local council or utility), submits the case on the user's behalf and gives a reference number and tracking page. It also answers practical local questions such as "when does the garbage truck come to my area?".

Stage 2 turns the Stage 1 PartyRock prototype (`docs/partyrock/partyrock-export.md`) into a deployed AWS web app powered by Amazon Bedrock. It **must keep the same core idea and behaviour** as the prototype: conversational intake, safety-first triage, checklist-driven follow-up questions, routing, a simulated submission with a reference number and no letter drafts. It goes beyond the prototype by making routing deterministic and data-driven, adding a real case store, tracking, an email loop to a demo agency inbox and photo attachments.

**Sources.** No official Stage 2 brief is in the repo. The rules below come from `seminarnotes.md` (organiser webinar, 3 Dec 2026), and the behaviour comes from the PartyRock export. If an official brief appears, check this file against it.

**Out of scope:** real submission to agencies (the submission is simulated), user accounts, native mobile apps. See `design.md` → "Not building".

**Glossary**
- *Case*: one complaint, application or enquiry follow-up submitted through the app.
- *Directory*: the curated agency, council and state data in `api/src/data/`.
- *Demo areas*: Kuala Lumpur (DBKL), Petaling Jaya (MBPJ) and Penang Island (MBPP). They have verified council contacts and sample schedules.
- *PBT*: Pihak Berkuasa Tempatan (local council).

---

## Requirement 1: Multilingual conversational intake

**User Story:** As a Malaysian resident, I want to describe my problem in my own words and language, so that I don't need to know government jargon or fill in forms.

### Acceptance Criteria
1. WHEN the user opens the app THEN the system SHALL show a greeting in English, Bahasa Melayu, 中文 and தமிழ், a chat input, and 3 tappable example prompts.
2. WHEN the user sends a message THEN the system SHALL reply in the same language as the user's most recent message (EN, BM, ZH or TA). IF the user switches language THEN the system SHALL switch with them.
3. IF the language of a message cannot be detected (e.g. only a place name or "ok") AND the user has set a Preferred Language other than Auto-detect THEN the system SHALL reply in the preferred language.
4. WHEN details are missing THEN the system SHALL ask for them ONE question at a time and skip anything the user has already given.
5. WHEN the user says "skip" or "don't know" THEN the system SHALL move on to the next detail.
6. The system SHALL keep replies short and warm (PartyRock tone).

## Requirement 2: Safety-first triage

**User Story:** As a user in an emergency, I want to be told immediately who to call, so that I don't waste time filing a complaint.

### Acceptance Criteria
1. WHEN a message describes injury, unconsciousness, fire, gas leak, flood danger, a person trapped, or sparking or fallen live cables THEN the system SHALL show a prominent emergency banner telling the user to call **999**, with 1–2 safety tips in the user's language, and SHALL NOT continue the complaint flow in that reply.
2. WHEN a message says money was just transferred to a scammer THEN the system SHALL tell the user to call **NSRC at 997** first, then continue the scam-report flow.
3. The emergency banner SHALL have a tap-to-call link (`tel:999` / `tel:997`).

## Requirement 3: Issue classification and checklist-driven detail collection

**User Story:** As a user, I want the assistant to ask exactly the right questions for my kind of issue, so that the agency gets a complete report the first time.

### Acceptance Criteria
1. WHEN the user describes an issue THEN the system SHALL classify it into one of the supported categories (design.md → "Issue categories"), including "other".
2. WHEN a category is identified THEN the system SHALL collect that category's checklist items in order (ported from the PartyRock prompt), briefly saying why a detail helps when it isn't obvious.
3. The system SHALL always collect the location precisely enough to route it: at least the state, plus the town, city or area name.
4. WHEN the user asks for an application or permit (e.g. a road closure for an event) THEN the system SHALL handle it like a complaint and call it a "request/application" in the confirmation.
5. IF the issue is a family or personal matter THEN the system SHALL explain that government complaint channels don't accept it, show Legal Aid Department and JKM contacts, and SHALL NOT offer submission.

## Requirement 4: Agency routing across Malaysia

**User Story:** As a user anywhere in Malaysia, I want to be told the specific agency responsible for my issue at my location, so that my complaint reaches the right people.

### Acceptance Criteria
1. WHEN the category and location are known THEN the system SHALL resolve the responsible agency with the deterministic routing engine (category × state × local council × road type), not with free-text model output.
2. The system SHALL apply location-dependent rules, including:
   - rubbish goes to SWCorp in the states it covers, otherwise to the local council
   - water goes to the state's water operator
   - power goes to TNB, SESB or Sarawak Energy, by region
   - streetlights go to TNB in Peninsular Malaysia, otherwise to the local council
   - roads go to JKR for federal or state roads, otherwise to the local council
   - KL traffic lights go to KLCCC
3. WHEN the user's town or area matches a council in the directory THEN the system SHALL name that specific council (e.g. "Majlis Bandaraya Petaling Jaya (MBPJ)").
4. IF the town doesn't match any directory entry THEN the system SHALL use the model's best-guess council name, mark the routing as "suggested", and show the state-level or BPA/SISPAA contacts. It SHALL NOT tell the user "my directory doesn't cover this".
5. IF no category rule matches THEN the system SHALL suggest the most likely agency as "most likely", and route the case through BPA/SISPAA, which forwards complaints.
6. Every phone number, email, website or app shown SHALL come from the directory data. The system SHALL NEVER display model-generated contact details.
7. WHEN routing is resolved THEN the system SHALL show an Agency Card with: agency name and level (Federal / State / Local council / Utility), why it is responsible (one line), contact chips (tap to call / email / open site), and a "Verified" or "Suggested" badge.
8. WHERE an issue involves two bodies (e.g. event road closure: the council plus JSPT; flash flood: the council or JPS) the system SHALL show a primary agency and up to 2 secondary agencies.
9. The routing engine SHALL pass a unit-test table of at least 30 cases covering every category and at least 6 states, including Sabah and Sarawak.

## Requirement 5: Confirmation and simulated submission

**User Story:** As a user, I want to check my details and submit with one tap, so that I don't have to write letters or work out how to submit.

### Acceptance Criteria
1. WHEN the checklist is complete THEN the system SHALL show a Confirm Card in the user's language: issue summary, category, location, collected details, attached photos and the responsible agency, with **Submit** and **Edit** buttons.
2. WHEN the user taps Edit or types a correction THEN the system SHALL update the summary and show the Confirm Card again.
3. WHEN the user taps Submit THEN the system SHALL create a case with a unique reference number `TH-YYYYMMDD-XXXX` (MYT date, 4 random digits) and save it, with the routed agency, in the case store.
4. WHEN a case is created THEN the system SHALL show a Submitted Card in the user's language: the reference number, the responsible agency with contacts, what happens next, a link to the tracking page, and a note on escalating to BPA/SISPAA if there's no action within 14 days.
5. The system SHALL NOT show letter drafts, email drafts or "how to submit" instructions at any point, except the "Send it yourself" step for handoff channels (Requirement 5A.3).
6. Every submitted case SHALL be clearly labelled "Demo: not sent to a real agency" on the Submitted Card and the tracking page.

## Requirement 5A: Delivery channels

**User Story:** As a user, I want to know how my report reaches the agency, and to be told when I have to send it myself, so that nothing is silently lost.

The channel comes from `data/agency-directory.csv` ("Delivery Channel" and "Hub System" columns), imported to `api/src/data/directory.json`. Agencies and councils link to a row through `dirId`.

### Acceptance Criteria
1. The Agency Card and Confirm Card SHALL show one line "Delivered via: <channel>[ · tracked in <hub>]" in the user's language, for agencies with a directory row. Hubs `None` and `Own system` are not named.
2. WHEN the channel is `Email` THEN submission SHALL work as in Requirement 5.
3. WHEN the channel is `Portal handoff`, `App handoff`, `App / hotline handoff`, `WhatsApp handoff` or `Phone handoff` THEN the system SHALL still create the TH- case, and the Submitted Card SHALL show a "Send it yourself" step: the structured complaint text with a copy button, plus a button for the portal URL, a wa.me link with the text pre-filled, or a tel: link. The case SHALL NOT be shown as received by the agency (no simulated `RECEIVED`).
4. WHEN the channel is `Emergency handoff` THEN the system SHALL show "Call 999" prominently and SHALL NOT offer Submit or create a case.
5. WHEN the channel is `Handoff only - do not auto-send` (MACC) THEN the system SHALL show only the agency's official channels, SHALL NOT offer Submit, and SHALL NOT store or forward the report content (no case, no email).
6. Routing SHALL NOT depend on the delivery data. Delivery research notes stay on the server.

## Requirement 6: Case tracking

**User Story:** As a user who submitted a case, I want to check its status with my reference number, so that I know whether anything is happening.

### Acceptance Criteria
1. WHEN the user opens `/track/<ref>` or enters a reference number on the Track page THEN the system SHALL show the case summary, the agency and a status timeline.
2. The status SHALL be one of: `SUBMITTED` → `ROUTED` → `RECEIVED` → `IN_PROGRESS` → `RESOLVED` (or `REJECTED` with a reason).
3. WHEN a case is created THEN the system SHALL record `SUBMITTED` and `ROUTED` events (simulated dispatch to the agency's intake channel).
4. WHEN 2 minutes have passed since `ROUTED` and no agency update has been made THEN the system SHALL show the case as `RECEIVED` (simulated acknowledgement, computed when the case is read).
5. WHEN an agency officer sets a status from the case email (Requirement 7) THEN the tracking page SHALL show the new status and note on the next refresh. The page polls every 10 s while open.
6. IF a reference number doesn't exist THEN the system SHALL show a friendly "not found" message in the UI language.
7. The browser SHALL remember the user's recent reference numbers (localStorage) and list them on the Track page.

## Requirement 7: Agency email loop (demo; replaces the Agency Inbox, 7 Dec)

**User Story:** As a judge or agency officer, I want complaints to arrive in an inbox already structured and routed, and to update the citizen with one tap, so that I can see how TownHall GPT reduces agency workload without a new system to log in to.

### Acceptance Criteria
1. WHEN a case is submitted for an `Email`-channel agency THEN the system SHALL send a case email with Amazon SES (SESv2 `SendEmail`): reference number, category, location with a map link, the collected details and the submitted time, as clean HTML with a plain-text fallback.
2. SAFETY: every email SHALL go to `DEMO_AGENCY_INBOX`, never to a real agency address. The real `delivery.address` SHALL appear only in the body as "Would be delivered to: …", with the footer "Demo – not sent to the agency". Sender and inbox are read from env (`SES_FROM`, `DEMO_AGENCY_INBOX`), never hard-coded.
3. The email SHALL have three buttons, In progress / Resolved / Not our jurisdiction, each linking to `/respond/{ref}?s={status}&t={token}`, where token = HMAC-SHA256(ref + status + expiry) with a server secret from env and a 7-day expiry.
4. `/respond/{ref}` SHALL be one mobile-friendly screen with no login, labelled "Demo agency view": the case summary, the chosen status, a note box and Submit. It SHALL reject bad or expired tokens. Submit calls `POST /api/cases/{ref}/events`, so the citizen's Track page updates within 10 s. Closed cases (Resolved, Not our jurisdiction) accept no further updates.
5. IF the SES send fails THEN the case SHALL still be submitted normally and the error logged. The citizen is never blocked.

## Requirement 8: Local information enquiries

**User Story:** As a resident, I want quick answers to practical questions like garbage collection days, so that I don't have to search several websites.

### Acceptance Criteria
1. WHEN the user asks an information question (e.g. garbage collection schedule) THEN the system SHALL ask for the area or taman, city and state one question at a time, then look the answer up with the `lookup_local_info` tool.
2. WHEN curated data exists for the area (demo areas) THEN the system SHALL answer from it: domestic waste days and times, recycling day, bulky-waste day and the collecting body. It SHALL show an Info Card labelled "Sample schedule".
3. IF no curated data exists THEN the system SHALL keep the PartyRock behaviour: a plausible answer labelled "(demo data)" in the user's language, naming the agency that would normally provide it. Contact details still come only from the directory.
4. WHEN an enquiry is answered THEN the system SHALL offer a relevant follow-up action (e.g. "Report a missed collection?") that starts the complaint flow with the location already filled in.

## Requirement 9: Photo attachments

**User Story:** As a user, I want to attach photos of the problem, so that the agency can see it.

### Acceptance Criteria
1. WHEN the checklist asks for photos, or at any time, THEN the user SHALL be able to attach up to 3 images (JPEG/PNG/WebP, ≤ 5 MB each) from the camera or gallery.
2. Images SHALL upload directly to a private S3 bucket using presigned URLs and be linked to the case on submit.
3. The tracking page and the agency response page SHALL show photo thumbnails using short-lived presigned GET URLs.

## Requirement 10: Privacy and content guardrails

**User Story:** As a user, I want my sensitive data protected, so that using the service is safe.

### Acceptance Criteria
1. The system SHALL NEVER ask for IC numbers, bank account or card numbers, or passwords.
2. IF the user sends something that looks like an IC number (`\d{6}-?\d{2}-?\d{4}`) or a card number THEN the system SHALL mask it before saving or sending to the model, and SHALL tell the user (in their language) not to share it.
3. Collecting the user's own contact details (name, phone or email) SHALL be optional and asked once, at confirmation only.
4. The UI SHALL show a footer note: "Demo for AWS CendekiAwan 2026. Reports are not sent to real agencies."

## Requirement 11: Ease of use

**User Story:** As a first-time user on my phone, I want the app to be obvious to use, so that I can finish a report without help.

### Acceptance Criteria
1. The UI SHALL be mobile-first (works at 360 px wide) and also look good on a desktop for the demo video.
2. The app SHALL have 3 screens: Chat (`/`), Track (`/track`, `/track/<ref>`) and the agency response page (`/respond/<ref>`, opened from the case email).
3. WHILE waiting for the assistant THEN the system SHALL show a typing indicator. IF a request fails THEN it SHALL show a retry button instead of breaking the conversation.
4. The UI chrome (buttons, card labels) SHALL be available in EN and BM at minimum; card content follows the conversation language.
5. Text contrast SHALL meet WCAG AA, and all actions SHALL be reachable by keyboard.

## Requirement 12: AWS platform, security and cost

**User Story:** As the builder, I want the app to run reliably on AWS within the sandbox credit, so that it's live for judging.

### Acceptance Criteria
1. All resources SHALL be deployed in `ap-southeast-5` (CloudFront is global). Bedrock models SHALL be called through cross-region or global inference profiles where they aren't hosted in-region.
2. All AI inference SHALL use Amazon Bedrock (Converse API).
3. No API keys, secrets or AWS credentials SHALL appear in the repo, the frontend bundle or screenshots. Lambda SHALL use its IAM role.
4. The whole stack (frontend plus backend) SHALL deploy with one command: `npm run deploy`.
5. The API SHALL be throttled (API Gateway: 10 rps steady, 20 burst), chat input capped at 2,000 characters, and conversations at 40 turns. Target model cost: ≤ USD 0.07 per completed complaint without prompt caching, and ≤ USD 0.02 with it (see design.md → Cost).
6. The live app SHALL be served over HTTPS from a CloudFront URL.

## Requirement 13: Reliability

**User Story:** As the builder, I want the demo to survive model errors and rate limits, so that judging isn't derailed.

### Acceptance Criteria
1. IF a Bedrock call is throttled or fails THEN the system SHALL retry once with backoff and then fall back to `BEDROCK_FALLBACK_MODEL_ID`.
2. IF the model returns a malformed tool call THEN the system SHALL ignore it, and the conversation SHALL continue with a text reply.
3. IF the model tries to submit without a resolved agency THEN the system SHALL route the case through BPA/SISPAA.
4. A routing evaluation script SHALL run 30 scripted user messages through extraction plus routing and report accuracy. The target is ≥ 90 % correct primary agency.

---

## Nice if time (not in the MVP; build only after Day 3's demo-ready checkpoint)

### Requirement 14: Letter / Document Explainer (PartyRock Section 2)
**User Story:** As a user who received an official letter, I want it explained in simple words in my language, so that I know what it says and what to do.
1. WHEN the user uploads a PDF or image of a letter THEN the system SHALL return a plain-language summary, key dates and amounts, and the action required, in the user's language (Bedrock Converse document/image input).

### Requirement 15: Photo understanding
1. WHEN a photo is attached THEN the system MAY use Claude vision to suggest the category and a short description (e.g. "pothole, about 1 m wide") and pre-fill checklist answers, which the user confirms.

### Requirement 16: Duplicate / hotspot hint
1. WHEN a new case matches an open case's category and area THEN the case email MAY group them and show "N residents reported this".
