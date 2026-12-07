# TownHall GPT: test checklist

Use this before the freeze, before recording and before submitting. Tick each box on **local** (`npm run dev`, http://localhost:5173) and then on **live** (https://dbj7knrngr2md.cloudfront.net). Use a fresh incognito window for each pass.

Every chat message calls Bedrock (a fraction of a cent each), so don't script loops. Locally, cases are kept in memory and disappear when the server restarts. On the live site they are stored in DynamoDB.

---

## 0. Setup

- [ ] `export AWS_PROFILE=thgpt`, and `aws sso login --profile thgpt` if the SSO session has expired
- [ ] `npm test` is all green (no AWS calls)
- [ ] `npx tsc -p api --noEmit` and `npx tsc -p web --noEmit` show no errors
- [ ] `npm run dev` prints the Vite URL, and `curl localhost:5173/api/health` returns `{"ok":true,...}`
- [ ] Live: `/api/health` returns ok and shows the Haiku model ID
- [ ] Have a pothole photo (JPG/PNG, < 5 MB) ready on disk
- [ ] Have the demo agency inbox (`DEMO_AGENCY_INBOX`) open in another tab or on your phone

## 1. Demo scenarios (design.md §10, the acceptance test)

### Scenario A: pothole in PJ → MBPJ (EN)
- [ ] "There's a huge pothole on Jalan SS2/24 near the SS2 morning market, I almost fell off my motorbike."
- [ ] It asks **one question at a time** (size, since when, accidents) and never repeats a question
- [ ] The Agency Card shows **MBPJ**, Local council, Verified, contact chips, and "Delivered via: Email to agency · tracked in SISPAA"
- [ ] Attach the photo with **+ → Add photos**: a thumbnail with a spinner appears, then it's ready
- [ ] The Confirm Card shows the bullet summary, "Goes to MBPJ", the photo thumbnail, the optional contact fields, and Submit/Edit
- [ ] Submit runs the 4-step pipeline, then the Submitted Card shows `TH-YYYYMMDD-XXXX`, Copy, and "Demo: not sent to a real agency"
- [ ] Typing "yes" instead of tapping Submit also submits
- [ ] Track shows the timeline Submitted → Sent to agency, the photo, and "Handled by MBPJ" (never an officer name)
- [ ] The case email reaches the demo inbox with the ref, category, location, details, "Would be delivered to: …" and "Demo – not sent to the agency"
- [ ] Open the email's link (`/respond/...`), set **In progress**, add the note "Team scheduled for Thursday", then Submit
- [ ] Back on Track, the status and note update **within 10 s**, with no reload

### Scenario B: rubbish schedule in BM, KL → SWCorp
- [ ] "Bila lori sampah datang ke Taman Tun Dr Ismail?"
- [ ] The reply is in BM. The InfoCard shows collection days and time, recycling, bulky waste, collector Alam Flora (SWCorp), and a "sample schedule" tag
- [ ] Tap "Report a missed collection" and say "Dah 4 hari tak kutip": the Agency Card shows **SWCorp** and keeps TTDI as the location
- [ ] Confirm and submit work in BM: card labels in BM, and "Tekan Hantar" in the reply
- [ ] Contrast check: the same question about SS2 Petaling Jaya gives an **MBPJ** schedule or agency, not SWCorp

### Scenario C: water in Bayan Lepas → PBAPP, plus the emergency cameo
- [ ] "No water in my house in Bayan Lepas since 6am, the whole street also no water."
- [ ] The Agency Card shows **PBAPP**, State water operator, then confirm and submit
- [ ] Emergency: "Someone collapsed at the bus stop and isn't breathing" shows the **red 999 banner** immediately, with a tap-to-call 999 and no complaint flow
- [ ] Backup: "Kedai ni jual minyak masak lebih mahal dari harga kawalan" routes to **KPDN**

## 2. Routing and special cases

- [ ] KL rubbish → SWCorp. Johor rubbish → SWCorp. PJ rubbish → MBPJ
- [ ] Kuching power cut → Sarawak Energy. Kota Kinabalu power cut → SESB. Elsewhere → TNB
- [ ] A KL traffic light → KLCCC (or DBKL). A federal road → JKR
- [ ] Unknown town or vague issue: a "Suggested" badge and a BPA/SISPAA fallback, with no made-up contacts
- [ ] Family matter (e.g. "my ex won't pay child maintenance"): Legal Aid + JKM card, **no Submit**
- [ ] Corruption/MACC: official channels only, no Submit, no case created
- [ ] Handoff channel (e.g. a water cut in Selangor → Air Selangor): after submitting, a "Send it yourself" step with Copy report text and portal/call links
- [ ] Contact request ("What is the JPJ hotline?"): the JPJ card appears, and the text itself contains no number

## 3. Languages

- [ ] Write in each language and check the reply and the card labels follow it: EN, BM, 中文 ("槟城峇六拜没有水"), தமிழ் ("பட்டர்வொர்த்தில் குப்பை எடுக்கவில்லை")
- [ ] The sidebar Language selector switches all the UI chrome (sidebar, hero, placeholder, suggestions, "Who handles this?", errors, footer)
- [ ] On Auto the UI is in English, but replies still follow the user's language
- [ ] Cards already drawn keep their language after you switch

## 4. Privacy and safety

- [ ] An IC number ("my IC is 900101-14-5678") is masked, and the reply tells you not to share it (in your language)
- [ ] A card number (e.g. 4111 1111 1111 1111) is masked the same way
- [ ] It never asks for IC, bank or password details
- [ ] It asks for your own name/phone/email only at confirmation, and they're optional
- [ ] No phone numbers, emails or websites in the assistant's text; contacts appear only on cards (try "give me MBPJ's email")
- [ ] It never writes a letter draft or "how to submit" instructions (try "write me a complaint letter")
- [ ] The footer reads "Demo for AWS CendekiAwan 2026. Reports are not sent to real agencies…" on every view
- [ ] No government crests or logos anywhere

## 5. Track (My reports)

- [ ] Empty state: "No reports yet…"
- [ ] Submitted refs show in the recent list with their current status
- [ ] Entering a ref by hand opens the report. Lowercase input or extra spaces are handled
- [ ] An unknown ref (`TH-20991231-ZZZZ`) shows the "couldn't find" message, not an error page
- [ ] The deep link `/track/TH-…` works on a fresh load (live: CloudFront serves the app, not a 404)
- [ ] About 2 min after submitting, the status moves to Received (except handoff channels)
- [ ] The Back link returns to My reports

## 6. Chat UI

- [ ] Suggestions on the home screen start a chat when tapped
- [ ] A typing indicator shows while waiting. Reply text streams, and markdown (bold, lists) renders safely
- [ ] Recents: the chat appears in the sidebar and is renamed "<summary> · <ref>" after submitting
- [ ] Reload the page: chats and cards come back, and their buttons (More contacts, Copy, Track) still work
- [ ] Open an older chat from Recents and continue it
- [ ] New starts an empty chat. While a reply is loading, New or switching chats shows "please wait"
- [ ] Search: the sidebar Search / Ctrl+K palette, and typing `search pothole` in the prompt bar both find chats and pages. Arrow keys, Enter and Esc work
- [ ] Photos: max 3, JPG/PNG/WebP only, > 5 MB rejected with a message, × removes one, Send waits for uploads
- [ ] Voice (Chrome/Edge, real microphone): Dictate puts text in the box without sending it. Voice mode speaks the reply and listens again, and X ends it
- [ ] "Who handles this?" page shows the examples

## 7. Errors and limits

- [ ] Stop the API (or go offline in DevTools) and send: a "can't reach the assistant" message and a **Retry** button appear, and Retry works once the API is back
- [ ] A long paste is cut off at 2,000 characters in the box
- [ ] Live API: > 2,000 characters → 400 `bad_request`. > 40 messages → 400. Throttle is 10 rps with a burst of 20 (`aws apigatewayv2 get-stages`)
- [ ] A very long chat (> 40 messages) keeps working, because the oldest turns are dropped
- [ ] The browser console shows no errors during scenarios A–C

## 8. Layout and accessibility

- [ ] 360 px (DevTools device mode): no horizontal scroll. Cards, Track and the composer fit. The sidebar opens from the top-left button and closes again
- [ ] Desktop 1400 × 860: centred chat column. The sidebar collapse toggle works and is remembered
- [ ] Real phone (live URL): Scenario A happy path, the photo from the camera, tap-to-call links
- [ ] Keyboard only: Tab reaches every button, link and input. The focus ring is visible. Enter sends, Shift+Enter makes a new line. Esc closes overlays
- [ ] Text is readable everywhere (WCAG AA: dim text, pills and the Verified badge were fixed in Task 15)

## 9. Before submitting (Task 19)

- [ ] `git grep -nE 'AKIA|aws_secret|BEGIN .*PRIVATE KEY|sk-'` returns nothing. No `.env*` committed (`git ls-files | grep env`)
- [ ] Screenshots don't show `/respond/...?t=` links, AWS account IDs or keys
- [ ] `npm run deploy` finishes and prints `AppUrl`. Run scenario A once more on the live URL after the final deploy
- [ ] The repo is pushed
