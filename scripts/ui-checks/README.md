# UI checks (headless Chrome)

These are the browser checks used in the Kiro session. Each one opens the dev server, seeds example reports in
`localStorage`, mocks `/api/chat` where needed, and prints what it measured. Screenshots are saved to the current folder.
They are not project dependencies and are not run by `npm test`.

## Setup (once)
```powershell
cd scripts/ui-checks
npm install
```
This installs `puppeteer-core` here only (it uses the installed Chrome at `C:\Program Files\Google\Chrome\Application\chrome.exe`).

## Run
Start the app first with `npm run dev` from the repo root, then from this folder:

| Script | Checks |
|---|---|
| `node guide.js` | Prompt-bar guide: search words, dates, status, older matches, chats, 中文/BM, chat not hijacked, collapsed sidebar opens |
| `node sections.js` | Recent Reports / Recent Chats labels in 4 languages, dropdowns, choice saved across reload |
| `node glass.js` | Glass blur on floating panels (set `$env:GLASS="full"` to emulate transparency on) |
| `node motion.js` | Press squish and spring, pointer light, pop-open animation |
| `node screenshots.js` | Home with example reports, guide highlight, View all page |
| `node video-frames.js` | Re-extracts the stills in `docs/riff28-reference/frames` from the Figma recording (needs no ffmpeg) |

This PC reports reduce-motion and reduce-transparency. `glass.js` and `motion.js` emulate `no-preference` through CDP to test the full effect.
Some scripts still print checks for the Home "Recent reports" row, which was removed. Those lines are expected to show nothing.
