(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.EMSSchedule = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var MS_PER_DAY = 86400000;
  var ANCHOR_EPOCH_DAY = Math.floor(Date.UTC(2027, 0, 4) / MS_PER_DAY); // Monday, Jan 4, 2027

  // 28-day continuous rotation cycle starting Monday (index 0) -> Sunday (index 6)
  var CYCLE_28 = [
    // Semana 1 (Mon - Sun)
    ['A'], ['B'], ['B', 'C'], ['C'], ['D'], ['A'], ['A'],
    // Semana 2 (Mon - Sun)
    ['B'], ['C'], ['C', 'D'], ['D'], ['A'], ['B'], ['B'],
    // Semana 3 (Mon - Sun)
    ['C'], ['D'], ['D', 'A'], ['A'], ['B'], ['C'], ['C'],
    // Semana 4 (Mon - Sun)
    ['D'], ['A'], ['A', 'B'], ['B'], ['C'], ['D'], ['D']
  ];

  var SCALE_ORDER = ['A', 'B', 'C', 'D'];

  var SCALES = {
    A: {
      id: 'A',
      name: 'Escala A',
      color: '#F09294',
      colorLight: '#FDECEC',
      colorDark: '#9F1239',
      textOnColor: '#0F172A'
    },
    B: {
      id: 'B',
      name: 'Escala B',
      color: '#92E6F7',
      colorLight: '#E6FAFE',
      colorDark: '#0E5A6D',
      textOnColor: '#0F172A'
    },
    C: {
      id: 'C',
      name: 'Escala C',
      color: '#D4AAFA',
      colorLight: '#F6EEFE',
      colorDark: '#6B21A8',
      textOnColor: '#0F172A'
    },
    D: {
      id: 'D',
      name: 'Escala D',
      color: '#2DC3FA',
      colorLight: '#E0F6FE',
      colorDark: '#075985',
      textOnColor: '#0F172A'
    }
  };

  var SCALE_COLOR_SLOTS = [
    SCALES.B,
    SCALES.C,
    SCALES.D,
    SCALES.A
  ];

  function getScalePalette() {
    var palette = {};
    for (var i = 0; i < SCALE_ORDER.length; i += 1) {
      var scaleId = SCALE_ORDER[i];
      var src = SCALES[scaleId];
      palette[scaleId] = {
        id: src.id,
        name: src.name,
        color: src.color,
        colorLight: src.colorLight,
        colorDark: src.colorDark,
        textOnColor: src.textOnColor
      };
    }
    return palette;
  }

  var MONTH_NAMES = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
  ];

  var MONTH_SHORT = [
    'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun',
    'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'
  ];

  var WEEKDAY_NAMES = [
    'Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira',
    'Quinta-feira', 'Sexta-feira', 'Sábado'
  ];

  var WEEKDAY_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  var WEEKDAY_INITIAL = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function formatDateKey(year, monthIndex, day) {
    return year + '-' + pad2(monthIndex + 1) + '-' + pad2(day);
  }

  function toEpochDay(year, monthIndex, day) {
    return Math.floor(Date.UTC(year, monthIndex, day) / MS_PER_DAY);
  }

  function fromEpochDay(epochDay) {
    var d = new Date(epochDay * MS_PER_DAY);
    return {
      year: d.getUTCFullYear(),
      month: d.getUTCMonth(),
      day: d.getUTCDate(),
      dow: d.getUTCDay()
    };
  }

  function getEasterEpochDay(year) {
    var a = year % 19;
    var b = Math.floor(year / 100);
    var c = year % 100;
    var d = Math.floor(b / 4);
    var e = b % 4;
    var f = Math.floor((b + 8) / 25);
    var g = Math.floor((b - f + 1) / 3);
    var h = (19 * a + b - d - g + 15) % 30;
    var i = Math.floor(c / 4);
    var k = c % 4;
    var l = (32 + 2 * e + 2 * i - h - k) % 7;
    var m = Math.floor((a + 11 * h + 22 * l) / 451);
    var month = Math.floor((h + l - 7 * m + 114) / 31);
    var day = ((h + l - 7 * m + 114) % 31) + 1;
    return toEpochDay(year, month - 1, day);
  }

  var builtInYearHolidayCache = {};

  function getBuiltInYearHolidaysMap(year) {
    if (builtInYearHolidayCache[year]) {
      return builtInYearHolidayCache[year];
    }

    var map = {};
    var easterEpoch = getEasterEpochDay(year);
    var carnavalMon = fromEpochDay(easterEpoch - 48);
    var carnavalTue = fromEpochDay(easterEpoch - 47);
    var goodFriday = fromEpochDay(easterEpoch - 2);
    var corpusChristi = fromEpochDay(easterEpoch + 60);

    function put(m, d, entry) {
      map[formatDateKey(year, m, d)] = entry;
    }

    put(0, 1, { name: 'Confraternização Universal', shortName: 'Ano Novo', mobileShort: 'Ano N.', type: 'nacional' });
    put(carnavalMon.month, carnavalMon.day, { name: 'Carnaval (Segunda-feira)', shortName: 'Carnaval', mobileShort: 'Carn.', type: 'facultativo' });
    put(carnavalTue.month, carnavalTue.day, { name: 'Carnaval (Terça-feira)', shortName: 'Carnaval', mobileShort: 'Carn.', type: 'facultativo' });
    put(goodFriday.month, goodFriday.day, { name: 'Sexta-feira Santa (Paixão de Cristo)', shortName: 'Sexta Santa', mobileShort: '6ª St.', type: 'nacional' });
    put(3, 21, { name: 'Tiradentes', shortName: 'Tiradentes', mobileShort: 'Tirad.', type: 'nacional' });
    put(4, 1, { name: 'Dia do Trabalho', shortName: 'Trabalho', mobileShort: 'Trab.', type: 'nacional' });
    put(corpusChristi.month, corpusChristi.day, { name: 'Corpus Christi', shortName: 'Corpus Christi', mobileShort: 'C.Chr.', type: 'facultativo' });
    put(8, 7, { name: 'Independência do Brasil', shortName: 'Independência', mobileShort: 'Indep.', type: 'nacional' });
    put(9, 12, { name: 'Nossa Senhora Aparecida', shortName: 'Aparecida', mobileShort: 'Apar.', type: 'nacional' });
    put(10, 2, { name: 'Finados', shortName: 'Finados', mobileShort: 'Finad.', type: 'nacional' });
    put(10, 15, { name: 'Proclamação da República', shortName: 'República', mobileShort: 'Repúb.', type: 'nacional' });
    put(10, 20, { name: 'Dia da Consciência Negra', shortName: 'Consc. Negra', mobileShort: 'Consc.', type: 'nacional' });
    put(11, 25, { name: 'Natal', shortName: 'Natal', mobileShort: 'Natal', type: 'nacional' });

    builtInYearHolidayCache[year] = map;
    return map;
  }

  var HOLIDAYS_2027 = getBuiltInYearHolidaysMap(2027);

  function getCycleIndexFromEpoch(epochDay) {
    var diff = epochDay - ANCHOR_EPOCH_DAY;
    return ((diff % 28) + 28) % 28;
  }

  function getOffScalesByEpoch(epochDay) {
    return CYCLE_28[getCycleIndexFromEpoch(epochDay)].slice();
  }

  /**
   * Returns an array of scale letters off on the given date (0-indexed month).
   */
  function getOffScales(year, monthIndex, day) {
    return getOffScalesByEpoch(toEpochDay(year, monthIndex, day));
  }

  function resolveHolidayEntry(year, dateKey, holidayOptions) {
    var opts = holidayOptions || {};
    var builtIn = getBuiltInYearHolidaysMap(year);
    var baseEntry = null;

    if (builtIn[dateKey]) {
      baseEntry = builtIn[dateKey];
    } else if (opts.includeSpHortolandia) {
      if (dateKey === year + '-05-19') {
        baseEntry = {
          name: 'Aniversário de Hortolândia (SP)',
          shortName: 'Hortolândia',
          mobileShort: 'Hort.',
          type: 'municipal'
        };
      } else if (dateKey === year + '-07-09') {
        baseEntry = {
          name: 'Revolução Constitucionalista (SP)',
          shortName: 'Rev. 1932 SP',
          mobileShort: 'Rev.SP',
          type: 'estadual'
        };
      }
    }

    var customMatches = [];
    if (opts.customHolidays && opts.customHolidays.length) {
      for (var i = 0; i < opts.customHolidays.length; i += 1) {
        var ch = opts.customHolidays[i];
        if (ch && ch.dateKey === dateKey && ch.name) {
          var cleanName = String(ch.name).trim();
          if (!cleanName) continue;
          customMatches.push({
            id: ch.id || dateKey,
            name: cleanName
          });
        }
      }
    }

    if (!baseEntry && !customMatches.length) {
      return null;
    }

    if (!baseEntry) {
      var primary = customMatches[0];
      var allNames = [];
      var extraNames = [];
      for (var j = 0; j < customMatches.length; j += 1) {
        allNames.push(customMatches[j].name);
        if (j > 0) extraNames.push(customMatches[j].name);
      }
      var baseShort = primary.name.length > 14 ? primary.name.slice(0, 13) + '…' : primary.name;
      return {
        name: allNames.join(' + '),
        shortName: customMatches.length > 1 ? baseShort + ' +' + (customMatches.length - 1) : baseShort,
        mobileShort: primary.name.length > 6 ? primary.name.slice(0, 6) : primary.name,
        type: 'local',
        customId: primary.id,
        hasCustom: true,
        extraNames: extraNames
      };
    }

    if (!customMatches.length) {
      return baseEntry;
    }

    var customNames = [];
    for (var k = 0; k < customMatches.length; k += 1) {
      customNames.push(customMatches[k].name);
    }

    return {
      name: baseEntry.name + ' + ' + customNames.join(' + '),
      shortName: baseEntry.shortName + ' +' + customMatches.length,
      mobileShort: baseEntry.mobileShort,
      type: baseEntry.type,
      customId: customMatches[0].id,
      hasCustom: true,
      extraNames: customNames
    };
  }

  function getHolidayInfo(year, monthIndex, day, holidayOptions) {
    var dateKey = formatDateKey(year, monthIndex, day);
    var entry = resolveHolidayEntry(year, dateKey, holidayOptions);
    if (!entry) return null;
    var dow = fromEpochDay(toEpochDay(year, monthIndex, day)).dow;
    return {
      dateKey: dateKey,
      year: year,
      month: monthIndex,
      day: day,
      dow: dow,
      name: entry.name,
      shortName: entry.shortName,
      mobileShort: entry.mobileShort,
      type: entry.type,
      customId: entry.customId || null,
      hasCustom: Boolean(entry.hasCustom),
      extraNames: entry.extraNames ? entry.extraNames.slice() : []
    };
  }

  function getHoliday(year, monthIndex, day, holidayOptions) {
    var info = getHolidayInfo(year, monthIndex, day, holidayOptions);
    return info ? info.name : null;
  }

  function getHolidaysForMonth(year, monthIndex, holidayOptions) {
    var daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
    var list = [];
    for (var day = 1; day <= daysInMonth; day += 1) {
      var info = getHolidayInfo(year, monthIndex, day, holidayOptions);
      if (info) {
        info.offScales = getOffScales(year, monthIndex, day);
        list.push(info);
      }
    }
    return list;
  }

  function getHolidaysForYear(year, holidayOptions) {
    var list = [];
    for (var m = 0; m < 12; m += 1) {
      var monthHolidays = getHolidaysForMonth(year, m, holidayOptions);
      for (var i = 0; i < monthHolidays.length; i += 1) {
        list.push(monthHolidays[i]);
      }
    }
    return list;
  }

  function getPatternInfo(dowFirst) {
    if (dowFirst === 2) {
      return { pattern: 'ter-qua', patternLabel: 'Terça + Quarta' };
    }
    if (dowFirst === 3) {
      return { pattern: 'qua-qui', patternLabel: 'Quarta + Quinta' };
    }
    if (dowFirst === 6) {
      return { pattern: 'sab-dom', patternLabel: 'Sábado + Domingo' };
    }
    return { pattern: null, patternLabel: null };
  }

  function findNextOff(epochDay, scale) {
    var startOffset = 1;
    while (startOffset <= 28) {
      var candidate = epochDay + startOffset;
      var off = getOffScalesByEpoch(candidate);
      if (off.indexOf(scale) !== -1) {
        var nextOff = getOffScalesByEpoch(candidate + 1);
        var isDouble = nextOff.indexOf(scale) !== -1;
        var startDate = fromEpochDay(candidate);
        var endDate = isDouble ? fromEpochDay(candidate + 1) : startDate;
        var patternInfo = isDouble
          ? getPatternInfo(startDate.dow)
          : { pattern: 'individual', patternLabel: WEEKDAY_NAMES[startDate.dow] };
        return {
          start: startDate,
          end: endDate,
          kind: isDouble ? 'double' : 'single',
          pattern: patternInfo.pattern,
          patternLabel: patternInfo.patternLabel,
          daysUntil: startOffset
        };
      }
      startOffset += 1;
    }
    return null;
  }

  /**
   * Returns full didactic status of a specific scale on a specific date.
   */
  function getScaleDayStatus(year, monthIndex, day, scale) {
    var epochDay = toEpochDay(year, monthIndex, day);
    var dateInfo = fromEpochDay(epochDay);
    var offToday = getOffScalesByEpoch(epochDay);
    var isOff = offToday.indexOf(scale) !== -1;

    if (isOff) {
      var offPrev = getOffScalesByEpoch(epochDay - 1).indexOf(scale) !== -1;
      var offNext = getOffScalesByEpoch(epochDay + 1).indexOf(scale) !== -1;

      if (offPrev || offNext) {
        var position = offNext ? 'first' : 'second';
        var partnerEpoch = offNext ? epochDay + 1 : epochDay - 1;
        var partnerDate = fromEpochDay(partnerEpoch);
        var firstDow = position === 'first' ? dateInfo.dow : partnerDate.dow;
        var pInfo = getPatternInfo(firstDow);

        return {
          isOff: true,
          kind: 'double',
          pattern: pInfo.pattern,
          patternLabel: pInfo.patternLabel,
          position: position,
          partnerDate: partnerDate,
          workDayNumber: null,
          nextOff: findNextOff(epochDay, scale)
        };
      }

      return {
        isOff: true,
        kind: 'single',
        pattern: 'individual',
        patternLabel: 'Folga Individual (' + WEEKDAY_NAMES[dateInfo.dow] + ')',
        position: null,
        partnerDate: null,
        workDayNumber: null,
        nextOff: findNextOff(epochDay, scale)
      };
    }

    // Working day: count backwards to find which consecutive workday (1..4) this is
    var workDayNumber = 1;
    while (workDayNumber <= 4) {
      if (getOffScalesByEpoch(epochDay - workDayNumber).indexOf(scale) !== -1) {
        break;
      }
      workDayNumber += 1;
    }

    return {
      isOff: false,
      kind: 'work',
      pattern: null,
      patternLabel: null,
      position: null,
      partnerDate: null,
      workDayNumber: workDayNumber,
      nextOff: findNextOff(epochDay, scale)
    };
  }

  /**
   * Builds a Sunday-first (0=Dom .. 6=Sáb) matrix of week rows for the given month.
   */
  function getMonthGrid(year, monthIndex, holidayOptions) {
    var firstEpoch = toEpochDay(year, monthIndex, 1);
    var firstDow = fromEpochDay(firstEpoch).dow; // 0=Dom .. 6=Sáb
    var daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
    var lastEpoch = firstEpoch + daysInMonth - 1;
    var lastDow = fromEpochDay(lastEpoch).dow;

    var gridStartEpoch = firstEpoch - firstDow;
    var gridEndEpoch = lastEpoch + (6 - lastDow);

    var weeks = [];
    var currentWeek = [];

    for (var e = gridStartEpoch; e <= gridEndEpoch; e += 1) {
      var info = fromEpochDay(e);
      var offScales = getOffScalesByEpoch(e);
      var holidayInfo = getHolidayInfo(info.year, info.month, info.day, holidayOptions);
      currentWeek.push({
        year: info.year,
        month: info.month,
        day: info.day,
        dow: info.dow,
        epochDay: e,
        dateKey: formatDateKey(info.year, info.month, info.day),
        inCurrentMonth: info.year === year && info.month === monthIndex,
        offScales: offScales,
        holiday: holidayInfo ? holidayInfo.name : null,
        holidayInfo: holidayInfo
      });

      if (currentWeek.length === 7) {
        weeks.push(currentWeek);
        currentWeek = [];
      }
    }

    return weeks;
  }

  /**
   * Computes counts and categorized off-days for a given month.
   */
  function getMonthStats(year, monthIndex) {
    var daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
    var counts = { A: 0, B: 0, C: 0, D: 0 };
    var details = {
      A: { total: 0, doubleDays: 0, singleDays: 0, items: [] },
      B: { total: 0, doubleDays: 0, singleDays: 0, items: [] },
      C: { total: 0, doubleDays: 0, singleDays: 0, items: [] },
      D: { total: 0, doubleDays: 0, singleDays: 0, items: [] }
    };

    var seenDoubleKeys = { A: {}, B: {}, C: {}, D: {} };

    for (var day = 1; day <= daysInMonth; day += 1) {
      var off = getOffScales(year, monthIndex, day);
      for (var i = 0; i < off.length; i += 1) {
        var scale = off[i];
        counts[scale] += 1;
        details[scale].total += 1;

        var status = getScaleDayStatus(year, monthIndex, day, scale);
        if (status.kind === 'double') {
          details[scale].doubleDays += 1;
          var d1 = status.position === 'first' ? { year: year, month: monthIndex, day: day } : status.partnerDate;
          var d2 = status.position === 'first' ? status.partnerDate : { year: year, month: monthIndex, day: day };
          var pairKey = formatDateKey(d1.year, d1.month, d1.day);
          if (!seenDoubleKeys[scale][pairKey]) {
            seenDoubleKeys[scale][pairKey] = true;
            details[scale].items.push({
              kind: 'double',
              pattern: status.pattern,
              patternLabel: status.patternLabel,
              start: d1,
              end: d2
            });
          }
        } else {
          details[scale].singleDays += 1;
          details[scale].items.push({
            kind: 'single',
            pattern: 'individual',
            patternLabel: WEEKDAY_NAMES[fromEpochDay(toEpochDay(year, monthIndex, day)).dow],
            start: { year: year, month: monthIndex, day: day },
            end: { year: year, month: monthIndex, day: day }
          });
        }
      }
    }

    var total = counts.A + counts.B + counts.C + counts.D;
    return {
      year: year,
      month: monthIndex,
      monthName: MONTH_NAMES[monthIndex],
      counts: counts,
      total: total,
      details: details
    };
  }

  /**
   * Computes all 12 months and annual totals for a given year.
   */
  function getYearStats(year) {
    var months = [];
    var totals = { A: 0, B: 0, C: 0, D: 0 };
    var grandTotal = 0;

    for (var m = 0; m < 12; m += 1) {
      var ms = getMonthStats(year, m);
      months.push(ms);
      for (var i = 0; i < SCALE_ORDER.length; i += 1) {
        var s = SCALE_ORDER[i];
        totals[s] += ms.counts[s];
      }
      grandTotal += ms.total;
    }

    return {
      year: year,
      months: months,
      totals: totals,
      grandTotal: grandTotal
    };
  }

  /**
   * Lists all Sábado + Domingo double-off weekends in the given year for a scale.
   */
  function getWeekendOffs(year, scale) {
    var startEpoch = toEpochDay(year, 0, 1);
    var endEpoch = toEpochDay(year, 11, 31);
    var weekends = [];

    for (var e = startEpoch; e <= endEpoch; e += 1) {
      var info = fromEpochDay(e);
      if (info.dow === 6) {
        var offSat = getOffScalesByEpoch(e).indexOf(scale) !== -1;
        var offSun = getOffScalesByEpoch(e + 1).indexOf(scale) !== -1;
        if (offSat && offSun) {
          var sunInfo = fromEpochDay(e + 1);
          weekends.push({
            saturday: info,
            sunday: sunInfo,
            crossesMonth: info.month !== sunInfo.month
          });
        }
      }
    }

    return weekends;
  }

  /**
   * Returns the structured 4-week (28-day) cycle table for didactic display.
   */
  function getCycleWeeks() {
    var weeks = [];
    for (var w = 0; w < 4; w += 1) {
      var days = [];
      for (var d = 0; d < 7; d += 1) {
        var idx = w * 7 + d;
        days.push({
          cycleIndex: idx,
          scales: CYCLE_28[idx].slice()
        });
      }
      weeks.push({
        weekNumber: w + 1,
        days: days
      });
    }
    return weeks;
  }

  function formatIcsDate(dateObj) {
    return String(dateObj.year) + pad2(dateObj.month + 1) + pad2(dateObj.day);
  }

  function escapeIcsText(str) {
    return String(str || '')
      .replace(/\\/g, '\\\\')
      .replace(/\r?\n/g, '\\n')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,');
  }

  /**
   * Generates an RFC 5545 .ics calendar containing all off-days (and optional personal notes)
   * for the given year and scale.
   */
  function generateICS(year, scale, options) {
    var opts = options || {};
    var holidayOptions = opts.holidayOptions || {};
    var personalNotes = opts.personalNotes || {};

    var lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Escalas EMS//Calendario//PT',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'X-WR-CALNAME:' + escapeIcsText('Escala ' + scale + ' EMS ' + year)
    ];

    var startEpoch = toEpochDay(year, 0, 1);
    var endEpoch = toEpochDay(year, 11, 31);

    for (var e = startEpoch; e <= endEpoch; e += 1) {
      var info = fromEpochDay(e);
      var status = getScaleDayStatus(info.year, info.month, info.day, scale);
      if (!status.isOff) continue;
      if (status.kind === 'double' && status.position === 'second' && status.partnerDate.year === year) {
        continue;
      }

      var isPartialYearStartDouble = status.kind === 'double' && status.position === 'second';
      var durationDays = (status.kind === 'double' && !isPartialYearStartDouble) ? 2 : 1;
      var endInfo = fromEpochDay(e + durationDays);
      var summary = status.kind === 'double'
        ? (isPartialYearStartDouble
          ? 'Folga Dupla EMS (Escala ' + scale + ') - 2º dia (' + status.patternLabel + ')'
          : 'Folga Dupla EMS (Escala ' + scale + ') - ' + status.patternLabel)
        : 'Folga Individual EMS (Escala ' + scale + ')';

      var descParts = ['Escala ' + scale + ' da EMS.'];
      for (var offset = 0; offset < durationDays; offset += 1) {
        var dInfo = fromEpochDay(e + offset);
        var hInfo = getHolidayInfo(dInfo.year, dInfo.month, dInfo.day, holidayOptions);
        if (hInfo) {
          descParts.push('Feriado em ' + pad2(dInfo.day) + '/' + pad2(dInfo.month + 1) + ': ' + hInfo.name);
        }
      }

      lines.push('BEGIN:VEVENT');
      lines.push('UID:ems-' + scale.toLowerCase() + '-' + formatIcsDate(info) + '@escalas-ems');
      lines.push('DTSTAMP:' + year + '0101T000000Z');
      lines.push('DTSTART;VALUE=DATE:' + formatIcsDate(info));
      lines.push('DTEND;VALUE=DATE:' + formatIcsDate(endInfo));
      lines.push('SUMMARY:' + escapeIcsText(summary));
      lines.push('DESCRIPTION:' + escapeIcsText(descParts.join(' ')));
      lines.push('END:VEVENT');
    }

    var noteKeys = Object.keys(personalNotes).sort();
    for (var ni = 0; ni < noteKeys.length; ni += 1) {
      var key = noteKeys[ni];
      if (key.indexOf(year + '-') !== 0) continue;
      var note = personalNotes[key];
      if (!note || (!note.tag && !note.text)) continue;

      var parts = key.split('-');
      if (parts.length !== 3) continue;
      var ny = parseInt(parts[0], 10);
      var nm = parseInt(parts[1], 10) - 1;
      var nd = parseInt(parts[2], 10);
      var nEpoch = toEpochDay(ny, nm, nd);
      var nStart = fromEpochDay(nEpoch);
      var nEnd = fromEpochDay(nEpoch + 1);

      var tagLabel = note.tag ? String(note.tag).toUpperCase() : 'NOTA';
      var noteSummary = 'EMS [' + tagLabel + ']' + (note.text ? ': ' + note.text : '');

      lines.push('BEGIN:VEVENT');
      lines.push('UID:ems-note-' + formatIcsDate(nStart) + '@escalas-ems');
      lines.push('DTSTAMP:' + year + '0101T000000Z');
      lines.push('DTSTART;VALUE=DATE:' + formatIcsDate(nStart));
      lines.push('DTEND;VALUE=DATE:' + formatIcsDate(nEnd));
      lines.push('SUMMARY:' + escapeIcsText(noteSummary));
      if (note.text) {
        lines.push('DESCRIPTION:' + escapeIcsText(note.text));
      }
      lines.push('END:VEVENT');
    }

    lines.push('END:VCALENDAR');
    return lines.join('\r\n') + '\r\n';
  }

  function formatShortDateStr(dateObj) {
    return pad2(dateObj.day) + '/' + pad2(dateObj.month + 1);
  }

  /**
   * Formats a WhatsApp/plain-text monthly summary of off-days for a given scale.
   */
  function formatMonthShareText(year, monthIndex, scale, holidayOptions) {
    var stats = getMonthStats(year, monthIndex);
    var d = stats.details[scale];
    var doublePairs = 0;
    var itemLines = [];

    for (var i = 0; i < d.items.length; i += 1) {
      var item = d.items[i];
      if (item.kind === 'double') {
        doublePairs += 1;
        var startDow = WEEKDAY_SHORT[fromEpochDay(toEpochDay(item.start.year, item.start.month, item.start.day)).dow];
        var endDow = WEEKDAY_SHORT[fromEpochDay(toEpochDay(item.end.year, item.end.month, item.end.day)).dow];
        itemLines.push('• Dupla: ' + startDow + ' ' + formatShortDateStr(item.start) + ' + ' + endDow + ' ' + formatShortDateStr(item.end));
      } else {
        var singleDow = WEEKDAY_SHORT[fromEpochDay(toEpochDay(item.start.year, item.start.month, item.start.day)).dow];
        itemLines.push('• Individual: ' + singleDow + ' ' + formatShortDateStr(item.start));
      }
    }

    var lines = [
      'Escala ' + scale + ' (EMS) — ' + MONTH_NAMES[monthIndex] + ' ' + year,
      'Total: ' + d.total + ' folgas (' + doublePairs + ' duplas + ' + d.singleDays + ' individuais)',
      ''
    ];
    for (var j = 0; j < itemLines.length; j += 1) {
      lines.push(itemLines[j]);
    }

    var holidays = getHolidaysForMonth(year, monthIndex, holidayOptions);
    var offHolidays = [];
    for (var hIdx = 0; hIdx < holidays.length; hIdx += 1) {
      var h = holidays[hIdx];
      if (h.offScales.indexOf(scale) !== -1) {
        offHolidays.push('• ' + pad2(h.day) + '/' + pad2(h.month + 1) + ' — ' + h.name);
      }
    }
    if (offHolidays.length > 0) {
      lines.push('');
      lines.push('Feriados na sua folga:');
      for (var k = 0; k < offHolidays.length; k += 1) {
        lines.push(offHolidays[k]);
      }
    }

    return lines.join('\n');
  }

  /**
   * Formats a WhatsApp/plain-text single-day summary for a given scale.
   */
  function formatDayShareText(year, monthIndex, day, scale, holidayOptions, personalNote) {
    var dow = fromEpochDay(toEpochDay(year, monthIndex, day)).dow;
    var status = getScaleDayStatus(year, monthIndex, day, scale);
    var offScales = getOffScales(year, monthIndex, day);
    var hInfo = getHolidayInfo(year, monthIndex, day, holidayOptions);

    var statusText = status.isOff
      ? (status.kind === 'double'
        ? 'Folga Dupla (' + status.patternLabel + ')'
        : 'Folga Individual (' + WEEKDAY_NAMES[dow] + ')')
      : 'Trabalho (' + status.workDayNumber + '/4)';

    var lines = [
      WEEKDAY_NAMES[dow] + ', ' + pad2(day) + '/' + pad2(monthIndex + 1) + '/' + year + ' — Escala ' + scale + ': ' + statusText,
      'Folgas do dia (EMS): Escala ' + offScales.join(' e ')
    ];
    if (hInfo) {
      lines.push('Feriado: ' + hInfo.name);
    }
    if (personalNote && (personalNote.tag || personalNote.text)) {
      var noteParts = [];
      if (personalNote.tag) noteParts.push(String(personalNote.tag).toUpperCase());
      if (personalNote.text) noteParts.push(String(personalNote.text).trim());
      lines.push('Anotação: ' + noteParts.join(' — '));
    }
    return lines.join('\n');
  }

  return {
    SCALE_ORDER: SCALE_ORDER,
    SCALE_COLOR_SLOTS: SCALE_COLOR_SLOTS,
    SCALES: SCALES,
    getScalePalette: getScalePalette,
    MONTH_NAMES: MONTH_NAMES,
    MONTH_SHORT: MONTH_SHORT,
    WEEKDAY_NAMES: WEEKDAY_NAMES,
    WEEKDAY_SHORT: WEEKDAY_SHORT,
    WEEKDAY_INITIAL: WEEKDAY_INITIAL,
    HOLIDAYS_2027: HOLIDAYS_2027,
    CYCLE_28: CYCLE_28,
    formatDateKey: formatDateKey,
    toEpochDay: toEpochDay,
    fromEpochDay: fromEpochDay,
    getEasterEpochDay: getEasterEpochDay,
    getOffScales: getOffScales,
    getHoliday: getHoliday,
    getHolidayInfo: getHolidayInfo,
    getHolidaysForMonth: getHolidaysForMonth,
    getHolidaysForYear: getHolidaysForYear,
    getScaleDayStatus: getScaleDayStatus,
    getMonthGrid: getMonthGrid,
    getMonthStats: getMonthStats,
    getYearStats: getYearStats,
    getWeekendOffs: getWeekendOffs,
    getCycleWeeks: getCycleWeeks,
    generateICS: generateICS,
    formatMonthShareText: formatMonthShareText,
    formatDayShareText: formatDayShareText
  };
}));
