# TownHall GPT — notes for Claude Code

Hackathon entry (AWS CendekiAwan 2026, Stage 2). A chat assistant where anyone in Malaysia reports a problem in
English, Bahasa Melayu, 中文 or தமிழ். The AI collects the details; **our code** picks the responsible agency from
curated data. **Deadline: 12:00 MYT Tue 8 Dec 2026** (target 11:00).

## Read first
1. `docs/handoff-kiro-session.md`: what was done in the last session (in Kiro), the uncommitted work, and the next task.
2. `docs/riff28-reference/BRIEF.md`: the next task (card-shuffle deck in the sidebar), with frames from the Figma prototype.
3. `.kiro/specs/townhall-gpt/design.md` (authoritative), `tasks.md` (progress), `requirements.md`.
4. `docs/handoff.md`: the backend author's handoff (architecture, cost, demo script).

## Layout
- `web/`: Vite + vanilla TypeScript/JS UI (no React). Entry `web/src/main.ts` loads, in order:
  `setup.ts` (sets `window.THApi`, `window.THCards`) → `legacy/i18n.js` (`window.THI18n`) → `legacy/app.js` (the app, one IIFE).
  `/respond/{ref}` loads `respond.ts` instead (the agency's page from the email links).
- `web/src/cards.ts`: chat cards, track page and detail HTML, plus the **track-page strings** (`tstrings`, 4 languages).
- `web/src/legacy/i18n.js`: **UI strings** for all 4 languages (`en`, `ms`, `zh`, `ta`). `data-i18n`, `data-i18n-ph` and `data-i18n-label` attributes in `index.html`.
- `web/src/styles.css`: all styles. The newer blocks are appended at the end (recent reports, guide highlight, sidebar sections, liquid glass, motion).
- `api/`: one Lambda (TypeScript). Bedrock chat with a tool loop, the routing engine (`api/src/routing`), cases, SES email. Tests use vitest.
- `infra/`: AWS CDK stack (ap-southeast-5). Live site: https://dbj7knrngr2md.cloudfront.net

## Commands (Windows PowerShell)
- `npm install`, then `npm run dev` (API on :3001 and web on :5173; Vite proxies `/api`).
- `npm run build -w web`: type check (`tsc`) plus the production build. Run this after every web change.
- `npm test`: API tests (126 passing at handoff).
- `npm run deploy` needs AWS credentials and belongs to the backend teammate. **Ask before deploying.**
- PowerShell 5: chain commands with `;`, not `&&`.

## Rules that matter
- **Every UI string exists in all 4 languages.** Add a key to all four blocks in `i18n.js` (or `cards.ts` for track-page text).
- Chats are restored from saved `innerHTML`, so anything rendered in the thread must work from `data-*` attributes and the
  delegated click handler at the bottom of `app.js`, not from per-element listeners.
- Browser storage: `thgpt.convs.v1` (sessionStorage, chats), `thgpt.refs.v1` (localStorage, the user's report refs),
  `thgpt.lang`, `thgpt.sections.v1` (which sidebar sections are minimized), `sidebarCollapsed`.
- Product rules from the spec: label everything as a demo, no government logos, never ask for IC, bank or password details,
  no invented contacts, and the agency comes from the routing engine, not the model.
- The design target is a Claude-style dark UI with an orange accent (`--accent: #CF7B59`) and an Apple "liquid glass" feel.

## Environment gotchas (this PC)
- **Windows reports "reduce motion" and "reduce transparency"** (animation and transparency effects are off in Windows settings).
  Chrome, including headless Chrome, passes both to the page, so the spring pop-ins and the glass blur are switched off here
  by design. To see or test the full effect, emulate the media features
  (CDP `Emulation.setEmulatedMedia` with `prefers-reduced-motion` and `prefers-reduced-transparency` set to `no-preference`).
- Some source files use CRLF line endings. Keep the existing line endings when editing.
- `npm install` on Windows rewrites `package-lock.json` (about 39 lines removed). **Don't commit that churn** unless you changed dependencies.
- Chrome is at `C:\Program Files\Google\Chrome\Application\chrome.exe`. ffmpeg is not installed (frames were extracted with Chrome, see `scripts/ui-checks/`).
- Browser checks use puppeteer-core and live in `scripts/ui-checks/` (see the README there). They are not project dependencies.

## Git
- Repo: https://github.com/chonkyy/townhall-gpt (**public**). The backend teammate commits to `main`.
  Do UI work on a feature branch and open a PR (the earlier `feature/i18n-voice-search` branch was merged this way).
- Don't commit `docs/riff28-reference/*.mp4` (personal phone footage, gitignored).
- Pushing uses Git Credential Manager. The GitHub sign-in was already done on this PC.
