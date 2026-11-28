# Prototype checklist

The clickable prototype (`Prototype.dc.html` in the [design canvas](https://claude.ai/code/artifact/701fc3e6-c205-4632-9227-3047c7cc26f4)) against the app, component by component, made on 28 November 2026. The polish pass works through the gaps; the kept components must stay. Prototype references are its line numbers.

Left out on purpose, by earlier decisions: barcode scanning (asking is photo and search only), the drawings (stand-in shapes), and the other five looks (Look F only).

## Polish pass, 28 November 2026 (branch `polish`)

Done, as in the prototype: Ask's hero ("What's behind this?"), the Photo / Type switch with a large viewfinder, a suggested match as you type, the ES / EN switch, and "Or open a trace" as ruled rows marked Sample, Sourced, Draft or Category; screens sliding in from the right going deeper and from the left coming back; the dimmed "Reading photo" overlay; Confirm's "You asked" / "You photographed" echo, "Exact trace · N levels", and no bottom bar there; the "›" on parts that go deeper; the peek card and tiles rising in, a new lens fading in; going deeper opening on Made of; stop cards naming where they lead ("Open: Refinery, South Korea", "See where it stops"); the "All parts" chip (every part's route on one map, each part's distance, the total in all); toasts dropping in at the top with a check mark, one look everywhere, 2.2 s; the Saved card with a small drawing, parts and levels, where it stops, Sample or Sourced, rising in, earlier saves as rows under "Earlier", and "Open a sample trace" when nothing is saved; bottom sheets for Share (Copy link, Share to WhatsApp) and Add your record ("Free, always…", Not now); and the How to read tab.

Kept different on purpose (decided 28 November): Confirm opens a trace on one tap (no radio and "Trace it" step), and saving stays on the trace and says whether the save reached the server.

Still open: the producer sheet's "Leave my contact" needs a contact address to send to; until there is one the sheet offers Not now only. The bottom bar's first tab still says "Trace" (the prototype's "Ask").

## Gaps found, in the order a demo user would notice them

1. **Ask has lost its hero** (54–55, 66–85). The prototype asks "What's behind this?" with a one-line subtitle, a Photo / Type switch (`tablist` "How to ask", the current mode filled in accent), a large viewfinder for Photo, and a suggested match under the text field. The app opens on its name, a longer tagline, a search box and an outlined "Take a photo" button.
2. **No screen transitions** (15–16, 25–26). Screens slide 28 px in from the right going forward and from the left going back, in 0.3 s. The app swaps screens instantly.
3. **The photo wait has no overlay** (475–480). A dimmed screen with a card: a pulsing "READING PHOTO", "Looking for a match". The app shows one line in place of the button.
4. **Confirm chooses, then commits** (100–123). A title "Is this it?", "You asked" / "You photographed" over the query in a box, options as a `radiogroup` (radio dot, accent border on the chosen one, "Exact trace · 4 levels"), and a "Trace it" button pinned at the bottom. The app opens a trace on one tap, has no level count, shows the bottom bar on Confirm, and its list on Ask skips Confirm.
5. **Part labels lost their "›"** (243–245). The cue that a part goes deeper.
6. **The trace screen is still after its entry**: the peek card rises in over 0.4 s (323–334), lens content fades in over 0.35 s (150), measure tiles rise in (293–301). The app keeps the parts exploding apart and the labels arriving late, but not these.
7. **Journey** (251–282, 667, 764–771): going deeper returns to Made of (the app keeps the lens); stop cards name their action ("Open the wet mill", "See where it stops"; the app always says "Look inside"); an "All parts" chip.
8. **Saving** (668, 468–473): the prototype goes to Saved with "Saved. Opens without a connection."; its toast drops in at the top with a check mark, for 2.2 s. The app stays on the trace, and its toast sits at the bottom, without an icon or motion, with two separate toast implementations.
9. **The Saved card** (382–404): a thumbnail drawing, the part count, "known to level 3 of 4", "Stops at the farm", "Sourced · saved 27 Nov 2026", and it rises in; the empty state has an "Open the coffee trace" button; older saves sit under "Earlier" as short rows. The app has one line of levels and where the record stops, and every save as a full card.
10. **Bottom sheets** (451–466, 753–754): a scrim, a panel rising with a handle, `role=dialog`. Share opens one explaining the card, with Copy link and Share to WhatsApp; "Add your record" opens the producer sheet ("Add your farm's record", "Leave my contact", "Not now"). The app has no sheet: Share uses the phone's share sheet, and "Add your record" shows a "comes next" message.

Smaller: Ask's language switch shows both languages (ES / EN) with the current one marked (45–50); the first tab is "Ask" in the prototype, "Trace" in the app; the list on Ask marks real traces "Sourced" (87–92).

## Kept, and to keep

- Depth strip: visited, current (accent, ringed), ahead and the dashed last dot, with tap-to-go-up and labels (139–144).
- Made of: parts explode apart on entry, centre line, labels and leader lines arriving late, label pills pressed in accent, tap again to close (19, 29–30, 153–166).
- Lens bar: three icon tabs, hidden where the record stops (349–356).
- Info band: a summary line and a hint per lens (335–340); the app adds a polite live region.
- Peek card: title, grade word, body, Close and the main action (323–334); the app says more (origin, amount, what knowing it would take).
- Journey map: names, scale bar, north arrow, a dashed area for an unknown place, lines drawing on, stop pills opening a peek (256–282). The app adds real base maps, the tour, entry arrows, the credit and the stop list.
- What it took: Journey / Environment / Labour, tiles with label, value and grade word, a source in the peek (288–301, 786).
- Where the record stops: the break-line drawing and its text (305–317).
- Saved: the heading, Retry for a save that wasn't sent (405–408).
- How to read, and the three tips (358–373, 414–439): built 28 November.
- Accessibility: drawings and maps as images with text, pressed and current states, labelled icon buttons, the toast as a status.
- Reduced motion turns all motion off (37).

## Better than the prototype; keep

- The trace title wraps to two lines before it is cut, for Spanish.
- The Saved card's figures carry their grade words.
- Live regions on the info band, the offline bar and the photo status; alerts on errors.
