# Riff 28 — Card Shuffle: brief, reference and sidebar plan

**Where it goes (user's decision):** inside the sidebar's **Recent Reports** section, replacing the compact report cards
(`#sideReports`, rendered by `renderRecentReports()` in `web/src/legacy/app.js`). It is not a standalone page.
The brief below was written for a standalone 576 × 1024 screen. Its sizes are the reference to scale down from, and its
"no sidebar / no nav bar" rule doesn't apply to the sidebar version.

## Reference material in this folder
- `frames/focus-deck-tNN.Ns.png`: 23 stills, one every 0.5 s, cropped from a phone recording of the **Figma prototype running**
  (11.3 s). They show all five cards, the stacked deck, the shuffle transition and the dots.
- `WhatsApp Video … 7.10.06 PM.mp4`: that recording (local only, gitignored).
- `WhatsApp Video … 7.12.59 PM.mp4`: a phone recording of the **Android recent-apps switcher** (horizontally stacked app cards
  being swiped). Probably meant as a feel reference for swiping. **It shows personal chats, so it stays local and gitignored.**
- Figma node 1:1111 (`https://www.figma.com/design/kwPVUu4neIQd4cB83y5DBX?node-id=1-1111`) was **not accessible**
  (no Figma connection, needs login). A static PNG export or a read-only token would give exact values.

## What the frames show (observed; colours are approximate, filmed off a laptop screen)
- **A stacked deck, not a single card.** Behind the active card, 2–3 cards peek out **above its top edge**. Each sits a little higher,
  is slightly narrower, and is tilted by a degree or two. They show the colours of the cards that come next.
- **Shuffle transition (arrow = next):** the top card slides **right** about half its width and **tilts clockwise** (about 8–12°),
  then tucks behind the deck. The next card, already underneath, settles forward into place (slight scale-up, moves down into position).
  Going backward mirrors it. The mid-transition frames are 1.5 s and 7.5 s. It's well under a second (est. 450–600 ms, eased).
- **Palettes** (light at the top or top-left, darker toward the bottom):
  | # | Pill | Title | Gradient (approx.) | Text |
  |---|---|---|---|---|
  | 01 | Mode | Focus | lavender `#B9AEF8` → violet `#6F5DE8` | off-white |
  | 02 | Studio | Create | lemon `#F4E35F` → golden `#E0C232` | near-black |
  | 03 | Atlas | Explore | mint `#86E8C0` → sky blue `#8EB6F2` (diagonal) | near-black |
  | 04 | Forge | Build | pale lilac `#F3F0FB` → lavender `#C8BEF2` | near-black |
  | 05 | Launch | Ship | silver-white `#F1F1EC` (faint green tint) → lilac-grey `#D6D4E6` | near-black |
- Fine diagonal wave lines are visible on the cards. They may be a subtle texture or camera moiré, so treat them as optional and very faint.
- Two thin concentric rings at the lower right of each card, clipped by the card edge.
- Dots: 5, centred under the deck. The active one is off-white and slightly larger, the rest muted grey.
- Background: near-black with a violet glow left of the card and a golden/olive glow below right. The edges stay dark.

## Sidebar adaptation plan (defaults; confirm the starred ones with the user)
- **Size:** the sidebar is 272 px with 10 px padding. A card about **216 × 270 px** (4:5) is 0.5625 × the reference, so:
  number about 63 px, title about 32 px, subtitle about 12–13 px, padding about 17 px, radius about 17 px. Allow about 20 px above
  for the peeking back cards and about 44 px for the dots row. Recent Reports is collapsible already.
  On short windows, shrink the card before squeezing Recent Chats to nothing.
- ★ **Card content for a report:** number = position, newest first (01–05); pill = status label (localised,
  `cards.tstrings(lang)[status]`); title = agency (short, large); subtitle = report summary (1–2 lines, ellipsis).
  Alternative: summary as the title at a smaller size. Check the real agency name lengths in `api/src/data/` first.
- ★ **Palette:** by **position** (01–05, exactly as Figma, with status shown in the pill), or by status.
- **Deck size:** the 5 newest reports. **View all** stays under the dots for the full list.
  With 0 reports keep the "No reports yet" line. With 1 report, no dots and no arrow.
- **Clicks:** the arrow = next (wraps 05 → 01). The card body opens that report's tracking page (`data-track`, `openTrack`).
  Dots jump straight to a card. Left/right keys work while focus is in the deck. Horizontal swipe on touch, with `touch-action: pan-y`
  so vertical scrolling still works. No autoplay. One active-index state drives the card and the dots.
- **Accessibility:** semantic buttons; `aria-label`s such as "Next report" and "Report 2 of 5" in all 4 languages; `aria-current` on the
  active dot; visible focus; at least 44 × 44 px hit areas on the arrow and dots without enlarging the visible dots.
- **Reduced motion:** switch cards without sliding or rotating. This PC reports reduce-motion, so emulate `no-preference` to see the animation.
- **Keep working:** the prompt-bar guide (a search that matches a report should jump the deck to it, then light it), the
  section dropdown, status refresh (`refreshRecent`), language switching, and the glass pointer light and press squish if they suit the look.

## The user's original brief (verbatim)

Build “Riff 28 — Card Shuffle,” a single-screen interactive web prototype.

Figma reference:

https://www.figma.com/design/kwPVUu4neIQd4cB83y5DBX?node-id=1-1111

If you have Figma access, inspect node 1:1111 and use its exact typography, gradients, spacing, assets, and any prototype motion you can retrieve. Otherwise, use the attached screenshot as the visual target and the measurements below as a guide. Rebuild it as a real interface, not a flattened screenshot.

Visual reference

- The reference viewport is 576 × 1024. Fill the screen with a near-black background, a soft violet glow behind the left half of the card, and a muted golden glow below and to its right. Keep the edges dark.

- At approximately x:38, y:62, place the small, widely tracked gray label “RIFF 28.” Beneath it, place the off-white heading “Card shuffle” in Inter, approximately 34 px.

- Show one portrait card, centered horizontally. At the reference size, its bounds are approximately x:96, y:312, width:384, height:480. Use a 4:5 aspect ratio and about 30 px corner rounding. Preserve the generous gap between the heading and the card.

- The initial Focus card uses a lavender-to-deep-violet gradient, with the lighter color at the top. Add two thin, translucent concentric rings toward the lower right, clipped by the card edges. The rings are decorative and sit behind the text.

- Inside the card, put a large, thin, off-white “01” at top left, a translucent outlined “Mode” pill at top right, and “Focus” above “Deep work, no pings” near the bottom left. Place a circular translucent right-arrow button at bottom right. Use about 30 px of card padding, with the number around 112 px, title around 56 px, and subtitle around 22 px at the reference size.

- Center five small pagination dots under the card. At the reference size, their centers sit around y:862. The active dot is off-white; the rest are muted gray. Keep the dots visually small but give each a generous hit area.

- Don’t add a navigation bar, sidebar, extra text, or visible controls not shown in the reference.

Deck content — number | pill | title | subtitle

01 | Mode   | Focus   | Deep work, no pings

02 | Studio | Create  | Sketch the first idea

03 | Atlas  | Explore | Wander through ideas

04 | Forge  | Build   | Make it real, in code

05 | Launch | Ship    | Share it with the world

Behavior

- Start on 01 Focus. Clicking the card’s arrow advances in order and wraps from 05 back to 01. The word “shuffle” describes the visual card change; do not randomize the order.

- Clicking a dot jumps directly to that card. Support left/right keyboard arrows when focus is within the carousel and horizontal swipe on touch screens without blocking vertical scrolling.

- Keep the card content and active dot synchronized from one active-index state. Do not autoplay.

- If Figma provides no usable motion, use a brief deck-like transition: the outgoing card shifts sideways and tilts slightly, and the incoming card settles into the same position. Reverse direction when going backward. With prefers-reduced-motion, switch cards without sliding or rotating.

- Use semantic buttons, accessible names, an active-state indicator, and visible keyboard focus. Give the arrow and dot buttons at least 44 × 44 px hit areas without enlarging the visible dots.

- On narrower or shorter screens, scale the card and tighten vertical gaps while keeping all text and controls usable. On wide screens, keep the deck centered rather than stretching it.

Implementation and acceptance

- Use the existing project stack. If starting from scratch, use React, TypeScript, and Vite. Keep it frontend-only, with a data-driven card component and no backend or accounts.

- Use original Figma assets and card palettes where available. If only the screenshot is available, match Focus closely and treat the other palettes as approximations, not verified originals.

- Compare the initial screen against the reference at 576 × 1024. Verify all five cards, wraparound, dot selection, keyboard navigation, swipe, and reduced motion. Confirm no clipping or horizontal overflow on a small phone. Run the project’s type check and production build.
