import { readFileSync } from 'node:fs';
import { engineLedger, expect, sgd, signedSgd, test } from './support.mjs';

const STORAGE_KEY = 'sg-invest.portfolio.v1';

async function seedEntries(page, entries) {
  await page.evaluate(([key, value]) => localStorage.setItem(key, JSON.stringify(value)), [STORAGE_KEY, entries]);
  await page.reload();
}

async function addEntry(page, { side = 'buy', search, option, date, shares, price }) {
  if (side === 'sell') await page.getByRole('radio', { name: 'Sold' }).check();
  else await page.getByRole('radio', { name: 'Bought' }).check();
  await page.getByRole('combobox', { name: 'Investment' }).fill(search);
  await page.getByRole('option', { name: new RegExp(option) }).click();
  await page.getByLabel('Date', { exact: true }).fill(date);
  await page.getByLabel('Number of shares').fill(shares);
  if (price === undefined) await expect(page.locator('.price-hint')).toContainText('closing price');
  else await page.getByLabel(/Price per share/).fill(price);
  await page.getByRole('button', { name: /^(Add purchase|Add sale)$/ }).click();
}

const headline = (page) => page.locator('[data-view="portfolio"] .result .headline');
const worth = (ledger) => `Your portfolio is worth ${sgd(ledger.valueSgd)} today.`;
const buy = (date, shares) => ({ date, symbol: 'AAPL', side: 'buy', shares });
const sell = (date, shares) => ({ date, symbol: 'AAPL', side: 'sell', shares });
const rows = (page) => page.locator('[data-view="portfolio"] tbody tr[data-id]');

test('starts empty and explains what to do', async ({ page, app }) => {
  await app.open('portfolio');
  await expect(page.getByText('Nothing here yet')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Try a sample portfolio' })).toBeVisible();
  await expect(rows(page)).toHaveCount(0);
});

test('add, edit and delete a purchase, with the total always matching the engine', async ({ page, app }) => {
  await app.open('portfolio');
  await addEntry(page, { search: 'apple', option: 'Apple', date: '2023-03-15', shares: '10' });

  await expect(headline(page)).toContainText(worth(engineLedger([buy('2023-03-15', '10')])));
  await expect(rows(page)).toHaveCount(1);
  await expect(page.getByRole('status').filter({ hasText: 'Saved the purchase of 10 Apple Inc.' })).toBeVisible();

  await page.getByRole('button', { name: 'Edit bought Apple on 15 Mar 2023' }).click();
  await expect(page.getByLabel('Number of shares')).toHaveValue('10');
  await page.getByLabel('Number of shares').fill('12');
  await page.getByRole('button', { name: 'Save changes' }).click();

  await expect(rows(page)).toHaveCount(1);
  await expect(headline(page)).toContainText(worth(engineLedger([buy('2023-03-15', '12')])));

  await page.getByRole('button', { name: 'Delete bought Apple on 15 Mar 2023' }).click();
  await expect(rows(page)).toHaveCount(0);
  await expect(page.getByText('Nothing here yet')).toBeVisible();

  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(rows(page)).toHaveCount(1);
});

test('entries survive a reload', async ({ page, app }) => {
  await app.open('portfolio');
  await addEntry(page, { search: 'apple', option: 'Apple', date: '2023-03-15', shares: '10', price: '150' });
  await addEntry(page, { search: 'dbs', option: 'DBS', date: '2022-06-01', shares: '100' });
  const expected = engineLedger([
    { date: '2023-03-15', symbol: 'AAPL', side: 'buy', shares: '10', price: '150' },
    { date: '2022-06-01', symbol: 'D05.SI', side: 'buy', shares: '100' },
  ]);

  await page.reload();
  await expect(rows(page)).toHaveCount(2);
  await expect(headline(page)).toContainText(worth(expected));
});

test('a sale larger than the holding is explained in plain words', async ({ page, app }) => {
  await app.open('portfolio');
  await addEntry(page, { search: 'apple', option: 'Apple', date: '2023-03-15', shares: '10' });
  await addEntry(page, { side: 'sell', search: 'apple', option: 'Apple', date: '2024-03-15', shares: '50' });
  await expect(page.locator('[data-view="portfolio"] .notes')).toContainText(
    'You sold more Apple than you owned on 15 Mar 2024.',
  );
});

test('invalid entries are rejected next to the field with a plain message', async ({ page, app }) => {
  await app.open('portfolio');
  await page.getByRole('button', { name: 'Add purchase' }).click();
  await expect(page.getByText('Choose an investment.')).toBeVisible();
  await expect(page.getByText(/Enter a date/)).toBeVisible();
  await expect(page.getByText('Enter how many shares, above zero.')).toBeVisible();
  await expect(rows(page)).toHaveCount(0);
});

test('export then import gives back the same list and the same total', async ({ page, app }, testInfo) => {
  await app.open('portfolio');
  await addEntry(page, { search: 'apple', option: 'Apple', date: '2023-03-15', shares: '10' });
  await addEntry(page, { side: 'sell', search: 'apple', option: 'Apple', date: '2024-03-15', shares: '4' });
  const expected = engineLedger([buy('2023-03-15', '10'), sell('2024-03-15', '4')]);
  await expect(headline(page)).toContainText(worth(expected));

  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV' }).click();
  const download = await downloading;
  const file = testInfo.outputPath('portfolio.csv');
  await download.saveAs(file);
  const lines = readFileSync(file, 'utf8').trim().split('\n');
  expect(lines[0]).toBe('date,type,side,symbol,currency,shares,price,fees,cashAmount,amountSgd');
  expect(lines).toHaveLength(3);
  expect(lines.slice(1).map((line) => line.split(',').slice(1, 4).join(','))).toEqual(
    expect.arrayContaining(['buy,buy,AAPL', 'sell,sell,AAPL']),
  );

  await page.getByRole('button', { name: 'Clear all' }).click();
  await expect(rows(page)).toHaveCount(0);

  await page.locator('input[type=file]').setInputFiles(file);
  await expect(page.locator('.import-preview')).toContainText('Import preview');
  await expect(rows(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Import these entries' }).click();
  await expect(rows(page)).toHaveCount(2);
  await expect(headline(page)).toContainText(worth(expected));
  await expect(page.getByText('Imported 2 entries.')).toBeVisible();
});

test('importing a damaged file explains the problem and keeps the current list', async ({ page, app }) => {
  await app.open('portfolio');
  await addEntry(page, { search: 'apple', option: 'Apple', date: '2023-03-15', shares: '10' });
  await page.locator('input[type=file]').setInputFiles({
    name: 'bad.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('date,side,symbol,shares\n2023-13-45,buy,AAPL,ten\n'),
  });
  await expect(page.locator('.import-preview')).toContainText('Line 2:');
  await expect(page.getByRole('button', { name: 'Import these entries' })).toHaveCount(0);
  await expect(rows(page)).toHaveCount(1);
  await page.getByRole('button', { name: 'Dismiss' }).click();

  await page.locator('input[type=file]').setInputFiles({
    name: 'wrong.csv', mimeType: 'text/csv', buffer: Buffer.from('hello\nworld\n'),
  });
  await expect(page.locator('.import-preview')).toContainText('The first line has a column we do not know: hello.');
  await expect(rows(page)).toHaveCount(1);
});

test('the sample portfolio shows the engine total for the entries it added', async ({ page, app }) => {
  await app.open('portfolio');
  await page.getByRole('button', { name: 'Try a sample portfolio' }).click();
  await expect(rows(page)).toHaveCount(3);

  const saved = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), STORAGE_KEY);
  const expected = engineLedger(saved.map(({ date, symbol, side, shares }) => ({ date, symbol, side, shares })));
  await expect(headline(page)).toContainText(worth(expected));
  await expect(page.locator('.gain-line')).toContainText(`You put in ${sgd(expected.investedSgd)}`);
});

test('a failed price download on the portfolio offers Retry and recovers', async ({ page, app, issues }) => {
  issues.allow(/Failed to load resource/);
  await page.route('**/data/prices/AAPL.csv', (route) => route.abort());
  await app.open('portfolio');
  await page.getByRole('combobox', { name: 'Investment' }).fill('apple');
  await page.getByRole('option', { name: /Apple/ }).click();
  await page.getByLabel('Date', { exact: true }).fill('2023-03-15');
  await expect(page.locator('.price-hint')).toContainText('We couldn\'t load prices for Apple');
  await page.getByLabel('Number of shares').fill('3');
  await page.getByLabel(/Price per share/).fill('150');
  await page.getByRole('button', { name: 'Add purchase' }).click();

  const alert = page.getByRole('alert');
  await expect(alert).toContainText('We couldn\'t load data for AAPL');
  await page.unroute('**/data/prices/AAPL.csv');
  await alert.getByRole('button', { name: 'Retry' }).click();
  await expect(headline(page)).toContainText(
    worth(engineLedger([{ date: '2023-03-15', symbol: 'AAPL', side: 'buy', shares: '3', price: '150' }])),
  );
});

test('dividend and cash movements validate inline, appear as rows and move the total', async ({ page, app }) => {
  await app.open('portfolio');

  await page.getByRole('radio', { name: 'Cash in' }).check();
  await page.getByRole('button', { name: 'Add cash in' }).click();
  await expect(page.getByText('Enter an amount above zero.')).toBeVisible();
  await expect(rows(page)).toHaveCount(0);

  await page.getByLabel('Date', { exact: true }).fill('2023-03-01');
  await page.getByLabel('Amount', { exact: true }).fill('10000');
  await page.getByLabel('Currency', { exact: true }).fill('SGD');
  await page.getByRole('button', { name: 'Add cash in' }).click();
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).first()).toContainText('Cash in');

  await addEntry(page, { search: 'apple', option: 'Apple', date: '2023-03-15', shares: '10' });

  await page.getByRole('radio', { name: 'Dividend received' }).check();
  await expect(page.locator('.dividend-warning')).toContainText('counts it twice');
  await page.getByRole('combobox', { name: 'Investment' }).fill('apple');
  await page.getByRole('option', { name: /Apple/ }).click();
  await page.getByLabel('Date', { exact: true }).fill('2023-03-20');
  await page.getByRole('button', { name: 'Add dividend' }).click();
  await expect(page.getByText('Enter the dividend received, above zero.')).toBeVisible();
  await expect(page.getByLabel('Currency', { exact: true })).toHaveValue('USD');
  await page.getByRole('textbox', { name: 'Dividend received', exact: true }).fill('20');
  await page.getByRole('button', { name: 'Add dividend' }).click();
  await expect(rows(page)).toHaveCount(3);
  await expect(rows(page).first()).toContainText('Dividend Apple');

  await page.getByRole('radio', { name: 'Cash out' }).check();
  await page.getByLabel('Date', { exact: true }).fill('2023-04-03');
  await page.getByLabel('Amount', { exact: true }).fill('1000');
  await page.getByLabel('Currency', { exact: true }).fill('SGD');
  await page.getByRole('button', { name: 'Add cash out' }).click();
  await expect(rows(page)).toHaveCount(4);
  await expect(rows(page).first()).toContainText('Cash out');

  const expected = engineLedger([
    { type: 'cash_deposit', date: '2023-03-01', currency: 'SGD', cashAmount: '10000' },
    buy('2023-03-15', '10'),
    { type: 'dividend', date: '2023-03-20', symbol: 'AAPL', currency: 'USD', cashAmount: '20' },
    { type: 'cash_withdrawal', date: '2023-04-03', currency: 'SGD', cashAmount: '1000' },
  ]);
  await expect(headline(page)).toContainText(worth(expected));
});

test('import preview lists rows and errors and changes nothing until confirmed', async ({ page, app }) => {
  await app.open('portfolio');
  await addEntry(page, { search: 'apple', option: 'Apple', date: '2023-03-15', shares: '5', price: '150' });
  await expect(rows(page)).toHaveCount(1);

  const row = (...cells) => cells.join(',');
  const text = [
    row('date', 'type', 'side', 'symbol', 'currency', 'shares', 'price', 'fees', 'cashAmount', 'amountSgd'),
    row('2023-03-15', 'buy', 'buy', 'AAPL', 'USD', '10', '150', '', '', ''),
    row('2023-13-01', 'buy', 'buy', 'AAPL', 'USD', '10', '150', '', '', ''),
    row('2023-03-01', 'cash_deposit', '', '', 'SGD', '', '', '', '10000', ''),
  ].join('\n');
  const file = { name: 'mixed.csv', mimeType: 'text/csv', buffer: Buffer.from(text) };

  await page.locator('input[type=file]').setInputFiles(file);
  const preview = page.locator('.import-preview');
  await expect(preview).toContainText('purchase of 10');
  await expect(preview).toContainText('cash deposit of 10000 SGD');
  await expect(preview).toContainText('Line 3: Enter a date');
  await expect(rows(page)).toHaveCount(1);

  await page.getByRole('button', { name: 'Cancel import' }).click();
  await expect(page.locator('.import-preview')).toHaveCount(0);
  await expect(rows(page)).toHaveCount(1);

  await page.locator('input[type=file]').setInputFiles(file);
  await page.getByRole('button', { name: 'Import these entries' }).click();
  await expect(rows(page)).toHaveCount(2);
  const expected = engineLedger([
    { type: 'cash_deposit', date: '2023-03-01', currency: 'SGD', cashAmount: '10000' },
    { date: '2023-03-15', symbol: 'AAPL', side: 'buy', shares: '10', price: '150' },
  ]);
  await expect(headline(page)).toContainText(worth(expected));
});

test('import preview warns when a hand-added dividend matches an automatic one', async ({ page, app }) => {
  await app.open('portfolio');
  const text = [
    'date,type,side,symbol,currency,shares,price,fees,cashAmount,amountSgd',
    '2023-02-01,buy,buy,AAPL,USD,10,150,,,',
    '2023-02-10,dividend,,AAPL,USD,,,0,2.30,',
    '2023-03-01,cash_deposit,,,SGD,,,0,10000,',
  ].join('\n');
  await page.locator('input[type=file]').setInputFiles({
    name: 'double.csv', mimeType: 'text/csv', buffer: Buffer.from(text),
  });
  const preview = page.locator('.import-preview');
  await expect(preview).toContainText('may already be credited on the ex-date');
  await page.getByRole('button', { name: 'Import these entries' }).click();
  await expect(page.locator('[data-view="portfolio"]')).toContainText('counted twice here');
});

test('old ledger migration imports entries, reports skipped rows and leaves the old ledger untouched', async ({ page, app }) => {
  await app.open('portfolio');
  const record = {
    schema: 'sg-invest-ledger',
    version: 1,
    saved_at: '2024-01-01T00:00:00.000Z',
    rows: [
      { transaction_type: 'CASH_DEPOSIT', security_id: null, transaction_date: '2023-03-01', quantity: '0', cash_amount: '5000', currency: 'SGD', fees: '0' },
      { transaction_type: 'BUY', security_id: 'AAPL', transaction_date: '2023-03-15', quantity: '10', cash_amount: '1500', currency: 'USD', fees: '0' },
      { transaction_type: 'BUY', security_id: 'NOPE', transaction_date: '2023-03-16', quantity: '1', cash_amount: '10', currency: 'USD', fees: '0' },
      { transaction_type: 'CASH_DEPOSIT', security_id: 'AAPL', transaction_date: '2023-03-17', quantity: '0', cash_amount: '100', currency: 'SGD', fees: '0' },
    ],
  };
  await page.evaluate(async (seeded) => {
    const openDb = () => new Promise((resolve, reject) => {
      const request = indexedDB.open('sg-invest-cache', 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains('ledger')) request.result.createObjectStore('ledger');
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const db = await openDb();
    await new Promise((resolve, reject) => {
      const transaction = db.transaction('ledger', 'readwrite');
      transaction.objectStore('ledger').put(seeded, 'current');
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error);
    });
    db.close();
  }, record);

  await page.getByRole('button', { name: 'Import old ledger' }).click();
  await expect(rows(page)).toHaveCount(2);
  await expect(page.locator('.import-preview')).toContainText('Row 3: unknown security NOPE');
  await expect(page.locator('.import-preview')).toContainText('Row 4: cash rows must not name a security');

  const expected = engineLedger([
    { type: 'cash_deposit', date: '2023-03-01', currency: 'SGD', cashAmount: '5000' },
    { date: '2023-03-15', symbol: 'AAPL', side: 'buy', shares: '10', price: '150', fees: '0' },
  ]);
  await expect(headline(page)).toContainText(worth(expected));

  const stored = await page.evaluate(async () => new Promise((resolve, reject) => {
    const request = indexedDB.open('sg-invest-cache');
    request.onsuccess = () => {
      const db = request.result;
      const get = db.transaction('ledger', 'readonly').objectStore('ledger').get('current');
      get.onsuccess = () => { db.close(); resolve(get.result); };
      get.onerror = () => reject(get.error);
    };
    request.onerror = () => reject(request.error);
  }));
  expect(stored).toEqual(record);
});

test('complete result labelling shows realised and unrealised gains, cash by currency and dividends, on mobile too', async ({ page, app }) => {
  await app.open('portfolio');
  const trades = [
    { id: 'seed-deposit', type: 'cash_deposit', date: '2023-03-01', currency: 'SGD', cashAmount: '10000' },
    { id: 'seed-buy', type: 'buy', side: 'buy', date: '2023-03-15', symbol: 'AAPL', shares: '10', price: '150', fees: '' },
    { id: 'seed-dividend', type: 'dividend', date: '2023-03-20', symbol: 'AAPL', currency: 'USD', cashAmount: '20', fees: '' },
    { id: 'seed-sell', type: 'sell', side: 'sell', date: '2023-05-01', symbol: 'AAPL', shares: '4', price: '160', fees: '' },
    { id: 'seed-withdrawal', type: 'cash_withdrawal', date: '2023-05-02', currency: 'SGD', cashAmount: '1000' },
  ];
  await seedEntries(page, trades);

  const expected = engineLedger([
    { type: 'cash_deposit', date: '2023-03-01', currency: 'SGD', cashAmount: '10000' },
    { type: 'buy', side: 'buy', date: '2023-03-15', symbol: 'AAPL', shares: '10', price: '150' },
    { type: 'dividend', date: '2023-03-20', symbol: 'AAPL', currency: 'USD', cashAmount: '20' },
    { type: 'sell', side: 'sell', date: '2023-05-01', symbol: 'AAPL', shares: '4', price: '160' },
    { type: 'cash_withdrawal', date: '2023-05-02', currency: 'SGD', cashAmount: '1000' },
  ]);
  const facts = page.locator('[data-view="portfolio"] .facts');
  await expect(facts).toContainText('Realised gain');
  await expect(facts).toContainText(signedSgd(expected.realisedGainSgd));
  await expect(facts).toContainText('Unrealised gain');
  await expect(facts).toContainText(signedSgd(expected.unrealisedGainSgd));
  await expect(facts).toContainText('Dividends credited');
  await expect(facts).toContainText(sgd(expected.dividends.netSgd));
  await expect(facts).toContainText('Cash in SGD');
  await expect(facts).toContainText('Cash in USD');
  await expect(facts).toContainText('Cash total');
  await expect(facts).toContainText(sgd(expected.cashSgd));

  await page.setViewportSize({ width: 360, height: 740 });
  await expect(page.getByText('Realised gain', { exact: true })).toBeVisible();
  await expect(page.locator('[data-view="portfolio"] .fact dt', { hasText: 'Cash in USD' })).toBeVisible();
  await expect(page.locator('[data-view="portfolio"] td[data-label="Unrealised gain"]').first()).toBeVisible();
});

test('buying beyond the recorded cash warns that the return misses that money in', async ({ page, app }) => {
  await app.open('portfolio');
  await seedEntries(page, [
    { id: 'seed-deposit', type: 'cash_deposit', date: '2023-03-01', currency: 'SGD', cashAmount: '1000' },
    { id: 'seed-buy', type: 'buy', side: 'buy', date: '2023-03-15', symbol: 'AAPL', shares: '10', price: '150', fees: '' },
  ]);
  const warnings = page.locator('[data-view="portfolio"] .result-warnings');
  await expect(warnings).toContainText('below zero');
  await expect(warnings).toContainText('of buys is not counted as money you put in');
  await expect(warnings).toContainText('Money in here counts only the cash you put in and took out');
  await expect(warnings).toContainText('reworks earlier buys the same way');
  await expect(warnings).toContainText('buys stop counting as money put in');
});

test('a small cash deposit behind a big buy explains the negative total and the missing per-year figure', async ({ page, app }) => {
  await app.open('portfolio');
  await seedEntries(page, [
    { id: 'seed-deposit', type: 'cash_deposit', date: '2023-03-01', currency: 'USD', cashAmount: '100' },
    { id: 'seed-buy', type: 'buy', side: 'buy', date: '2023-03-15', symbol: 'AAPL', shares: '10', price: '400', fees: '' },
  ]);
  const warnings = page.locator('[data-view="portfolio"] .result-warnings');
  await expect(warnings).toContainText('3,873');
  await expect(warnings).toContainText('of buys is not counted as money you put in');
  await expect(warnings).toContainText('Your total is below zero');
  await expect(warnings).toContainText('There is no per-year figure');
  await expect(page.locator('[data-view="portfolio"] .gain-line')).not.toContainText('per year');
});

test('the first cash entry warns before saving when buys are already listed', async ({ page, app }) => {
  await app.open('portfolio');
  await seedEntries(page, [
    { id: 'seed-buy', type: 'buy', side: 'buy', date: '2023-03-15', symbol: 'AAPL', shares: '10', price: '150', fees: '' },
  ]);
  await page.getByRole('radio', { name: 'Cash in' }).check();
  await expect(page.locator('.cash-warning')).toContainText('first cash entry');
  await expect(page.locator('.cash-warning')).toContainText('stop counting as money put in');
  await page.getByRole('radio', { name: 'Bought' }).check();
  await expect(page.locator('.cash-warning')).toBeHidden();
});

test('a cash entry dated after our latest prices does not switch the funding mode', async ({ page, app }) => {
  await app.open('portfolio');
  await seedEntries(page, [
    { id: 'seed-buy', type: 'buy', date: '2023-03-15', symbol: 'AAPL', shares: '10', price: '150', fees: '' },
    { id: 'seed-future', type: 'cash_deposit', date: '2027-01-01', currency: 'SGD', cashAmount: '500' },
  ]);
  const expected = engineLedger([
    { type: 'buy', side: 'buy', date: '2023-03-15', symbol: 'AAPL', shares: '10', price: '150' },
  ]);
  await expect(headline(page)).toContainText(worth(expected));
  await expect(page.locator('[data-view="portfolio"]')).toContainText('left out of these totals');
  await expect(page.locator('[data-view="portfolio"] .result-warnings')).toHaveCount(0);
});

test('foreign-currency cash on its own loads its exchange rates and totals', async ({ page, app }) => {
  await app.open('portfolio');
  await seedEntries(page, [
    { id: 'fx-usd', type: 'cash_deposit', date: '2023-03-01', currency: 'USD', cashAmount: '10000' },
    { id: 'fx-gbp', type: 'cash_deposit', date: '2023-03-01', currency: 'GBP', cashAmount: '10000' },
  ]);
  const expected = engineLedger([
    { type: 'cash_deposit', date: '2023-03-01', currency: 'USD', cashAmount: '10000' },
    { type: 'cash_deposit', date: '2023-03-01', currency: 'GBP', cashAmount: '10000' },
  ]);
  await expect(headline(page)).toContainText(worth(expected));
  await expect(page.locator('[data-view="portfolio"]')).not.toContainText('undefined');
});

test('editing a gross cash-amount purchase keeps its total and updates its fees', async ({ page, app }) => {
  await app.open('portfolio');
  await seedEntries(page, [
    { id: 'seed-gross-buy', type: 'buy', side: 'buy', date: '2023-03-15', symbol: 'AAPL', currency: 'USD', shares: '3', cashAmount: '450', fees: '5' },
  ]);
  await page.getByRole('button', { name: 'Edit bought Apple on 15 Mar 2023' }).click();
  await expect(page.getByRole('textbox', { name: 'Total cash amount', exact: true })).toHaveValue('450');
  await page.getByLabel(/Fees/).fill('6');
  await page.getByRole('button', { name: 'Save changes' }).click();

  const expected = engineLedger([
    { type: 'buy', side: 'buy', date: '2023-03-15', symbol: 'AAPL', currency: 'USD', shares: '3', cashAmount: '450', fees: '6' },
  ]);
  await expect(headline(page)).toContainText(worth(expected));
  await expect(rows(page).first()).toContainText('6 USD');
});
