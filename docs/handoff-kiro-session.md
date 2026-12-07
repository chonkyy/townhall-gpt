# Handoff: Kiro session, 7 Dec 2026 (frontend work)

This file records everything asked for and built in the Kiro session, the current state, and where to pick up.
The user is the frontend teammate. The backend author (Ramadhan) owns `api/`, `infra/` and `main`.

## Current state (end of session)
- Branch `main` at `82a9641` (equal to `origin/main`, "Task 12A: agency email loop").
- **Uncommitted frontend work** (items 6–10 below) is in the working tree, not committed and not pushed:
  `web/index.html`, `web/src/legacy/app.js`, `web/src/legacy/i18n.js`, `web/src/styles.css`, `web/src/cards.ts`.
- New, untracked: `CLAUDE.md`, this file, `docs/update-i18n-voice-search.md`, `docs/riff28-reference/`, `scripts/ui-checks/`.
- `package-lock.json` shows as modified only because of Windows `npm install` churn. Don't commit it (`git checkout -- package-lock.json` is safe).
- Checks at handoff: `npm run build -w web` (type check plus build) passes, and `npm test` passes 126/126.
- **Next task: the Riff 28 card-shuffle deck in the sidebar** (not started). See "Next task" below and `docs/riff28-reference/BRIEF.md`.

Suggested way to save the uncommitted work:
```powershell
git checkout -b feature/sidebar-reports-guide-glass
git add web/index.html web/src/legacy/app.js web/src/legacy/i18n.js web/src/styles.css web/src/cards.ts CLAUDE.md docs/handoff-kiro-session.md docs/update-i18n-voice-search.md docs/riff28-reference scripts/ui-checks .gitignore
git commit -m "Sidebar Recent Reports cards, prompt-bar guide highlight, collapsible sections, liquid glass look and motion"
git push -u origin feature/sidebar-reports-guide-glass
```
Then open a PR into `main`. Check the frames first: they are cropped to the prototype, but the repo is public.

## Update after pushing (7 Dec, evening)
- The work above is committed and pushed as **`feature/sidebar-reports-guide-glass`** (`18fdb01`). It is **not merged** into `main`, by the user's choice.
- While this session ran, the teammate pushed **11 commits to `main`** (up to `128f096`): Tasks 11, 13, 14 and 15, agency logos and maps, and
  `docs/test-checklist.md`. They touch the same five web files as this branch (`index.html`, `cards.ts`, `app.js`, `i18n.js`, `styles.css`),
  so bringing `main` into this branch will need conflict resolution.
  **Do that first** (`git merge origin/main` on the feature branch, then fix conflicts, build, and rerun the ui-checks) before building the Riff 28 deck.
  Task 15 also added a mobile menu button and contrast fixes, so check that they still work after the merge.

## What was done, in order

### 1. Repo setup
The workspace was git-initialised and `origin` set to `https://github.com/chonkyy/townhall-gpt.git`. Remote `main` was pulled in
and `npm install` run. The dev server is started with `npm run dev`.

### 2. Full UI translation (EN, BM, 中文, தமிழ்), **merged**
Picking a language in the sidebar switches the whole UI: sidebar, hero, placeholder, suggestion chips, pages, search, toasts,
errors and voice labels. It also sets speech input (`en-MY`, `ms-MY`, `zh-CN`, `ta-MY`) and speech output (`ta-IN` for Tamil).
Auto-detect shows the UI in English. Tamil and Chinese font fallbacks were added. The translations were written by the AI and
**have not been checked by native speakers**.

### 3. Hands-free voice mode, **merged**
After the assistant speaks, the mic reopens, so the conversation continues without typing. While it's on, the mic orb sits in the middle
of the prompt bar (Listening, Thinking, Speaking) and the voice button turns into an **X** that ends voice mode. Long replies are
spoken sentence by sentence. Needs Chrome or Edge.

### 4. Prompt-bar search and right-edge scrollbar, **merged**
The chat scroller spans the full width, so the scrollbar sits at the right edge. Typing `search …` shows matches under the bar
(above it in a chat). Items 2–4 were pushed as `feature/i18n-voice-search`, then merged by the teammate (`758305f`).
`docs/update-i18n-voice-search.md` summarises them.

### 5. Teammate's work pulled (Tasks 6–10, 10A, 12A)
Directory data, the routing engine (60 tests), tool loop, chat cards, cases with `TH-` refs and tracking, agency directory with delivery
channels, and the SES agency email loop.

### 6. Sidebar redesign, uncommitted
- Removed the **Search** and **Who handles this?** buttons and the old "My reports" button. Those pages are still reachable
  through Ctrl+K and prompt search.
- **Recent Reports** section: the 3 newest reports as compact cards, then **View all**, which opens the full My reports list in the main area.
  Each card has a status box with a colour per status, a progress count such as 2/5 with a 5-step bar (× when rejected), the title, and status · date.
  Empty state: "No reports yet". Statuses refresh on load and when the tab becomes visible (`refreshRecent`).
- A Claude-style "Recent reports" row of cards on Home was tried, then **removed** at the user's request (the cards belong in the sidebar).
- Code: `renderRecentReports`, `refreshRecent` and `shortDate` in `app.js`; `.rr-*` styles in `styles.css`.

### 7. Prompt-bar guide ("light it up"), uncommitted
Whatever you type in the prompt bar either goes to the chat or acts as a search. A search lights up where to click.
- **Triggers:** explicit words always search: `search`, `search for`, `cari`, `搜索`, `தேடு`.
  Soft openers only count when something matches, otherwise the text goes to the AI: `where is/are`, `where's`, `show (me)`,
  `find`, `where can/do i find`, `di mana`, `tunjuk(kan)`, `papar`, `carian`, `查找`, `在哪(里)`, `哪里`, `显示`, `எங்கே`, `காட்டு`, `காண்பி`.
  A bare `search` shows a hint.
- **Matching:** report summary, ref, agency, status (in all 4 languages) and created date in many formats (`7 Dec`,
  `December 7`, `7/12/2026`, `2026-12-07`, weekday, today/yesterday in 4 languages). Whole phrase first, then all keywords.
  Order: reports → chats → pages → "nothing matches".
- **Highlight:** an orange pill blinks **3 times** over 2.1 s behind the target, then stays solid. Any click or Esc clears it.
  Targets: the matching sidebar report card; **View all** if the match is older than the 3 shown (the report then lights up on the list page after the click);
  the chat in Recent Chats; the "Recent Reports" label for generic asks ("where is my reports").
  It opens a collapsed sidebar or a minimized section (without saving that choice), and shows a toast (spoken in voice mode).
- The live dropdown appears only for explicit `search …`. Enter lights things up. Arrow keys then Enter open an item.
- The blink plays even with reduce-motion on, because it is an opacity fade with no movement.
- Code: `GUIDE_WORDS`, `parseGuide`, `reportText`, `matchBy`, `tryGuide`, `lightUp` and `applyPending` in `app.js`; `.guide-hl` styles; `guide*` keys in `i18n.js`.

### 8. Section labels and dropdowns, uncommitted
"Recent reports" became **Recent Reports** and "Recents" became **Recent Chats** (BM: Laporan Terkini / Sembang Terkini,
中文: 最近的报告 / 最近的对话, தமிழ்: சமீபத்திய புகார்கள் / சமீபத்திய அரட்டைகள்). Each header is a button with a chevron that
minimizes or opens its list. The choice is saved in `thgpt.sections.v1`. The language box stays pinned to the bottom.

### 9. Liquid glass look, uncommitted
Static glass (no blur, because it sits on a static background) on the prompt bar, report cards and the active **New** button:
a translucent gradient fill, a bright top edge, a gradient 1px rim (`::after` with a mask) and an inner glow.
Live blur (`backdrop-filter`) is used only on floating panels: the search dropdown, the + menu, the toast and the Ctrl+K search window.
The main area got soft orange (top-right) and blue (bottom-left) ambient glows.
Fallbacks: reduce-transparency keeps the look but drops the blur (opaque base); increased contrast gives solid panels with strong borders;
browsers without blur support get opaque panels.

### 10. Liquid glass motion, uncommitted
- `--spring`: a damped-spring `linear()` easing (about 9% overshoot) with a `cubic-bezier` fallback.
- Press squish: buttons, chips, nav items and cards scale down while pressed and spring back.
- Pop-open: the dropdown and the + menu rise and grow from 95% with the spring, from the control that opened them. The toast springs in.
  With reduce-motion this becomes a 200 ms fade.
- Pointer light: a soft glow plus a bright rim spot follow the mouse on `.composer` and `.rr-card`
  (fine pointers only; `--mx` and `--my` are set in `app.js`, once per frame at most).
- Not done: droplet merging (SVG gooey filter) and true refraction (SVG displacement). Both cost too much or show little in this dark UI.

## Next task: Riff 28 card shuffle **in the sidebar Recent Reports** (not started)
The user's full brief, the frame analysis and an adaptation plan are in **`docs/riff28-reference/BRIEF.md`**. The user decided the
deck goes **in the sidebar, replacing the Recent Reports card list**, not as a standalone page.
Figma (node 1:1111) could not be opened, so there's no access or token. The visual reference is a phone recording of the Figma prototype.
23 cropped stills are in `docs/riff28-reference/frames/`.

Decisions to confirm with the user before or while building (defaults are in BRIEF.md):
1. What each card shows (number, pill, title, subtitle) for a report.
2. Palette by position (01–05, as in Figma) or by status.
3. Card size in a 272 px sidebar, and how much room Recent Chats keeps on short screens.

## Other open items
- **Plan:** per `tasks.md` the feature freeze was **17:00 on 7 Dec**. The remaining items are Task 11 (local info),
  13 (photos), 14 (routing eval), 15 (polish), 16 (rehearse and record), then on Tue the deck PDF, video and submission by 11:00.
  Weigh the Riff 28 deck against recording time, and agree it with the teammate.
- Native-speaker check of the BM, 中文 and தமிழ் UI text.
- Nothing from items 6–10 has been tried against the live AI or with a real submitted case. It was tested in headless Chrome with
  seeded `thgpt.refs.v1` data and a mocked `/api/chat`.
- `npm audit` reports 8 vulnerabilities from dependencies (not addressed).

## How things were verified
`scripts/ui-checks/` holds the puppeteer scripts used in this session (guide highlight, sections, glass, motion, screenshots,
video frame extraction). They seed fake reports, mock `/api/chat` and print what they measured.

## First message to paste into Claude Code
> Read CLAUDE.md, docs/handoff-kiro-session.md and docs/riff28-reference/BRIEF.md. First commit the uncommitted frontend work to a
> feature branch as described in the handoff (don't include package-lock.json). Then build the Riff 28 card-shuffle deck inside the
> sidebar's Recent Reports section, replacing the compact card list, following BRIEF.md and the frames in docs/riff28-reference/frames.
> Ask me about the open decisions in BRIEF.md before you start styling. Keep all 4 languages, the guide highlight and the
> section dropdown working, and run `npm run build -w web` plus the ui-checks before you report back.
