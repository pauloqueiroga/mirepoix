# Mirepoix Kanban-in-a-file

Update this file with Wish List items, To-Do items and In Progress items. Done items disappear from here (check history if you need that).

Commit changes to this file together with the changes being implemented.

Items have IDs (e.g. `R1.5`) so that commits, tests and decisions can refer to them. `Dn` points to an entry in [DECISIONS.md](DECISIONS.md). An item is done only when its behavior is covered by tests (see README › Working agreements).

## Wish List

### Planned releases, in order

(nothing planned right now)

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

**R4 · Smart paste (D26).** On `feature/smartpaste`, waiting for review. Version 0.7.0.

- **R4.1 Whole-recipe paste.** In the editor, open Paste a recipe and paste a whole recipe from a site, with its headings in English or Portuguese (Ingredients/Ingredientes, Preparation/Method/Modo de preparo, Variations/Variações, Notes/Notas/Dicas). Add to the recipe: the title, Makes and every section land in their boxes, ready to check and save.
- **R4.2 Steps and stray ingredients.** Paste a few ingredient lines and then the steps, with no headings: the ingredients go to Ingredients and the steps to Preparation, split on numbers ("1.", "Step 1") and paragraphs.
- **R4.3 Paste into an existing recipe.** Edit a recipe, choose Notes (or any section) under Paste a recipe, paste and add: the text is added at the end of that section, and the rest of the recipe stays as it was.
- **W1.9 The website catches up with R4 (D20).** Smart paste is Here on the timeline, with nothing Next, and Capture says a whole recipe pastes in one go, with a point of its own. Beside the editor reading the ingredients, a second phone shows a whole recipe pasted in one box, in each language and theme. Open http://localhost:5173/about/ with `npm run dev`.