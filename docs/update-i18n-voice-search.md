# Update: UI translations, hands-free voice mode, prompt-bar search

**Branch:** `feature/i18n-voice-search`  
**Commit:** `656c4f6`  
**Repo:** https://github.com/chonkyy/townhall-gpt  
**Pull request:** https://github.com/chonkyy/townhall-gpt/pull/new/feature/i18n-voice-search

## What changed

### 1. Language switching (English, Bahasa Melayu, 中文, தமிழ்)
- Picking a language in the sidebar changes the whole interface. That covers the sidebar, hero text, placeholder, suggestion chips, "Who handles this?" page, search, error messages, toasts and voice labels.
- Speech recognition and spoken replies use the selected language (`en-MY`, `ms-MY`, `zh-CN`, `ta-MY` for input; `ta-IN` for Tamil speech output).
- Auto-detect shows the interface in English. The assistant still replies in the user's language.
- Added Tamil and Chinese font fallbacks so the text renders correctly.
- All translations are in the new file `web/src/legacy/i18n.js`. Elements in `index.html` use `data-i18n` attributes.
- The Malay, Chinese and Tamil text was written by the AI and has not been reviewed by a native speaker.

### 2. Hands-free voice mode
- After the assistant finishes speaking, the microphone turns back on, so the conversation continues without typing.
- While voice mode is on, the mic icon and a status label (Listening, Thinking, Speaking) appear in the middle of the prompt bar.
- The voice button becomes an **X** in its original position. Pressing it ends voice mode.
- Long replies are spoken in sentence chunks, because Chrome cuts off long utterances.
- If the assistant can't be reached, the error is spoken and the mic keeps listening.

### 3. Search from the prompt bar
- Typing `search pothole` or `search (pothole)` shows matching chats and pages.
- Results appear under the bar on the home screen and above it inside a chat.
- Arrow keys move through results, Enter opens one, and Esc clears the search.
- The words `cari`, `搜索`, `查找` and `தேடு` also trigger it.

### 4. Scrollbar
- The chat scroller now spans the full width, so the scrollbar sits at the right edge of the window. Messages stay in the centred column.

## Files changed
- `web/index.html`
- `web/src/main.ts`
- `web/src/styles.css`
- `web/src/legacy/app.js`
- `web/src/legacy/i18n.js` (new)

## Testing
- Tested in headless Chrome with a fake microphone, speech voice and chat API.
- All four languages switched correctly.
- A voice conversation ran two full rounds without typing, and the X button ended voice mode.
- Prompt-bar search worked on the home screen and in a chat. There were no console errors.
- Not tested with a real microphone or against AWS Bedrock.

## Known limits
- Voice mode needs Chrome or Edge.
- Spoken Tamil and Malay replies need a matching voice installed on the computer. Otherwise the browser uses its default voice.
- `package-lock.json` was left out of this commit on purpose.
