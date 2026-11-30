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

### Later

- **Timers from steps.** "Bake 10-12 minutes" comes with a timer that keeps time and rings even with the screen asleep.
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

(nothing right now)