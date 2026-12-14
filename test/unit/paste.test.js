import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { readDraft } from '../../app/domain/draft.js';
import { recipeMarkdown } from '../../app/domain/markdown.js';
import { addPaste, readPaste } from '../../app/domain/paste.js';
import { newRecipe } from '../../app/domain/recipe.js';
import { fileWords } from '../../app/ui/i18n.js';

/** @typedef {import('../../app/domain/paste.js').Pasted} Pasted */
/** @typedef {Required<import('../../app/domain/draft.js').Draft>} Draft */
/** @typedef {import('../../app/domain/recipe.js').Recipe} Recipe */
/** @typedef {'en' | 'pt'} Lang */

const NOTHING = { title: '', source: '', yield: '', tags: '', ingredients: '', preparation: '', variations: '', notes: '' };
const FIELDS = /** @type {Record<string, keyof Pasted>} */ ({ title: 'title', source: 'source', makes: 'yield', tags: 'tags' });

/** @param {Lang} lang @returns {Draft} */
const empty = (lang) => ({ title: '', lang, source: '', yield: '', tags: '', ingredients: '', preparation: '', variations: '', notes: '' });

/** Reads test/fixtures/paste/*.txt: a paste, then where its parts go. */
async function fixtures() {
  const folder = new URL('../fixtures/paste/', import.meta.url);
  const names = (await readdir(folder)).filter((name) => name.endsWith('.txt')).sort();
  return Promise.all(names.map(async (name) => {
    const text = await readFile(new URL(name, folder), 'utf8');
    const [paste = '', expected = ''] = text.split(/^===== goes to =====$/mu);
    assert.ok(expected, `${name} needs a "===== goes to =====" line`);
    /** @type {Pasted} */
    const goes = { ...NOTHING };
    /** @type {keyof Pasted | null} */
    let box = null;
    for (const line of expected.trim().split('\n')) {
      const header = /^\[(ingredients|preparation|variations|notes)\]$/u.exec(line);
      const field = /^(title|source|makes|tags): (.+)$/u.exec(line);
      if (header) box = /** @type {keyof Pasted} */ (header[1]);
      else if (field && !box) goes[FIELDS[String(field[1])] ?? 'title'] = String(field[2]);
      else if (box) goes[box] = goes[box] ? `${goes[box]}\n${line}` : line;
      else assert.fail(`${name}: "${line}" is neither a field nor under a [box]`);
    }
    return { name, lang: /** @type {Lang} */ (name.startsWith('pt-') ? 'pt' : 'en'), paste, goes };
  }));
}

test('ingredient lines come without their bullets and checkboxes, and bold group headings are groups', () => {
  assert.equal(readPaste('Ingredients\n▢ 1 cup flour\n- 2 eggs\n• salt to taste', { lang: 'en' }).ingredients, '1 cup flour\n2 eggs\nsalt to taste');
  assert.equal(readPaste('Ingredients\n**For the sauce:**\n1 cup cream\n__For the top__:\n1 tbsp sugar', { lang: 'en' }).ingredients, 'For the sauce:\n1 cup cream\nFor the top:\n1 tbsp sugar');
});

test('"to taste." with a full stop is still an ingredient, and doesn\'t end the list', () => {
  assert.deepEqual(readPaste('Ingredients\n2 cups flour\nSalt and pepper, to taste.\n1 cup milk\nMix it all together.', { lang: 'en' }), {
    ...NOTHING,
    ingredients: '2 cups flour\nSalt and pepper, to taste.\n1 cup milk',
    preparation: 'Mix it all together.',
  });
});

test('pasted recipes go to the right boxes (fixtures)', async () => {
  const cases = await fixtures();
  assert.ok(cases.length >= 6);
  for (const { name, lang, paste, goes } of cases) {
    assert.deepEqual(readPaste(paste, { lang }), goes, name);
  }
});

test('sections are found by their headings, in either language, however they are written', () => {
  const read = (/** @type {string} */ heading) => readPaste(`${heading}\nFerva o leite.`, { lang: 'pt' });
  for (const heading of ['Preparation', 'Method:', '## Directions', 'INSTRUCTIONS', '**Steps**', 'Modo de preparo', 'MODO DE FAZER:', 'Preparo', 'Preparação', '### Modo de Preparo']) {
    assert.equal(read(heading).preparation, 'Ferva o leite.', heading);
  }
  for (const heading of ['Variations', 'Variation:', 'Variações', 'VARIAÇÃO']) {
    assert.equal(read(heading).variations, 'Ferva o leite.', heading);
  }
  for (const heading of ['Notes', 'Note:', 'Tips', 'Cook’s notes', "Cook's notes", 'Notas', 'Dicas', 'Observações', 'Obs:', 'Notas de cozinha']) {
    assert.equal(read(heading).notes, 'Ferva o leite.', heading);
  }
  for (const heading of ['Ingredients', 'Ingredientes:', 'INGREDIENTES', 'Ingredients (serves 4)', 'Ingredients for 4 people']) {
    assert.equal(readPaste(`${heading}\n2 eggs`, { lang: 'en' }).ingredients, '2 eggs', heading);
  }
});

test('Mirepoix finds every section of its own Markdown, in both languages', () => {
  for (const lang of /** @type {const} */ (['en', 'pt'])) {
    const words = fileWords(lang);
    const pasted = readPaste([`## ${words.ingredients}`, '2 eggs', `## ${words.preparation}`, '1. Mix.', `## ${words.variations}`, '- Rye.', `## ${words.notes}`, 'Keeps.', `## ${words.cooksNotes}`, '- Oct 1: Good.'].join('\n'), { lang });
    assert.deepEqual(
      [pasted.ingredients, pasted.preparation, pasted.variations, pasted.notes],
      ['2 eggs', 'Mix.', 'Rye.', 'Keeps.\n\nOct 1: Good.'],
      lang,
    );
  }
});

test('a heading can say what its part is for, which becomes the group', () => {
  const pasted = readPaste('Ingredients for the sauce\n1 cup cream\nMethod for the sauce:\nSimmer.', { lang: 'en' });
  assert.equal(pasted.ingredients, 'Sauce:\n1 cup cream');
  assert.equal(pasted.preparation, 'Sauce:\n\nSimmer.');
  assert.equal(readPaste('INGREDIENTES DO RECHEIO\n2 ovos', { lang: 'pt' }).ingredients, 'Recheio:\n2 ovos', 'in capitals');
});

test('lines that only look like headings stay where they are', () => {
  const pasted = readPaste('Preparation: 15 minutes\nNotes are kept for later.\nMethod for making the best bread at home\n2 eggs', { lang: 'en' });
  assert.deepEqual(pasted.notes, 'Preparation: 15 minutes\n\nNotes are kept for later.\n\nMethod for making the best bread at home');
  assert.equal(pasted.ingredients, '2 eggs');
});

test('a note right after its heading is one note, and what follows goes on where it was', () => {
  const pasted = readPaste('Preparation\n1. Mix.\nTip: use cold butter.\n2. Bake.\n3. Cool.', { lang: 'en' });
  assert.equal(pasted.preparation, 'Mix.\n\nBake.\n\nCool.');
  assert.equal(pasted.notes, 'use cold butter.');
});

test('the title is a short first line set apart from the rest, or a Markdown title', () => {
  assert.equal(readPaste('Pão de queijo\n\n500 g de polvilho', { lang: 'pt' }).title, 'Pão de queijo');
  assert.equal(readPaste('Pão de queijo\nIngredientes\n500 g de polvilho', { lang: 'pt' }).title, 'Pão de queijo');
  assert.equal(readPaste('Pão de queijo\n500 g de polvilho', { lang: 'pt' }).title, 'Pão de queijo', 'an ingredient right under it');
  assert.equal(readPaste('# Brown butter cookies\n2 eggs', { lang: 'en' }).title, 'Brown butter cookies');
  assert.equal(readPaste('**Brown butter cookies**\n\n2 eggs', { lang: 'en' }).title, 'Brown butter cookies');
  assert.deepEqual(readPaste('# Ingredients\n2 eggs\n# Method\nMix.', { lang: 'en' }), { ...NOTHING, ingredients: '2 eggs', preparation: 'Mix.' }, 'a Markdown section heading');

  assert.equal(readPaste('Pão de queijo', { lang: 'pt' }).title, '', 'a line on its own is just a line');
  assert.equal(readPaste('2 eggs\n\n1 cup sugar', { lang: 'en' }).title, '', 'an ingredient');
  assert.equal(readPaste('Mix it all.\n\nBake.', { lang: 'en' }).title, '', 'a sentence');
  assert.equal(readPaste('Mix it all\nBake it', { lang: 'en' }).title, '', 'not set apart');
  assert.equal(readPaste('1. Mix it all\n\n2. Bake', { lang: 'en' }).title, '', 'a numbered step');
});

test('source, Makes and tags are read before the first heading', () => {
  /** @param {string} line */
  const read = (line) => {
    const { source, yield: makes, tags } = readPaste(`Title\n${line}\nIngredients\n2 eggs`, { lang: 'en' });
    return { source, makes, tags };
  };
  assert.deepEqual(read('Makes 24 cookies'), { source: '', makes: '24 cookies', tags: '' });
  assert.deepEqual(read('Yield: about 2 loaves'), { source: '', makes: 'about 2 loaves', tags: '' });
  assert.deepEqual(read('Serves 4'), { source: '', makes: '4', tags: '' });
  assert.deepEqual(read('Serves 4-6 people'), { source: '', makes: '4-6 people', tags: '' });
  assert.deepEqual(read('Servings: 4'), { source: '', makes: '4 servings', tags: '' });
  assert.deepEqual(read('Porções: 6'), { source: '', makes: '6 porções', tags: '' });
  assert.deepEqual(read('Rende 30 unidades'), { source: '', makes: '30 unidades', tags: '' });
  assert.deepEqual(read('Source: The Flour Diaries, p. 88'), { source: 'The Flour Diaries, p. 88', makes: '', tags: '' });
  assert.deepEqual(read('Adaptado de Dona Benta'), { source: 'Dona Benta', makes: '', tags: '' });
  assert.deepEqual(read('The Flour Diaries · Makes 24 cookies'), { source: 'The Flour Diaries', makes: '24 cookies', tags: '' });
  assert.deepEqual(read('Etiquetas: pão, lanche'), { source: '', makes: '', tags: 'pão, lanche' });

  assert.equal(readPaste('Title\nMakes a great gift.\nIngredients\n2 eggs', { lang: 'en' }).yield, '', 'no amount');
  assert.equal(readPaste('Title\nServe with rice\nIngredients\n2 eggs', { lang: 'en' }).yield, '', 'no amount');
  assert.equal(readPaste('Ingredients\n2 eggs\nPreparation\nServes 4', { lang: 'en' }).preparation, 'Serves 4', 'only before the first heading');
});

test('with no headings, the ingredients come first and the steps after (R4.2)', () => {
  assert.deepEqual(readPaste('2 cups flour\n1 tsp salt\nSalt\nMix everything in a bowl.\nBake 20 minutes.', { lang: 'en' }), {
    ...NOTHING,
    ingredients: '2 cups flour\n1 tsp salt\nSalt',
    preparation: 'Mix everything in a bowl.\n\nBake 20 minutes.',
  });
  assert.deepEqual(readPaste('Ferva o leite.\nEscalde o polvilho.', { lang: 'pt' }), { ...NOTHING, preparation: 'Ferva o leite.\n\nEscalde o polvilho.' }, 'only steps');
  assert.deepEqual(readPaste('500 g de polvilho\n3 ovos', { lang: 'pt' }), { ...NOTHING, ingredients: '500 g de polvilho\n3 ovos' }, 'only ingredients');
  assert.equal(readPaste('2 eggs\n1 cup sugar\n\nSalt\n\nMix.', { lang: 'en' }).ingredients, '2 eggs\n1 cup sugar', 'a line set apart, with no amount, is not');
});

test('steps split on numbers, "Step 1" lines and paragraphs, wraps and all', () => {
  assert.equal(readPaste('Method\n1. Preheat the oven\nto 180 °C.\n2) Mix.', { lang: 'en' }).preparation, 'Preheat the oven to 180 °C.\n\nMix.');
  assert.equal(readPaste('Modo de preparo\nPasso 1\nFerva o leite.\n\nPasso 2\nEscalde o polvilho.', { lang: 'pt' }).preparation, 'Ferva o leite.\n\nEscalde o polvilho.');
  assert.equal(readPaste('Method\nBrown the butter until it\nsmells nutty.\n\nBeat in the sugar.', { lang: 'en' }).preparation, 'Brown the butter until it smells nutty.\n\nBeat in the sugar.');
  assert.equal(readPaste('2 eggs\nStep 1: Beat the eggs.\nStep 2: Fry them.', { lang: 'en' }).preparation, 'Beat the eggs.\n\nFry them.');
});

test('into a section: all of it goes there, its headings dropped (R4.3)', () => {
  const text = 'Notes\nKeeps a week.\n\nFreezes well.';
  assert.deepEqual(readPaste(text, { lang: 'en', into: 'notes' }), { ...NOTHING, notes: 'Keeps a week.\n\nFreezes well.' });
  assert.deepEqual(readPaste(text, { lang: 'en', into: 'variations' }), { ...NOTHING, variations: 'Keeps a week.\n\nFreezes well.' });
  assert.deepEqual(readPaste('Pão de queijo\n\n500 g de polvilho', { lang: 'pt', into: 'ingredients' }), { ...NOTHING, ingredients: 'Pão de queijo\n500 g de polvilho' }, 'no title taken');
  assert.deepEqual(readPaste('Ingredientes da massa\n500 g de polvilho', { lang: 'pt', into: 'ingredients' }), { ...NOTHING, ingredients: 'Massa:\n500 g de polvilho' });
  assert.deepEqual(readPaste('2 eggs\nBeat them.', { lang: 'en', into: 'preparation' }), { ...NOTHING, preparation: '2 eggs\nBeat them.'.replace('\n', '\n\n') });
  assert.deepEqual(readPaste('Mix.\nTip: use cold butter.', { lang: 'en', into: 'preparation' }), { ...NOTHING, preparation: 'Mix.\n\nTip: use cold butter.' });
  assert.deepEqual(readPaste('  \n', { lang: 'en', into: 'notes' }), NOTHING);
  assert.deepEqual(readPaste('', { lang: 'en' }), NOTHING);
});

test('adding a paste fills title, source and Makes only when empty, keeps the rest as text, and adds to the end of every box', () => {
  /** @type {Draft} */
  const draft = {
    ...empty('pt'),
    title: 'Pão de queijo',
    tags: 'lanche',
    ingredients: 'Massa:\n500 g de polvilho azedo',
    preparation: '1. Ferva o leite.\n2. Escalde o polvilho.',
    notes: 'Congela bem.',
  };
  const { draft: next, added } = addPaste(draft, [
    'Pão de queijo da vó',
    'Rende 30 unidades',
    'Etiquetas: Lanche, mineiro',
    '',
    'Ingredientes',
    '3 ovos',
    'queijo a gosto',
    'Modo de preparo',
    'Junte os ovos.',
    '',
    'Asse.',
    'Dicas',
    'Use queijo curado.',
  ].join('\n'));
  assert.deepEqual(next, {
    ...draft,
    yield: '30 unidades',
    tags: 'lanche, mineiro',
    ingredients: 'Massa:\n500 g de polvilho azedo\n3 ovos\nqueijo a gosto',
    preparation: 'Ferva o leite.\n\nEscalde o polvilho.\n\nJunte os ovos.\n\nAsse.',
    notes: 'Congela bem.\n\nPão de queijo da vó\n\nUse queijo curado.',
  });
  assert.deepEqual(added, { title: false, source: false, yield: true, tags: 1, ingredients: 2, steps: 2, variations: 0, notes: 2 }, 'the title there already, the pasted one is a note');

  const { recipe } = readDraft(next, { id: 'r1' });
  assert.deepEqual(recipe?.ingredients.map((group) => [group.heading, group.items.length]), [['Massa', 3]], 'added to the last group');
  assert.equal(recipe?.preparation[0]?.steps.length, 4, 'the steps already there read the same');
});

test('a source or Makes line that has nowhere to go stays as text, and so does a second one', () => {
  const draft = { ...empty('en'), title: 'Cake', source: 'Book' };
  const { draft: next } = addPaste(draft, 'Source: Aunt Lia\nServes 4\nMakes 2 loaves\nThe Flour Diaries · Makes 12\n\nIngredients\n2 eggs');
  assert.equal(next.source, 'Book');
  assert.equal(next.yield, '4');
  assert.equal(next.notes, 'Source: Aunt Lia\n\nMakes 2 loaves\n\nThe Flour Diaries · Makes 12');
  assert.equal(readPaste('Tags: bread\nEtiquetas: lanche\nIngredients\n2 eggs', { lang: 'en' }).tags, 'bread, lanche', 'tags add up');
});

test('adding into a section, or adding nothing', () => {
  const draft = { ...empty('en'), preparation: 'Mix.\nBake.' };
  const { draft: next, added } = addPaste(draft, 'Cool on a rack.', { into: 'preparation' });
  assert.equal(next.preparation, 'Mix.\n\nBake.\n\nCool on a rack.');
  assert.equal(added.steps, 1);
  assert.deepEqual(addPaste(draft, '\n \n'), {
    draft,
    added: { title: false, source: false, yield: false, tags: 0, ingredients: 0, steps: 0, variations: 0, notes: 0 },
  });
});

test('a recipe saved as Markdown, pasted into an empty recipe, reads back the same (D23)', () => {
  for (const lang of /** @type {const} */ (['en', 'pt'])) {
    /** @type {Recipe} */
    const recipe = {
      ...newRecipe({ title: lang === 'pt' ? 'Pão de queijo' : 'Brown butter cookies', lang, id: 'r1', now: new Date('2026-10-01T10:00:00Z') }),
      source: 'The Flour Diaries, p. 88',
      yield: '24 cookies',
      tags: ['dessert', 'weeknight'],
      ingredients: [
        { heading: '', items: [
          { quantity: '1 1/2', unit: 'cup', name: 'light brown sugar', note: 'packed', alternatives: [{ quantity: '300', unit: 'g' }] },
          { quantity: '2', unit: 'count', name: 'large eggs', note: '', alternatives: [] },
          { quantity: '', unit: '', name: 'flaky salt', note: lang === 'pt' ? 'a gosto' : 'to taste', alternatives: [] },
        ] },
        { heading: 'For the glaze', items: [{ quantity: '1', unit: 'knob', name: 'butter', note: '', alternatives: [] }] },
      ],
      preparation: [
        { heading: '', steps: ['Brown the butter until it smells nutty.', 'Beat in the sugar.'] },
        { heading: 'Glaze', steps: ['Whisk it all.'] },
      ],
      variations: ['Swap 1/2 cup of the flour for rye.'],
      notes: ['Dough keeps 3 days in the fridge.', 'Freezes well.'],
      cooksNotes: [{ id: 'n1', at: '2026-10-12T19:40:00Z', text: 'Rested the dough overnight.' }],
    };
    const words = { ...fileWords(lang), day: (/** @type {string} */ at) => at.slice(0, 10) };
    const { draft } = addPaste(empty(lang), recipeMarkdown(recipe, words));
    const { recipe: back } = readDraft(draft, { id: 'r1', now: new Date('2026-10-01T10:00:00Z') });
    assert.deepEqual(back, {
      ...recipe,
      notes: [...recipe.notes, '2026-10-12: Rested the dough overnight.'],
      cooksNotes: [],
      createdAt: back?.createdAt,
      updatedAt: back?.updatedAt,
    }, lang);
  }
});
