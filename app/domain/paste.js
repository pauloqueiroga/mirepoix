// Smart paste (R4, D26): a whole recipe, or any chunk of one, pasted into one
// box and added to the editor's boxes. Sections are found by their headings,
// in English or Portuguese (R4.1). Text under no heading is sorted by how its
// lines read: ingredients, then steps (R4.2). Or it all goes to the section
// the cook picks (R4.3). This only decides which box each piece goes to; the
// boxes' own readers read it, so pasted lines are shown and flagged like typed ones.
import { parseIngredientList, readsAsIngredient, unbulleted } from './ingredients.js';
import { fold } from './search.js';
import { isNumbered, parseItems, parseSteps, renderItems, renderSteps } from './sections.js';
import { parseTags, renderTags, sameTag } from './tags.js';

/** @typedef {import('./recipe.js').Lang} Lang */
/** @typedef {import('./recipe.js').StepGroup} StepGroup */
/** @typedef {Required<import('./draft.js').Draft>} Draft */
/** @typedef {'ingredients' | 'preparation' | 'variations' | 'notes'} Section */
/** @typedef {'find' | Section} Into  find: by headings and by how lines read; a section: all of it there */
/**
 * A paste sorted into the editor's boxes, as text each box reads.
 * @typedef {{ title: string, source: string, yield: string, tags: string,
 *   ingredients: string, preparation: string, variations: string, notes: string }} Pasted
 */
/**
 * What adding a paste puts in a draft, for the screens to put into words.
 * @typedef {{ title: boolean, source: boolean, yield: boolean, tags: number,
 *   ingredients: number, steps: number, variations: number, notes: number }} Added
 */
/** @typedef {{ section: Section | null, group: string, lines: string[] }} Part  null: before any heading */
/** @typedef {{ title: boolean, source: boolean, yield: boolean }} Fills */

/**
 * Section headings in either language, compared the way search compares
 * words. Longer ones first, so "Notas de cozinha" isn't taken for "Notas".
 * @type {[Section, string][]}
 */
const HEADING_WORDS = [
  ['ingredients', 'ingredients'], ['ingredients', 'ingredientes'],
  ['preparation', 'preparation'], ['preparation', 'method'], ['preparation', 'directions'],
  ['preparation', 'instructions'], ['preparation', 'steps'],
  ['preparation', 'modo de preparo'], ['preparation', 'modo de fazer'], ['preparation', 'preparo'], ['preparation', 'preparacao'],
  ['variations', 'variations'], ['variations', 'variation'], ['variations', 'variacoes'], ['variations', 'variacao'],
  ['notes', 'notes'], ['notes', 'note'], ['notes', 'tips'], ['notes', 'tip'], ['notes', "cook's notes"],
  ['notes', 'notas'], ['notes', 'nota'], ['notes', 'dicas'], ['notes', 'dica'], ['notes', 'notas de cozinha'],
  ['notes', 'observacoes'], ['notes', 'observacao'], ['notes', 'obs'],
];
/** @type {[Section, string[]][]} */
const HEADINGS = HEADING_WORDS
  .map(([section, words]) => /** @type {[Section, string[]]} */ ([section, words.split(' ')]))
  .sort((a, b) => b[1].length - a[1].length);
// What a heading can say it's for: "Ingredientes da massa", "Method for the sauce".
const FOR = ['for the', 'for', 'para o', 'para a', 'para os', 'para as', 'para', 'da', 'do', 'das', 'dos', 'de']
  .map((words) => words.split(' '))
  .sort((a, b) => b.length - a.length);
const FOR_MAX_WORDS = 4;

const MAKES = /^(?:makes|yields?|rende|rendimento)\s*:?\s+(.+)$/iu;
const SERVES = /^(?:serves|serve)\s*:?\s+(.+)$/iu;
const SERVINGS = /^(servings|porções|porcoes|porção|porcao)\s*:?\s+(.+)$/iu;
const SOURCE = /^(?:(?:source|fonte|from|via)\s*:|(?:adapted from|adaptad[oa] de)\s*:?)\s*(.+)$/iu;
const TAGS = /^(?:tags|etiquetas)\s*:\s*(.+)$/iu;
const AN_AMOUNT = /^(?:about|around|approx\.?|approximately|cerca de|aprox\.?|aproximadamente)?\s*\d/iu;
const JUST_A_NUMBER = /^\d+(?:\s*(?:-|–|to|a)\s*\d+)?$/iu;
const META = ' · ';

const TITLE_MAX_WORDS = 10;
// Ingredient lines are short; steps are sentences.
const INGREDIENT_MAX_WORDS = 14;
const MAYBE_MAX_WORDS = 6;
const SENTENCE_MIN_WORDS = 4;
const WORDY_SENTENCE = 6;

/**
 * Sorts a paste into the editor's boxes.
 * @param {string} text
 * @param {{ lang: Lang, units?: readonly string[], into?: Into, fills?: Fills }} options
 *   lang: the recipe's, for reading ingredients; units: the cook's own (R5.2);
 *   into: a section to put it all in (R4.3), or 'find' to find the sections (R4.1);
 *   fills: which of title, source and Makes it may fill; a line for one it
 *   may not stays text, so nothing pasted is lost
 * @returns {Pasted}
 */
export function readPaste(text, { lang, units = [], into = 'find', fills = { title: true, source: true, yield: true } }) {
  /** @type {Pasted} */
  const pasted = { title: '', source: '', yield: '', tags: '', ingredients: '', preparation: '', variations: '', notes: '' };
  // Spaces squashed, and a line in bold ("**For the sauce:**") read as plain.
  const lines = text.split(/\r?\n/u).map((line) => line.replace(/\s+/gu, ' ').trim().replace(/^(\*\*|__)(.+)\1(:?)$/u, '$2$3'));
  if (into === 'find' && fills.title) takeTitle(lines, pasted, lang, units);

  /** @type {Part} */
  let part = { section: null, group: '', lines: [] };
  const parts = [part];
  for (const line of lines) {
    const heading = headingOf(line);
    // Put in a section of the cook's choosing, "Tip: …" stays as written.
    if (!heading || (heading.rest && into !== 'find')) {
      part.lines.push(line);
      continue;
    }
    // "Note: keeps a week" is one note; the lines after it go on where they were.
    if (heading.rest) parts.push({ section: heading.section, group: '', lines: [heading.rest] });
    part = heading.rest ? { section: part.section, group: '', lines: [] } : { section: heading.section, group: heading.group, lines: [] };
    parts.push(part);
  }
  const headed = new Set(parts.map((one) => one.section));

  /** @type {Record<Section, Part[]>} */
  const boxes = { ingredients: [], preparation: [], variations: [], notes: [] };
  /** @param {Section} section @param {string[]} chunk */
  const put = (section, chunk, group = '') => {
    if (chunk.some(Boolean)) boxes[section].push({ section, group, lines: chunk });
  };
  if (into !== 'find') {
    for (const one of parts) put(into, one.lines, one.group);
  } else {
    // Before any heading: what the recipe is, then text sorted by how it reads.
    const loose = parts.flatMap((one) => (one.section ? [] : one.lines)).filter((line) => !takeMeta(line, pasted, fills));
    const { before, run, after } = sortLoose(loose, lang, units);
    const body = headed.has('ingredients') || headed.has('preparation');
    put(run.length > 0 || body ? 'notes' : 'preparation', before);
    put('ingredients', run);
    put(headed.has('preparation') ? 'notes' : 'preparation', after);
    for (const { section, group, lines: chunk } of parts) {
      if (!section) continue;
      if (section === 'ingredients' && !headed.has('preparation')) {
        // Ingredients, then the steps with no heading of their own.
        const steps = chunk.findIndex((line, i) => i > 0 && looksLikeStep(line, lang, units));
        put('ingredients', steps < 0 ? chunk : chunk.slice(0, steps), group);
        if (steps >= 0) put('preparation', chunk.slice(steps));
      } else {
        put(section, chunk, group);
      }
    }
  }

  pasted.ingredients = boxes.ingredients
    .flatMap((one) => [one.group && `${one.group}:`, ...one.lines.map(unbulleted)])
    .filter(Boolean)
    .join('\n');
  // Each part is read on its own: numbered steps in one and paragraphs in another both read right.
  pasted.preparation = renderSteps(boxes.preparation.flatMap((one) => withGroup(parseSteps(one.lines.join('\n')), one.group)));
  pasted.variations = renderItems(boxes.variations.flatMap((one) => parseItems(one.lines.join('\n'))));
  pasted.notes = renderItems(boxes.notes.flatMap((one) => parseItems(one.lines.join('\n'))));
  return pasted;
}

/**
 * Adds a paste to the editor's boxes: text goes at the end of each box, and
 * title, source and Makes are filled only when they're empty.
 * @param {Draft} draft
 * @param {string} text
 * @param {{ units?: readonly string[], into?: Into }} [options]
 * @returns {{ draft: Draft, added: Added }}
 */
export function addPaste(draft, text, { units = [], into = 'find' } = {}) {
  const { lang } = draft;
  const fills = { title: !draft.title.trim(), source: !draft.source.trim(), yield: !draft.yield.trim() };
  const pasted = readPaste(text, { lang, units, into, fills });
  const next = { ...draft };
  /** @type {Added} */
  const added = { title: false, source: false, yield: false, tags: 0, ingredients: 0, steps: 0, variations: 0, notes: 0 };

  for (const field of /** @type {const} */ (['title', 'source', 'yield'])) {
    if (pasted[field]) {
      next[field] = pasted[field];
      added[field] = true;
    }
  }
  const tags = parseTags(draft.tags);
  const newTags = parseTags(pasted.tags).filter((tag) => !tags.some((other) => sameTag(other, tag)));
  if (newTags.length > 0) next.tags = renderTags([...tags, ...newTags]);
  added.tags = newTags.length;

  added.ingredients = parseIngredientList(pasted.ingredients, lang, units).lines.filter((line) => line.kind === 'ingredient').length;
  if (pasted.ingredients) next.ingredients = [draft.ingredients.trimEnd(), pasted.ingredients].filter(Boolean).join('\n');
  // Steps and items are written out again, so the box reads the same whichever way it was written.
  const steps = parseSteps(pasted.preparation);
  added.steps = steps.reduce((count, group) => count + group.steps.length, 0);
  if (steps.length > 0) next.preparation = renderSteps([...parseSteps(draft.preparation), ...steps]);
  for (const field of /** @type {const} */ (['variations', 'notes'])) {
    const items = parseItems(pasted[field]);
    added[field] = items.length;
    if (items.length > 0) next[field] = renderItems([...parseItems(draft[field]), ...items]);
  }
  return { draft: next, added };
}

/**
 * The section a line heads, if it's a heading: "Ingredients", "## Modo de
 * preparo", "INGREDIENTES:", "**Notes**", "Ingredientes da massa" (the group
 * "Massa", for ingredients and steps), or "Note: keeps a week" (a note
 * written right after its heading, for variations and notes).
 * @param {string} line
 * @returns {{ section: Section, group: string, rest: string } | null}
 */
function headingOf(line) {
  const text = line.replace(/^#{1,6}\s+/u, '').replace(/\*\*|__/gu, '').trim();
  const colon = text.indexOf(':');
  const rest = colon < 0 ? '' : text.slice(colon + 1).trim();
  const name = (colon < 0 ? text : text.slice(0, colon)).replace(/\s*\([^()]*\)$/u, '').trim();
  if (!name || /[.!?]$/u.test(name)) return null;
  const words = name.split(' ');
  const folded = words.map((word) => fold(word).replace(/[’`]/gu, "'"));
  for (const [section, phrase] of HEADINGS) {
    if (!startsWith(folded, phrase)) continue;
    const tail = words.slice(phrase.length);
    if (rest) return tail.length === 0 && (section === 'variations' || section === 'notes') ? { section, group: '', rest } : null;
    if (tail.length === 0) return { section, group: '', rest: '' };
    const connector = FOR.find((words) => startsWith(folded.slice(phrase.length), words));
    const what = connector ? tail.slice(connector.length) : [];
    if (what.length === 0 || what.length > FOR_MAX_WORDS) return null;
    // "Ingredients for 4 people" says how many, not which part.
    const group = /^\d/u.test(what[0] ?? '') || section === 'variations' || section === 'notes' ? '' : capitalize(what.join(' '));
    return { section, group, rest: '' };
  }
  return null;
}

/**
 * The title: a first line in Markdown ("# Pão de queijo"), or a short first
 * line set apart from what follows: by a blank line, a heading, the source,
 * Makes or tags, or an ingredient. Taken out of the lines.
 * @param {string[]} lines
 * @param {Pasted} pasted
 * @param {Lang} lang
 * @param {readonly string[]} units
 */
function takeTitle(lines, pasted, lang, units) {
  const first = lines.findIndex(Boolean);
  if (first < 0) return;
  const line = lines[first] ?? '';
  const markdown = /^#\s+(.+)$/u.exec(line);
  const next = lines.findIndex((other, i) => i > first && Boolean(other));
  const nextLine = lines[next] ?? '';
  const apart = next > first + 1 || Boolean(headingOf(nextLine)) || isMeta(nextLine) || readsAsIngredient(nextLine, lang, units);
  const title = markdown && !headingOf(line)
    ? String(markdown[1])
    : next > 0 && apart && line.split(' ').length <= TITLE_MAX_WORDS && !/[.,;:!?]$/u.test(line) &&
      !headingOf(line) && !isMeta(line) && !isNumbered(line) && !readsAsIngredient(line, lang, units) && line;
  if (!title) return;
  pasted.title = title.trim();
  lines[first] = '';
}

/**
 * Reads the source, Makes or tags off a line before any heading, the way
 * recipes write them: "Serves 4", "Rende 30 unidades", "Fonte: Dona Benta",
 * "Tags: bread", and Mirepoix's own "The Flour Diaries · Makes 24 cookies".
 * @param {string} line
 * @param {Pasted} pasted
 * @param {Fills} fills
 * @returns {boolean} whether the line was taken: only when all it says can
 *   go in empty fields (tags always can), or it stays text
 */
function takeMeta(line, pasted, fills) {
  const meta = readMeta(line);
  if (!meta) return false;
  const fields = /** @type {const} */ (['source', 'yield']).filter((field) => meta[field]);
  if (fields.some((field) => !fills[field] || pasted[field])) return false;
  for (const field of fields) pasted[field] = meta[field] ?? '';
  if (meta.tags) pasted.tags = [pasted.tags, meta.tags].filter(Boolean).join(', ');
  return true;
}

/** @param {string} line */
function isMeta(line) {
  return Boolean(readMeta(line));
}

/**
 * @param {string} line
 * @returns {Partial<Pick<Pasted, 'source' | 'yield' | 'tags'>> | null}
 */
function readMeta(line) {
  const tags = TAGS.exec(line);
  if (tags) return { tags: String(tags[1]) };
  const makes = makesOf(line);
  if (makes) return { yield: makes };
  const pieces = line.split(META);
  const makesPiece = pieces.length > 1 ? pieces.findIndex((piece) => makesOf(piece)) : -1;
  if (makesPiece >= 0) {
    return { yield: makesOf(pieces[makesPiece] ?? ''), source: pieces.filter((_, i) => i !== makesPiece).join(META) };
  }
  const source = SOURCE.exec(line);
  return source ? { source: String(source[1]) } : null;
}

/**
 * What a recipe makes, from "Makes 24", "Yield: 2 loaves", "Serves 4",
 * "Servings: 4" or "Porções: 6", in the words of the line.
 * @param {string} line
 */
function makesOf(line) {
  if (/[.!?]$/u.test(line)) return '';
  const makes = MAKES.exec(line) ?? SERVES.exec(line);
  if (makes) return AN_AMOUNT.test(String(makes[1])) ? String(makes[1]) : '';
  const servings = SERVINGS.exec(line);
  if (!servings || !AN_AMOUNT.test(String(servings[2]))) return '';
  const amount = String(servings[2]);
  return JUST_A_NUMBER.test(amount) ? `${amount} ${String(servings[1]).toLowerCase()}` : amount;
}

/**
 * Text under no heading (R4.2): the first run of ingredient-looking lines,
 * with what comes before and after it. Short lines with no amount ("Salt")
 * count when they're among ingredients or right under them.
 * @param {string[]} lines
 * @param {Lang} lang
 * @param {readonly string[]} units
 */
function sortLoose(lines, lang, units) {
  const kinds = lines.map((line) => kindOf(line, lang, units));
  let start = kinds.indexOf('ingredient');
  if (start < 0) return { before: lines, run: [], after: [] };
  // "For the dough:" just above
  while (start > 0 && (kinds[start - 1] === 'group' || kinds[start - 1] === 'blank')) start -= 1;
  let end = start;
  while (end < lines.length && kinds[end] !== 'other') end += 1;
  // up to the last line that surely is one, and the short lines right under it ("Salt and pepper")
  let last = end;
  while (last > start && kinds[last - 1] !== 'ingredient') last -= 1;
  while (last < end && kinds[last] === 'maybe') last += 1;
  end = last;
  return { before: lines.slice(0, start), run: lines.slice(start, end), after: lines.slice(end) };
}

/**
 * @param {string} line
 * @param {Lang} lang
 * @param {readonly string[]} units
 * @returns {'blank' | 'ingredient' | 'group' | 'maybe' | 'other'}
 *   group: "For the dough:"; maybe: short, and could be an ingredient with no amount
 */
function kindOf(line, lang, units) {
  if (!line) return 'blank';
  if (isNumbered(line)) return 'other';
  const words = line.split(' ').length;
  if (line.endsWith(':')) return words <= MAYBE_MAX_WORDS && !/\d/u.test(line) ? 'group' : 'other';
  // "Uma receita de família, de domingo." reads as one of something, but it's a sentence.
  const sentence = /[.!?]$/u.test(line) && words >= WORDY_SENTENCE && !/^[\d½⅓⅔¼¾⅛]/u.test(line);
  if (words <= INGREDIENT_MAX_WORDS && !sentence && readsAsIngredient(line, lang, units)) return 'ingredient';
  return words <= MAYBE_MAX_WORDS && !/[.!?;]$/u.test(line) ? 'maybe' : 'other';
}

/**
 * Under an Ingredients heading, with no Preparation heading to come: where the
 * steps start. A numbered line, or a sentence that doesn't read as an ingredient.
 * @param {string} line
 * @param {Lang} lang
 * @param {readonly string[]} units
 */
function looksLikeStep(line, lang, units) {
  if (!line) return false;
  if (isNumbered(line)) return true;
  const words = line.split(' ').length;
  const sentence = words > INGREDIENT_MAX_WORDS || (words >= SENTENCE_MIN_WORDS && /[.!]$/u.test(line));
  return sentence && !readsAsIngredient(line, lang, units);
}

/**
 * Steps read from a part whose heading named what they're for ("Modo de preparo da massa").
 * @param {StepGroup[]} groups
 * @param {string} heading
 * @returns {StepGroup[]}
 */
function withGroup(groups, heading) {
  if (!heading || groups.length === 0) return groups;
  const [first, ...others] = groups;
  return first?.heading ? [{ heading, steps: [] }, ...groups] : [{ heading, steps: first?.steps ?? [] }, ...others];
}

/**
 * @param {string[]} words
 * @param {string[]} start
 */
function startsWith(words, start) {
  return start.every((word, i) => words[i] === word);
}

/** "massa" or "MASSA" → "Massa" @param {string} text */
function capitalize(text) {
  const words = text === text.toUpperCase() ? text.toLowerCase() : text;
  return words.charAt(0).toUpperCase() + words.slice(1);
}
