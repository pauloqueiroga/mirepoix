# Mirepoix Kanban-in-a-file

Update this file with Wish List items, To-Do items and In Progress items. Done items disappear from here (check history if you need that).

Commit changes to this file together with the changes being implemented.

Items have IDs (e.g. `R1.5`) so that commits, tests and decisions can refer to them. `Dn` points to an entry in [DECISIONS.md](DECISIONS.md). An item is done only when its behavior is covered by tests (see README › Working agreements).

## Wish List

### Planned releases, in order

**R4 · Smart paste.**

- **R4.1 Whole-recipe paste.** One box. Sections are found by their headings in English or Portuguese (Ingredients/Ingredientes, Preparation/Method/Modo de preparo, Variations/Variações, Notes/Notas/Dicas).
- **R4.2 Steps and stray ingredients.** Split steps on numbered lines and paragraphs, and spot ingredient-looking lines that have no heading.
- **R4.3 Paste into an existing recipe.** The pasted text is appended to the section you choose.

### Later (on the website's timeline, D25)

- **Timers from steps.** "Bake 10–12 minutes" comes with a timer that keeps time and rings even with the screen asleep. Taken out of R5 because browsers stop a page's timers when they see fit (D25); likely to come with the native apps.
- **Apps in the stores.** Native apps from the App Store for iPhone and iPad, and from Google Play for Android.
- **Your cloud.** Sync and share through iCloud, Google Drive, Dropbox and others, without needing GitHub.
- **More languages.** Screens, and reading ingredients, in languages beyond English and Portuguese.

### Someday, maybe

- Print-friendly view
- Change the passphrase (re-encrypts everything)
- Link a new device with a QR code
- Recipe history and restore, using the data repo's commits
- Links between recipes ("see Pâte brisée")
- Photos of the dish or the book page, encrypted

## To-Do

(nothing right now)

Every item ends with something you can do in the running app (`npm run dev`), not just new code.

## In Progress

**R5 · Your measures, and more for cooking (D21–D23, D25).** On `feature/scale-export-measures`, waiting for review. Version 0.6.0.

- **R5.1 More ways to write equivalents.** In the editor, type `2 cups / 437 g butter`, `2 xícaras ou 437 g de manteiga` or `2 1/4 cups flour or 280 g`: the preview shows "or 437 g", not a name starting with "or".
- **R5.2 Your units.** Type `1 tablete de fermento` in a Portuguese recipe: it's flagged as a new unit. Save, start another recipe and type `2 tabletes de fermento`: no flag.
- **R5.3 Scale while cooking.** In cook mode, tap ×2, or type how many it makes: every amount and Makes change, the ticks stay, and Done brings back ×1.
- **R5.4 Recipes as Markdown.** At the end of a recipe, Save as Markdown; on Keep a copy, Export all as Markdown. Paste a section of the file back into the editor and it reads the same.
- **W1.8 The website catches up with R5 (D20).** Your measures is Here on the timeline and Smart paste is Next. Capture shows the new ways to write equivalents and how a unit becomes yours. Cook gains scaling while Yours to keep gains Markdown. A new question covers printing or sending a recipe. Open http://localhost:5173/about/ with `npm run dev`.
- **W1.9 Timers move to Later (D25).** In cook mode, steps have no timer buttons and Done never mentions timers. On the website, Cook no longer lists timers, the tablet's cook mode shows none, and the timeline has four Later cards: Timers, Apps in the stores, Your cloud and More languages. Open http://localhost:5173/about/ with `npm run dev`.
