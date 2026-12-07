const test = require('node:test');
const assert = require('node:assert/strict');
const App = require('../app.js');

function createMockStorage(initialEntries = {}) {
  const store = new Map(Object.entries(initialEntries));
  return {
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      store.set(key, String(value));
    },
    dump() {
      return Object.fromEntries(store.entries());
    }
  };
}

test('Year range covers 2024..2035 without artificial 2026..2028 lock-in', () => {
  assert.ok(App.MIN_YEAR <= 2024);
  assert.ok(App.MAX_YEAR >= 2035);
});

test('readMigratedStorage migrates legacy ems2027_* keys into ems_* transparently', () => {
  const storage = createMockStorage({
    ems2027_myScale: 'C',
    ems_theme: 'dark'
  });

  assert.equal(App.readMigratedStorage(storage, 'myScale', 'B'), 'C');
  assert.equal(storage.getItem(App.STORAGE_KEYS.myScale), 'C');

  assert.equal(App.readMigratedStorage(storage, 'theme', 'light'), 'dark');
  assert.equal(App.readMigratedStorage(storage, 'compareScale', 'A'), 'A');
});

test('resolveJumpTarget falls back to item.end when item.start is before MIN_YEAR', () => {
  const crossBoundary = {
    kind: 'double',
    start: { year: 2023, month: 11, day: 31 },
    end: { year: 2024, month: 0, day: 1 }
  };
  const resolved = App.resolveJumpTarget(crossBoundary, 2024, 2035);
  assert.deepEqual(resolved, { year: 2024, month: 0, day: 1 });

  const normal = {
    kind: 'double',
    start: { year: 2027, month: 0, day: 5 },
    end: { year: 2027, month: 0, day: 6 }
  };
  assert.deepEqual(App.resolveJumpTarget(normal, 2024, 2035), normal.start);

  const outOfRange = {
    kind: 'single',
    start: { year: 2020, month: 0, day: 1 },
    end: { year: 2020, month: 0, day: 1 }
  };
  assert.equal(App.resolveJumpTarget(outOfRange, 2024, 2035), null);
});

test('createBackupPayload and parseBackupPayload round-trip and sanitize data safely', () => {
  const payload = App.createBackupPayload({
    myScale: 'D',
    compareScale: 'A',
    theme: 'dark',
    showYearLetters: false,
    yearDensity: 'detailed',
    includeSpHortolandia: true,
    customHolidays: [
      { id: 'h1', dateKey: '2027-08-15', name: 'Aniversário da Planta' },
      { id: 'bad', dateKey: 'invalid-date', name: 'Ignorar' }
    ],
    personalNotes: {
      '2027-07-10': { tag: 'ferias', text: 'Praia' },
      'bad-key': { tag: 'nota', text: 'Ignorar' }
    }
  });

  assert.equal(payload.app, 'escalas-ems');
  assert.equal(payload.version, 1);

  const parsed = App.parseBackupPayload(JSON.stringify(payload));
  assert.equal(parsed.myScale, 'D');
  assert.equal(parsed.compareScale, 'A');
  assert.equal(parsed.theme, 'dark');
  assert.equal(parsed.showYearLetters, false);
  assert.equal(parsed.yearDensity, 'detailed');
  assert.equal(parsed.includeSpHortolandia, true);
  assert.deepEqual(parsed.customHolidays, [
    { id: 'h1', dateKey: '2027-08-15', name: 'Aniversário da Planta' }
  ]);
  assert.deepEqual(parsed.personalNotes, {
    '2027-07-10': { tag: 'ferias', text: 'Praia' }
  });

  const legacyFallback = App.parseBackupPayload(JSON.stringify({
    app: 'escalas-ems',
    version: 1,
    data: { myScale: 'B', yearDensity: 'invalid-density' }
  }));
  assert.equal(legacyFallback.yearDensity, 'compact');

  assert.throws(() => App.parseBackupPayload('not-json'));
  assert.throws(() => App.parseBackupPayload(JSON.stringify({ app: 'other', data: {} })));
});

test('parseBackupPayload rejects prototype tag names and impossible calendar dates', () => {
  const malicious = JSON.stringify({
    app: 'escalas-ems',
    version: 1,
    data: {
      myScale: 'B',
      customHolidays: [
        { id: 'bad-feb30', dateKey: '2027-02-30', name: 'Fevereiro 30' },
        { id: 'bad-month', dateKey: '2027-99-01', name: 'Mês 99' },
        { id: 'ok-leap', dateKey: '2028-02-29', name: 'Bissexto Válido' }
      ],
      personalNotes: {
        '2027-02-30': { tag: 'ferias', text: 'Data impossível' },
        '2027-05-10': { tag: 'toString', text: 'Tag protótipo' },
        '2027-05-11': { tag: 'constructor', text: 'Outra tag protótipo' }
      }
    }
  });

  const parsed = App.parseBackupPayload(malicious);
  assert.deepEqual(parsed.customHolidays, [
    { id: 'ok-leap', dateKey: '2028-02-29', name: 'Bissexto Válido' }
  ]);
  assert.deepEqual(parsed.personalNotes, {
    '2027-05-10': { tag: 'nota', text: 'Tag protótipo' },
    '2027-05-11': { tag: 'nota', text: 'Outra tag protótipo' }
  });
});
