import { expect, test } from './fixtures.js';

// Smart paste (R4, D26): a whole recipe, or any part of it, pasted into one
// box in the editor and added to the boxes, where it can be checked before saving.

/** @type {string[]} */
let errors = [];
test.beforeEach(({ page }) => {
  errors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
});
test.afterEach(() => {
  expect(errors, 'no console errors, including CSP violations').toEqual([]);
});

const COOKIES = `Brown Butter Cookies

These are the best cookies you'll ever make.

Yield: 24 cookies

INGREDIENTS
1 cup (227 g) unsalted butter
1 1/2 cups packed light brown sugar
2 large eggs
Flaky salt, for serving

INSTRUCTIONS
Step 1
Brown the butter until it smells nutty.
Step 2
Beat in the sugar, then the eggs.
Step 3
Bake 10-12 minutes.`;

/**
 * Stores a recipe straight into the device's store and returns its id.
 * @param {import('@playwright/test').Page} page
 * @param {Record<string, unknown> & { title: string }} fields
 */
async function seed(page, fields) {
  return page.evaluate(async (recipe) => {
    const { openLocalStore } = await import('/store/local-store.js');
    const { newRecipe } = await import('/domain/recipe.js');
    const full = { ...newRecipe({ title: recipe.title, lang: recipe.lang === 'pt' ? 'pt' : 'en' }), ...recipe };
    await (await openLocalStore()).put(full);
    return full.id;
  }, fields);
}

test('a whole recipe pasted in one box lands in its boxes, ready to check and save (R4.1)', async ({ page }) => {
  await page.goto('/#/new');
  await page.getByText('Paste a whole recipe').click();
  const paste = page.getByRole('textbox', { name: 'Text to paste' });
  const status = page.getByRole('status');
  await paste.fill(COOKIES);
  await expect(page.getByRole('radio', { name: 'Find the sections' })).toBeChecked();
  await expect(status).toHaveText('Adds the title, Makes, 4 ingredients, 3 steps, and 1 note.');

  await page.getByRole('button', { name: 'Add to the recipe' }).click();
  await expect(status).toHaveText('Added. Check the boxes below, then save.');
  await expect(paste).toHaveValue('');
  await expect(page.getByLabel('Title')).toHaveValue('Brown Butter Cookies');
  await expect(page.getByLabel('Makes')).toHaveValue('24 cookies');
  await expect(page.getByRole('textbox', { name: /^Ingredients/ })).toHaveValue(
    '1 cup (227 g) unsalted butter\n1 1/2 cups packed light brown sugar\n2 large eggs\nFlaky salt, for serving');
  const ingredients = page.getByRole('region', { name: 'How Mirepoix reads the ingredients' });
  await expect(ingredients.getByRole('row').filter({ hasText: 'butter' }).getByRole('cell')).toHaveText(['1', 'cupor 227 g', 'unsalted butter']);
  await expect(page.getByRole('region', { name: 'How Mirepoix reads the preparation' }).getByRole('listitem'))
    .toHaveText(['Brown the butter until it smells nutty.', 'Beat in the sugar, then the eggs.', 'Bake 10-12 minutes.']);
  await expect(page.getByRole('textbox', { name: 'Notes' }), 'the notes open to show what came in').toHaveValue('These are the best cookies you\'ll ever make.');

  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByRole('link', { name: /Brown Butter Cookies/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Brown Butter Cookies' })).toBeVisible();
  await expect(page.getByText('Makes 24 cookies')).toBeVisible();
  await expect(page.getByText('Bake 10-12 minutes.')).toBeVisible();
});

test('a paste with no headings: ingredients first, then the steps (R4.2)', async ({ page }) => {
  await page.goto('/#/new');
  await page.getByRole('radio', { name: 'Português' }).check();
  await page.getByText('Paste a whole recipe').click();
  await page.getByRole('textbox', { name: 'Text to paste' }).fill('500 g de polvilho azedo\n3 ovos\nsal a gosto\n1. Ferva o leite\ncom o óleo.\n2. Escalde o polvilho.');
  await expect(page.getByRole('status')).toHaveText('Adds 3 ingredients and 2 steps.');
  await page.getByRole('button', { name: 'Add to the recipe' }).click();
  await expect(page.getByRole('textbox', { name: /^Ingredients/ })).toHaveValue('500 g de polvilho azedo\n3 ovos\nsal a gosto');
  await expect(page.getByRole('textbox', { name: 'Preparation', exact: true })).toHaveValue('Ferva o leite com o óleo.\n\nEscalde o polvilho.');
  await expect(page.getByLabel('Title'), 'nothing to take a title from').toHaveValue('');
  await expect(page.getByRole('radio', { name: 'Português' }), 'the recipe keeps its language').toBeChecked();
});

test('pasting into an existing recipe adds to the end of the section you choose (R4.3)', async ({ page }) => {
  await page.goto('/');
  const id = await seed(page, {
    title: 'Pão de queijo',
    lang: 'pt',
    ingredients: [{ heading: '', items: [{ quantity: '500', unit: 'g', name: 'polvilho azedo', note: '', alternatives: [] }] }],
    preparation: [{ heading: '', steps: ['Ferva o leite.'] }],
    notes: ['Congela bem.'],
  });
  await page.goto(`/#/recipes/${id}/edit`);
  await page.getByText('Paste more into this recipe').click();
  await page.getByRole('radio', { name: 'Notes' }).check();
  await page.getByRole('textbox', { name: 'Text to paste' }).fill('Dicas\nUse queijo curado.\n\nAsse congelado, sem descongelar.');
  await expect(page.getByRole('status')).toHaveText('Adds 2 notes.');
  await page.getByRole('button', { name: 'Add to the recipe' }).click();

  await expect(page.getByRole('textbox', { name: 'Notes' })).toHaveValue('Congela bem.\n\nUse queijo curado.\n\nAsse congelado, sem descongelar.');
  await expect(page.getByLabel('Title')).toHaveValue('Pão de queijo');
  await expect(page.getByRole('textbox', { name: /^Ingredients/ })).toHaveValue('500 g de polvilho azedo');
  await expect(page.getByRole('textbox', { name: 'Preparation', exact: true })).toHaveValue('Ferva o leite.');

  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Pão de queijo' })).toBeVisible();
  await expect(page.getByText('Asse congelado, sem descongelar.')).toBeVisible();
});

test('with nothing new to add, the paste stays in its box and the screen says so', async ({ page }) => {
  await page.goto('/#/new');
  await page.getByText('Paste a whole recipe').click();
  await page.getByRole('radio', { name: 'Notes' }).check();
  const paste = page.getByRole('textbox', { name: 'Text to paste' });
  await paste.fill('Notes');
  await page.getByRole('button', { name: 'Add to the recipe' }).click();
  await expect(page.getByRole('status')).toHaveText('Nothing new to add yet.');
  await expect(paste).toHaveValue('Notes');
});

test('nothing is kept until Save: Cancel asks, even with text only in the paste box', async ({ page }) => {
  await page.goto('/#/new');
  await page.getByText('Paste a whole recipe').click();
  await page.getByRole('textbox', { name: 'Text to paste' }).fill('2 eggs');
  /** @type {string[]} */
  const asked = [];
  page.on('dialog', (dialog) => {
    asked.push(dialog.message());
    void dialog.accept();
  });
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('heading', { name: 'No recipes yet' })).toBeVisible();

  await page.goto('/#/new');
  await page.getByText('Paste a whole recipe').click();
  await page.getByRole('textbox', { name: 'Text to paste' }).fill(COOKIES);
  await page.getByRole('button', { name: 'Add to the recipe' }).click();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('heading', { name: 'No recipes yet' })).toBeVisible();
  expect(asked).toEqual(['Discard this recipe?', 'Discard this recipe?']);
});

test.describe('a browser set to Portuguese', () => {
  test.use({ locale: 'pt-BR' });

  test('colar uma receita inteira, em português', async ({ page }) => {
    await page.goto('/#/new');
    await page.getByText('Colar uma receita inteira').click();
    await page.getByRole('textbox', { name: 'Texto para colar' }).fill([
      'Bolo de cenoura', '', 'Rende 12 fatias', '',
      'Ingredientes da massa', '3 cenouras médias', '4 ovos', '',
      'Modo de preparo', '1. Bata tudo no liquidificador.', '2. Asse por 40 minutos.',
    ].join('\n'));
    await expect(page.getByRole('radio', { name: 'Encontrar as seções' })).toBeChecked();
    await expect(page.getByRole('status')).toHaveText('Acrescenta o título, o rendimento, 2 ingredientes e 2 passos.');
    await page.getByRole('button', { name: 'Acrescentar à receita' }).click();
    await expect(page.getByRole('status')).toHaveText('Pronto. Confira as caixas abaixo e salve.');
    await expect(page.getByLabel('Título')).toHaveValue('Bolo de cenoura');
    await expect(page.getByLabel('Rende')).toHaveValue('12 fatias');
    await expect(page.getByRole('textbox', { name: /^Ingredientes/ })).toHaveValue('Massa:\n3 cenouras médias\n4 ovos');
    await expect(page.getByRole('textbox', { name: 'Modo de preparo', exact: true })).toHaveValue('Bata tudo no liquidificador.\n\nAsse por 40 minutos.');
  });
});
