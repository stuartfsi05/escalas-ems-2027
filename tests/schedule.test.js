const test = require('node:test');
const assert = require('node:assert/strict');
const EMS = require('../schedule.js');

test('2027 monthly and annual off-day totals match reference table', () => {
  const expected = [
    { A: 8, B: 8, C: 9, D: 10, total: 35 },  // Janeiro
    { A: 8, B: 8, C: 8, D: 8, total: 32 },   // Fevereiro
    { A: 9, B: 10, C: 9, D: 8, total: 36 },  // Março
    { A: 8, B: 8, C: 9, D: 9, total: 34 },   // Abril
    { A: 10, B: 9, C: 8, D: 8, total: 35 },  // Maio
    { A: 8, B: 8, C: 10, D: 9, total: 35 },  // Junho
    { A: 9, B: 9, C: 8, D: 9, total: 35 },   // Julho
    { A: 8, B: 9, C: 9, D: 9, total: 35 },   // Agosto
    { A: 10, B: 8, C: 8, D: 9, total: 35 },  // Setembro
    { A: 8, B: 9, C: 10, D: 8, total: 35 },  // Outubro
    { A: 9, B: 8, C: 8, D: 9, total: 34 },   // Novembro
    { A: 9, B: 10, C: 9, D: 8, total: 36 }   // Dezembro
  ];

  const yearStats = EMS.getYearStats(2027);
  assert.equal(yearStats.months.length, 12);

  for (let m = 0; m < 12; m += 1) {
    const row = yearStats.months[m];
    assert.deepEqual(row.counts, {
      A: expected[m].A,
      B: expected[m].B,
      C: expected[m].C,
      D: expected[m].D
    });
    assert.equal(row.total, expected[m].total);
  }

  assert.deepEqual(yearStats.totals, { A: 104, B: 104, C: 105, D: 104 });
  assert.equal(yearStats.grandTotal, 417);
});

test('Spot checks of specific 2027 dates match reference calendar', () => {
  assert.deepEqual(EMS.getOffScales(2027, 0, 1), ['C']);
  assert.deepEqual(EMS.getOffScales(2027, 0, 6), ['B', 'C']);
  assert.deepEqual(EMS.getOffScales(2027, 1, 1), ['A']);
  assert.deepEqual(EMS.getOffScales(2027, 4, 1), ['A']);
  assert.deepEqual(EMS.getOffScales(2027, 9, 1), ['B']);
  assert.deepEqual(EMS.getOffScales(2027, 11, 1), ['A', 'B']);
  assert.deepEqual(EMS.getOffScales(2027, 11, 31), ['C']);
});

test('Exhaustive 365-day x 4-scale invariants hold across all of 2027', () => {
  const startEpoch = EMS.toEpochDay(2027, 0, 1);
  const endEpoch = EMS.toEpochDay(2027, 11, 31);
  const allowedDoublePatterns = new Set(['ter-qua', 'qua-qui', 'sab-dom']);

  for (const scale of EMS.SCALE_ORDER) {
    let seenFirstOff = false;
    let consecutiveWork = 0;
    for (let e = startEpoch; e <= endEpoch; e += 1) {
      const info = EMS.fromEpochDay(e);
      const status = EMS.getScaleDayStatus(info.year, info.month, info.day, scale);

      if (status.isOff) {
        seenFirstOff = true;
        consecutiveWork = 0;
        if (status.kind === 'double') {
          assert.ok(
            allowedDoublePatterns.has(status.pattern),
            `Invalid double pattern ${status.pattern} on ${info.year}-${info.month + 1}-${info.day} for ${scale}`
          );
          assert.ok(status.position === 'first' || status.position === 'second');
          // No 3 consecutive days off
          const prevOff = EMS.getOffScales(info.year, info.month, info.day - 1).includes(scale);
          const nextOff = EMS.getOffScales(info.year, info.month, info.day + 1).includes(scale);
          assert.ok(!(prevOff && nextOff), `3+ consecutive days off detected for ${scale}`);
        } else {
          assert.equal(status.kind, 'single');
          assert.ok(
            info.dow === 1 || info.dow === 5,
            `Individual off on unexpected weekday ${info.dow} for ${scale}`
          );
        }
      } else {
        assert.equal(status.kind, 'work');
        consecutiveWork += 1;
        assert.ok(status.workDayNumber >= 1 && status.workDayNumber <= 4);
        if (seenFirstOff) {
          assert.equal(
            status.workDayNumber,
            consecutiveWork,
            `Expected workDayNumber ${consecutiveWork} on ${info.year}-${info.month + 1}-${info.day} for ${scale}`
          );
        }
      }
    }
  }
});

test('Month-boundary double offs are linked accurately across months', () => {
  // Mar 31 (Wed) & Apr 1 (Thu) 2027 -> Escala C (qua-qui)
  const mar31 = EMS.getScaleDayStatus(2027, 2, 31, 'C');
  const apr01 = EMS.getScaleDayStatus(2027, 3, 1, 'C');
  assert.equal(mar31.kind, 'double');
  assert.equal(mar31.pattern, 'qua-qui');
  assert.equal(mar31.position, 'first');
  assert.deepEqual({ month: mar31.partnerDate.month, day: mar31.partnerDate.day }, { month: 3, day: 1 });
  assert.equal(apr01.kind, 'double');
  assert.equal(apr01.pattern, 'qua-qui');
  assert.equal(apr01.position, 'second');

  // Jun 30 (Wed) & Jul 1 (Thu) 2027 -> Escala D (qua-qui)
  const jun30 = EMS.getScaleDayStatus(2027, 5, 30, 'D');
  const jul01 = EMS.getScaleDayStatus(2027, 6, 1, 'D');
  assert.equal(jun30.kind, 'double');
  assert.equal(jun30.pattern, 'qua-qui');
  assert.equal(jun30.position, 'first');
  assert.equal(jul01.kind, 'double');
  assert.equal(jul01.position, 'second');

  // Jul 31 (Sat) & Aug 1 (Sun) 2027 -> Escala B (sab-dom)
  const jul31 = EMS.getScaleDayStatus(2027, 6, 31, 'B');
  const aug01 = EMS.getScaleDayStatus(2027, 7, 1, 'B');
  assert.equal(jul31.kind, 'double');
  assert.equal(jul31.pattern, 'sab-dom');
  assert.equal(jul31.position, 'first');
  assert.deepEqual({ month: jul31.partnerDate.month, day: jul31.partnerDate.day }, { month: 7, day: 1 });
  assert.equal(aug01.kind, 'double');
  assert.equal(aug01.pattern, 'sab-dom');
  assert.equal(aug01.position, 'second');
});

test('All 12 month grids strictly start on Sunday (0) and end on Saturday (6)', () => {
  for (let m = 0; m < 12; m += 1) {
    const weeks = EMS.getMonthGrid(2027, m);
    assert.ok(weeks.length >= 4 && weeks.length <= 6);
    for (const week of weeks) {
      assert.equal(week.length, 7);
      for (let col = 0; col < 7; col += 1) {
        assert.equal(week[col].dow, col, `Month ${m} col ${col} had dow ${week[col].dow}`);
      }
    }
  }
});

test('Brazilian 2027 national holidays and pontos facultativos are complete and accurate', () => {
  const all = EMS.getHolidaysForYear(2027);
  assert.equal(all.length, 13);

  const nacionais = all.filter((h) => h.type === 'nacional');
  const facultativos = all.filter((h) => h.type === 'facultativo');
  assert.equal(nacionais.length, 10);
  assert.equal(facultativos.length, 3);

  // Verify chronological sorting
  for (let i = 1; i < all.length; i += 1) {
    assert.ok(all[i - 1].dateKey < all[i].dateKey);
  }

  // Verify exact weekdays of fixed & movable 2027 holidays (0=Dom .. 6=Sáb)
  assert.equal(EMS.getHolidayInfo(2027, 0, 1).dow, 5);   // 01/01 Sex - Confraternização Universal
  assert.equal(EMS.getHolidayInfo(2027, 1, 8).dow, 1);   // 08/02 Seg - Carnaval
  assert.equal(EMS.getHolidayInfo(2027, 1, 9).dow, 2);   // 09/02 Ter - Carnaval
  assert.equal(EMS.getHolidayInfo(2027, 2, 26).dow, 5);  // 26/03 Sex - Sexta-feira Santa
  assert.equal(EMS.getHolidayInfo(2027, 4, 27).dow, 4);  // 27/05 Qui - Corpus Christi
  assert.equal(EMS.getHolidayInfo(2027, 10, 20).dow, 6); // 20/11 Sáb - Consciência Negra
  assert.equal(EMS.getHolidayInfo(2027, 11, 25).dow, 6); // 25/12 Sáb - Natal

  // November 2027 has 3 national holidays
  const novHolidays = EMS.getHolidaysForMonth(2027, 10);
  assert.equal(novHolidays.length, 3);
  assert.deepEqual(
    novHolidays.map((h) => h.day),
    [2, 15, 20]
  );

  // Backward-compatible string helper
  assert.equal(EMS.getHoliday(2027, 3, 21), 'Tiradentes');
  assert.equal(EMS.getHoliday(2027, 3, 22), null);

  // Every built-in holiday has mobileShort <= 7 chars
  for (const h of all) {
    assert.ok(h.mobileShort && h.mobileShort.length <= 7, `mobileShort too long for ${h.name}`);
  }
});

test('Multi-year dynamic Brazilian holidays work for 2026 and leap-year 2028', () => {
  // 2026: Easter Apr 5 -> Good Friday Apr 3, Corpus Christi Jun 4, Carnaval Feb 16-17
  const h2026 = EMS.getHolidaysForYear(2026);
  assert.equal(h2026.length, 13);
  assert.equal(EMS.getHolidayInfo(2026, 1, 16).name, 'Carnaval (Segunda-feira)');
  assert.equal(EMS.getHolidayInfo(2026, 1, 17).name, 'Carnaval (Terça-feira)');
  assert.equal(EMS.getHolidayInfo(2026, 3, 3).name, 'Sexta-feira Santa (Paixão de Cristo)');
  assert.equal(EMS.getHolidayInfo(2026, 5, 4).name, 'Corpus Christi');

  // 2028 (leap year): Easter Apr 16 -> Carnaval Feb 28 & Feb 29
  const h2028 = EMS.getHolidaysForYear(2028);
  assert.equal(h2028.length, 13);
  assert.equal(EMS.getHolidayInfo(2028, 1, 28).name, 'Carnaval (Segunda-feira)');
  assert.equal(EMS.getHolidayInfo(2028, 1, 29).name, 'Carnaval (Terça-feira)');
  assert.equal(EMS.getHolidayInfo(2028, 3, 14).name, 'Sexta-feira Santa (Paixão de Cristo)');
  assert.equal(EMS.getHolidayInfo(2028, 5, 15).name, 'Corpus Christi');
});

test('Regional SP/Hortolândia preset and custom holidays merge cleanly', () => {
  const opts = {
    includeSpHortolandia: true,
    customHolidays: [
      { id: 'c1', dateKey: '2027-08-15', name: 'Aniversário da Planta' },
      { id: 'bad', dateKey: '2027-08-16', name: '' }
    ]
  };

  const may19 = EMS.getHolidayInfo(2027, 4, 19, opts);
  assert.equal(may19.type, 'municipal');
  assert.match(may19.name, /Hortolândia/);

  const jul09 = EMS.getHolidayInfo(2027, 6, 9, opts);
  assert.equal(jul09.type, 'estadual');
  assert.match(jul09.name, /Revolução Constitucionalista/);

  const aug15 = EMS.getHolidayInfo(2027, 7, 15, opts);
  assert.equal(aug15.type, 'local');
  assert.equal(aug15.name, 'Aniversário da Planta');

  assert.equal(EMS.getHolidayInfo(2027, 7, 16, opts), null);
  assert.equal(EMS.getHolidaysForYear(2027, opts).length, 16);
});

test('generateICS produces valid RFC 5545 calendar with double-off spans and personal notes', () => {
  const ics = EMS.generateICS(2027, 'B', {
    holidayOptions: { includeSpHortolandia: true },
    personalNotes: {
      '2027-07-10': { tag: 'ferias', text: 'Viagem em família, praia' }
    }
  });

  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n'));
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
  assert.ok(ics.includes('VERSION:2.0\r\n'));
  // Escala B has 104 off days in 2027 -> check Jan 5-6 double off merges into 2-day event without duplicate Jan 6
  assert.ok(ics.includes('DTSTART;VALUE=DATE:20270105\r\nDTEND;VALUE=DATE:20270107\r\n'));
  assert.ok(!ics.includes('DTSTART;VALUE=DATE:20270106\r\n'));
  assert.ok(ics.includes('Folga Dupla EMS (Escala B) - Terça + Quarta'));
  // Jan 11 individual off -> 1-day event
  assert.ok(ics.includes('DTSTART;VALUE=DATE:20270111\r\nDTEND;VALUE=DATE:20270112\r\n'));
  // Personal note included with escaped comma
  assert.ok(ics.includes('SUMMARY:EMS [FERIAS]: Viagem em família\\, praia\r\n'));
  // Exact merged event count: 39 double-off pairs + 26 single offs + 1 personal note = 66 VEVENTs
  const eventCount = (ics.match(/BEGIN:VEVENT\r\n/g) || []).length;
  assert.equal(eventCount, 66);
});

test('Dynamic scale color palette always assigns #92E6F7 to myScale and 1 unique color per scale', () => {
  const expectedPalette = ['#2DC3FA', '#92E6F7', '#D4AAFA', '#F09294'];
  const wednesdayPairs = EMS.CYCLE_28.filter((scales) => scales.length === 2);

  for (const myScale of EMS.SCALE_ORDER) {
    const palette = EMS.getScalePalette(myScale);
    assert.equal(palette[myScale].color, '#92E6F7');

    const colors = EMS.SCALE_ORDER.map((s) => palette[s].color);
    assert.equal(new Set(colors).size, 4);
    assert.deepEqual([...colors].sort(), expectedPalette);

    for (const s of EMS.SCALE_ORDER) {
      assert.equal(palette[s].textOnColor, '#0F172A');
    }

    for (const [s1, s2] of wednesdayPairs) {
      const pairColors = [palette[s1].color, palette[s2].color].sort();
      assert.notDeepEqual(
        pairColors,
        ['#2DC3FA', '#92E6F7'],
        `Wednesday pair ${s1}+${s2} should not combine #92E6F7 and #2DC3FA when myScale=${myScale}`
      );
    }
  }

  assert.deepEqual(EMS.SCALES, EMS.getScalePalette('B'));
  assert.deepEqual(EMS.getScalePalette('INVALID'), EMS.getScalePalette('B'));
  assert.deepEqual(EMS.getScalePalette(), EMS.getScalePalette('B'));
});

test('generateICS handles Jan 1 second-day double off without spilling into Jan 2 (2026 Escala B)', () => {
  const jan1 = EMS.getScaleDayStatus(2026, 0, 1, 'B');
  const jan2 = EMS.getScaleDayStatus(2026, 0, 2, 'B');
  assert.equal(jan1.isOff, true);
  assert.equal(jan1.kind, 'double');
  assert.equal(jan1.position, 'second');
  assert.equal(jan2.isOff, false);

  const ics = EMS.generateICS(2026, 'B');
  assert.ok(ics.includes('DTSTART;VALUE=DATE:20260101\r\nDTEND;VALUE=DATE:20260102\r\n'));
  assert.ok(!ics.includes('DTSTART;VALUE=DATE:20260101\r\nDTEND;VALUE=DATE:20260103\r\n'));
  assert.ok(ics.includes('2º dia (Quarta + Quinta)'));
});

test('Custom holidays merge cleanly with built-in and other custom holidays without silent override', () => {
  const opts = {
    includeSpHortolandia: true,
    customHolidays: [
      { id: 'c-tiradentes', dateKey: '2027-04-21', name: 'Folga Coletiva EMS' },
      { id: 'c-aug1', dateKey: '2027-08-15', name: 'Aniversário da Planta' },
      { id: 'c-aug2', dateKey: '2027-08-15', name: 'Confraternização Interna' }
    ]
  };

  const apr21 = EMS.getHolidayInfo(2027, 3, 21, opts);
  assert.equal(apr21.type, 'nacional');
  assert.equal(apr21.hasCustom, true);
  assert.match(apr21.name, /Tiradentes/);
  assert.match(apr21.name, /Folga Coletiva EMS/);
  assert.ok(apr21.mobileShort.length <= 7);

  const aug15 = EMS.getHolidayInfo(2027, 7, 15, opts);
  assert.equal(aug15.type, 'local');
  assert.equal(aug15.hasCustom, true);
  assert.match(aug15.name, /Aniversário da Planta/);
  assert.match(aug15.name, /Confraternização Interna/);
});

test('formatMonthShareText and formatDayShareText generate clean WhatsApp-ready summaries', () => {
  const monthText = EMS.formatMonthShareText(2027, 0, 'B', {});
  assert.match(monthText, /Escala B \(EMS\) — Janeiro 2027/);
  assert.match(monthText, /Total: 8 folgas/);
  assert.match(monthText, /Dupla: Ter 05\/01 \+ Qua 06\/01/);

  const dayText = EMS.formatDayShareText(2027, 0, 1, 'C', {}, { tag: 'ferias', text: 'Viagem' });
  assert.match(dayText, /01\/01\/2027 — Escala C:/);
  assert.match(dayText, /Feriado: Confraternização Universal/);
  assert.match(dayText, /Anotação: FERIAS — Viagem/);
});
