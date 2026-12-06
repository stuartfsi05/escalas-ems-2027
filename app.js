(function () {
  'use strict';

  var EMS = window.EMSSchedule;
  var MIN_YEAR = 2026;
  var MAX_YEAR = 2028;

  var STORAGE_KEYS = {
    myScale: 'ems2027_myScale',
    compareScale: 'ems2027_compareScale',
    viewFilter: 'ems2027_viewFilter',
    theme: 'ems2027_theme',
    showYearLetters: 'ems2027_showYearLetters',
    spHortolandia: 'ems2027_spHortolandia',
    customHolidays: 'ems2027_customHolidays',
    personalNotes: 'ems2027_personalNotes'
  };

  var NOTE_TAGS = {
    ferias: { label: 'Férias', short: 'FÉRIAS' },
    troca: { label: 'Troca de Folga', short: 'TROCA' },
    banco: { label: 'Banco de Horas', short: 'BANCO' },
    turno1: { label: '1º Turno', short: 'T1' },
    turno2: { label: '2º Turno', short: 'T2' },
    turno3: { label: '3º Turno', short: 'T3' },
    nota: { label: 'Nota Pessoal', short: 'NOTA' }
  };

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeStorageGet(key, fallback) {
    try {
      var val = window.localStorage.getItem(key);
      return val !== null ? val : fallback;
    } catch (_err) {
      return fallback;
    }
  }

  function safeStorageSet(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch (_err) {
      // Ignore storage errors in restricted contexts
    }
  }

  function safeJsonParse(raw, fallback) {
    if (!raw) return fallback;
    try {
      var parsed = JSON.parse(raw);
      return parsed !== null && typeof parsed === 'object' ? parsed : fallback;
    } catch (_err) {
      return fallback;
    }
  }

  function getRealToday() {
    var now = new Date();
    return {
      year: now.getFullYear(),
      month: now.getMonth(),
      day: now.getDate()
    };
  }

  function pickOtherScale(baseScale) {
    var idx = EMS.SCALE_ORDER.indexOf(baseScale);
    return EMS.SCALE_ORDER[(idx + 1) % EMS.SCALE_ORDER.length];
  }

  var realToday = getRealToday();
  var isReal2027 = realToday.year === 2027;

  var savedScale = safeStorageGet(STORAGE_KEYS.myScale, 'B');
  if (EMS.SCALE_ORDER.indexOf(savedScale) === -1) savedScale = 'B';

  var savedCompare = safeStorageGet(STORAGE_KEYS.compareScale, pickOtherScale(savedScale));
  if (EMS.SCALE_ORDER.indexOf(savedCompare) === -1 || savedCompare === savedScale) {
    savedCompare = pickOtherScale(savedScale);
  }

  var savedFilter = safeStorageGet(STORAGE_KEYS.viewFilter, 'mine');
  if (savedFilter !== 'mine' && savedFilter !== 'compare' && savedFilter !== 'all') {
    savedFilter = 'mine';
  }

  var savedTheme = safeStorageGet(STORAGE_KEYS.theme, 'light');
  if (savedTheme !== 'light' && savedTheme !== 'dark') savedTheme = 'light';

  var savedShowLetters = safeStorageGet(STORAGE_KEYS.showYearLetters, 'true') !== 'false';
  var savedSpHortolandia = safeStorageGet(STORAGE_KEYS.spHortolandia, 'false') === 'true';
  var savedCustomHolidays = safeJsonParse(safeStorageGet(STORAGE_KEYS.customHolidays, '[]'), []);
  if (!Array.isArray(savedCustomHolidays)) savedCustomHolidays = [];
  var savedPersonalNotes = safeJsonParse(safeStorageGet(STORAGE_KEYS.personalNotes, '{}'), {});
  if (Array.isArray(savedPersonalNotes)) savedPersonalNotes = {};

  var state = {
    myScale: savedScale,
    compareScale: savedCompare,
    viewFilter: savedFilter,
    theme: savedTheme,
    showYearLetters: savedShowLetters,
    includeSpHortolandia: savedSpHortolandia,
    customHolidays: savedCustomHolidays,
    personalNotes: savedPersonalNotes,
    activeView: 'month',
    currentYear: 2027,
    currentMonth: isReal2027 ? realToday.month : 0,
    selectedDate: isReal2027
      ? { year: 2027, month: realToday.month, day: realToday.day }
      : { year: 2027, month: 0, day: 1 },
    focusedScaleInAll: null,
    lookupDateKey: isReal2027
      ? EMS.formatDateKey(2027, realToday.month, realToday.day)
      : '2027-01-01'
  };

  // Cached DOM references
  var els = {
    html: document.documentElement,
    headerYearBadge: document.getElementById('headerYearBadge'),
    myScaleTrigger: document.getElementById('myScaleTrigger'),
    myScaleDot: document.getElementById('myScaleDot'),
    myScaleValueText: document.getElementById('myScaleValueText'),
    themeToggle: document.getElementById('themeToggle'),
    filterMineBtn: document.getElementById('filterMineBtn'),
    filterCompareBtn: document.getElementById('filterCompareBtn'),
    filterAllBtn: document.getElementById('filterAllBtn'),
    filterMineLabel: document.getElementById('filterMineLabel'),
    filterCompareLabel: document.getElementById('filterCompareLabel'),
    legendStrip: document.getElementById('legendStrip'),
    prevMonthBtn: document.getElementById('prevMonthBtn'),
    nextMonthBtn: document.getElementById('nextMonthBtn'),
    yearSelect: document.getElementById('yearSelect'),
    quickJumpBtn: document.getElementById('quickJumpBtn'),
    currentMonthTitle: document.getElementById('currentMonthTitle'),
    monthPills: document.getElementById('monthPills'),
    monthSummaryCard: document.getElementById('monthSummaryCard'),
    calendarGrid: document.getElementById('calendarGrid'),
    calendarTouchArea: document.getElementById('calendarTouchArea'),
    desktopInspector: document.getElementById('desktopInspector'),
    yearHeaderCard: document.getElementById('yearHeaderCard'),
    yearGrid: document.getElementById('yearGrid'),
    guideContent: document.getElementById('guideContent'),
    daySheetBackdrop: document.getElementById('daySheetBackdrop'),
    closeDaySheetBtn: document.getElementById('closeDaySheetBtn'),
    mobileSheetBody: document.getElementById('mobileSheetBody'),
    scaleModalBackdrop: document.getElementById('scaleModalBackdrop'),
    closeScaleModalBtn: document.getElementById('closeScaleModalBtn'),
    scalePickerGrid: document.getElementById('scalePickerGrid'),
    viewSections: {
      month: document.getElementById('view-month'),
      year: document.getElementById('view-year'),
      guide: document.getElementById('view-guide')
    }
  };

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function formatShortDate(dateObj) {
    return pad2(dateObj.day) + '/' + pad2(dateObj.month + 1);
  }

  function formatFullDate(year, monthIndex, day) {
    var dow = EMS.fromEpochDay(EMS.toEpochDay(year, monthIndex, day)).dow;
    return EMS.WEEKDAY_NAMES[dow] + ', ' + pad2(day) + ' de ' + EMS.MONTH_NAMES[monthIndex] + ' de ' + year;
  }

  function isDesktopViewport() {
    return window.matchMedia('(min-width: 960px)').matches;
  }

  function getHolidayOptions() {
    return {
      includeSpHortolandia: state.includeSpHortolandia,
      customHolidays: state.customHolidays
    };
  }

  // Focus trap for accessible modals/bottom sheets
  var focusTrapState = {
    container: null,
    triggerEl: null
  };

  function getFocusableElements(container) {
    if (!container) return [];
    var selector = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    var nodes = container.querySelectorAll(selector);
    var list = [];
    for (var i = 0; i < nodes.length; i += 1) {
      if (nodes[i].offsetParent !== null) {
        list.push(nodes[i]);
      }
    }
    return list;
  }

  function activateFocusTrap(container, triggerEl) {
    focusTrapState.container = container;
    focusTrapState.triggerEl = triggerEl || document.activeElement;
    var focusables = getFocusableElements(container);
    if (focusables.length > 0) {
      window.setTimeout(function () {
        focusables[0].focus();
      }, 0);
    }
  }

  function releaseFocusTrap() {
    var trigger = focusTrapState.triggerEl;
    focusTrapState.container = null;
    focusTrapState.triggerEl = null;
    if (trigger && typeof trigger.focus === 'function' && document.contains(trigger)) {
      trigger.focus();
    }
  }

  function applyThemeAndScaleAttributes() {
    els.html.setAttribute('data-theme', state.theme);
    els.html.setAttribute('data-my-scale', state.myScale);
    els.myScaleDot.textContent = state.myScale;
    els.myScaleValueText.textContent = 'Escala ' + state.myScale;
    els.filterMineLabel.textContent = 'Minha (' + state.myScale + ')';
    els.filterCompareLabel.textContent = state.viewFilter === 'compare'
      ? state.myScale + ' vs ' + state.compareScale
      : 'Comparar';

    els.headerYearBadge.textContent = String(state.currentYear);
    els.yearSelect.value = String(state.currentYear);
    document.title = 'Escalas de Folga EMS ' + state.currentYear;

    var yearSpans = document.querySelectorAll('.js-year-text');
    for (var i = 0; i < yearSpans.length; i += 1) {
      yearSpans[i].textContent = String(state.currentYear);
    }

    els.filterMineBtn.classList.toggle('active', state.viewFilter === 'mine');
    els.filterCompareBtn.classList.toggle('active', state.viewFilter === 'compare');
    els.filterAllBtn.classList.toggle('active', state.viewFilter === 'all');
  }

  function renderLegend() {
    var holidayLegend =
      '<span class="legend-item"><span class="legend-swatch is-holiday">★</span>Feriado / Facultativo</span>';

    if (state.viewFilter === 'mine') {
      els.legendStrip.innerHTML =
        '<span class="legend-item"><span class="legend-swatch is-double"></span>Folga Dupla (Ter+Qua, Qua+Qui, Sáb+Dom)</span>' +
        '<span class="legend-item"><span class="legend-swatch is-single"></span>Folga Individual (Seg ou Sex)</span>' +
        holidayLegend;
      return;
    }

    if (state.viewFilter === 'compare') {
      var cmpHtml = '<span style="font-weight:700;">Comparar ' + state.myScale + ' com:</span>';
      for (var c = 0; c < EMS.SCALE_ORDER.length; c += 1) {
        var cs = EMS.SCALE_ORDER[c];
        if (cs === state.myScale) continue;
        var cMeta = EMS.SCALES[cs];
        var isSelected = cs === state.compareScale;
        cmpHtml +=
          '<button type="button" class="scale-chip-btn' + (isSelected ? ' is-focused' : '') + '" data-compare-scale="' + cs + '">' +
          '<span class="scale-chip-dot" style="background:' + cMeta.color + '"></span>' +
          'Escala ' + cs +
          '</button>';
      }
      cmpHtml += holidayLegend;
      els.legendStrip.innerHTML = cmpHtml;
      return;
    }

    var html = '<span style="font-weight:700;">Destacar escala:</span>';
    for (var i = 0; i < EMS.SCALE_ORDER.length; i += 1) {
      var s = EMS.SCALE_ORDER[i];
      var meta = EMS.SCALES[s];
      var isFocused = state.focusedScaleInAll === s;
      var isDimmed = state.focusedScaleInAll !== null && !isFocused;
      var suffix = s === state.myScale ? ' (Minha)' : '';
      html +=
        '<button type="button" class="scale-chip-btn' +
        (isFocused ? ' is-focused' : '') +
        (isDimmed ? ' is-dimmed' : '') +
        '" data-focus-scale="' + s + '">' +
        '<span class="scale-chip-dot" style="background:' + meta.color + '"></span>' +
        'Escala ' + s + suffix +
        '</button>';
    }
    html += holidayLegend;
    els.legendStrip.innerHTML = html;
  }

  function renderMonthPills() {
    var hOpts = getHolidayOptions();
    var html = '';
    for (var m = 0; m < 12; m += 1) {
      var active = m === state.currentMonth ? ' active' : '';
      var hasHolidays = EMS.getHolidaysForMonth(state.currentYear, m, hOpts).length > 0;
      html +=
        '<button type="button" role="tab" aria-selected="' +
        (m === state.currentMonth ? 'true' : 'false') +
        '" class="month-pill' + active + '" data-month-index="' + m + '">' +
        EMS.MONTH_SHORT[m] +
        (hasHolidays ? '<span class="month-pill-holiday" title="Mês com feriado">★</span>' : '') +
        '</button>';
    }
    els.monthPills.innerHTML = html;

    var activePill = els.monthPills.querySelector('.month-pill.active');
    if (activePill && typeof activePill.scrollIntoView === 'function') {
      activePill.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  }

  function buildMonthHolidaysBar(year, monthIndex) {
    var holidays = EMS.getHolidaysForMonth(year, monthIndex, getHolidayOptions());
    if (!holidays.length) return '';

    var chipsHtml = '';
    for (var i = 0; i < holidays.length; i += 1) {
      var h = holidays[i];
      var myStatus = EMS.getScaleDayStatus(h.year, h.month, h.day, state.myScale);
      var statusPill = myStatus.isOff
        ? '<span class="holiday-status-pill is-off">Folga (' + state.myScale + ')</span>'
        : '<span class="holiday-status-pill is-work">Trab. (' + state.myScale + ')</span>';
      var typeTag = '';
      if (h.type === 'facultativo') typeTag = ' • Facultativo';
      else if (h.type === 'estadual') typeTag = ' • Estadual SP';
      else if (h.type === 'municipal') typeTag = ' • Municipal';
      else if (h.type === 'local') typeTag = ' • Local';

      chipsHtml +=
        '<button type="button" class="holiday-chip' + (h.type === 'facultativo' ? ' is-facultativo' : '') + '"' +
        ' data-jump-year="' + h.year + '" data-jump-month="' + h.month + '" data-jump-day="' + h.day + '">' +
        '<span>★ ' + pad2(h.day) + '/' + pad2(h.month + 1) + ' — ' + escapeHtml(h.name) + typeTag + '</span>' +
        statusPill +
        '</button>';
    }

    return (
      '<div class="month-holidays-bar">' +
        '<div class="month-holidays-title">★ Feriados em ' + EMS.MONTH_NAMES[monthIndex] + '</div>' +
        '<div class="month-holidays-chips">' + chipsHtml + '</div>' +
      '</div>'
    );
  }

  function renderMonthSummary() {
    var stats = EMS.getMonthStats(state.currentYear, state.currentMonth);
    var holidaysBar = buildMonthHolidaysBar(state.currentYear, state.currentMonth);

    if (state.viewFilter === 'mine') {
      var d = stats.details[state.myScale];
      var doublePairs = 0;
      var chipsHtml = '';

      for (var i = 0; i < d.items.length; i += 1) {
        var item = d.items[i];
        if (item.kind === 'double') {
          doublePairs += 1;
          var startDow = EMS.WEEKDAY_SHORT[EMS.fromEpochDay(EMS.toEpochDay(item.start.year, item.start.month, item.start.day)).dow];
          var endDow = EMS.WEEKDAY_SHORT[EMS.fromEpochDay(EMS.toEpochDay(item.end.year, item.end.month, item.end.day)).dow];
          chipsHtml +=
            '<button type="button" class="off-chip" data-jump-year="' + item.start.year +
            '" data-jump-month="' + item.start.month + '" data-jump-day="' + item.start.day + '">' +
            'Dupla: ' + startDow + ' ' + formatShortDate(item.start) + ' + ' + endDow + ' ' + formatShortDate(item.end) +
            '</button>';
        } else {
          var singleDow = EMS.WEEKDAY_SHORT[EMS.fromEpochDay(EMS.toEpochDay(item.start.year, item.start.month, item.start.day)).dow];
          chipsHtml +=
            '<button type="button" class="off-chip is-single" data-jump-year="' + item.start.year +
            '" data-jump-month="' + item.start.month + '" data-jump-day="' + item.start.day + '">' +
            'Indiv.: ' + singleDow + ' ' + formatShortDate(item.start) +
            '</button>';
        }
      }

      els.monthSummaryCard.innerHTML =
        '<div class="summary-stats-row">' +
          '<div class="stat-box"><span class="stat-box-value">' + d.total + '</span><span class="stat-box-label">Folgas em ' + EMS.MONTH_SHORT[state.currentMonth] + '</span></div>' +
          '<div class="stat-box"><span class="stat-box-value">' + d.doubleDays + '</span><span class="stat-box-label">Dias em Duplas (' + doublePairs + ')</span></div>' +
          '<div class="stat-box"><span class="stat-box-value">' + d.singleDays + '</span><span class="stat-box-label">Folgas Individuais</span></div>' +
        '</div>' +
        '<div class="summary-chips">' + chipsHtml + '</div>' +
        holidaysBar;
      return;
    }

    if (state.viewFilter === 'compare') {
      var daysInMonth = new Date(Date.UTC(state.currentYear, state.currentMonth + 1, 0)).getUTCDate();
      var commonChips = '';
      var commonCount = 0;

      for (var day = 1; day <= daysInMonth; day += 1) {
        var off = EMS.getOffScales(state.currentYear, state.currentMonth, day);
        if (off.indexOf(state.myScale) !== -1 && off.indexOf(state.compareScale) !== -1) {
          commonCount += 1;
          var dow = EMS.WEEKDAY_SHORT[EMS.fromEpochDay(EMS.toEpochDay(state.currentYear, state.currentMonth, day)).dow];
          commonChips +=
            '<button type="button" class="off-chip" data-jump-year="' + state.currentYear +
            '" data-jump-month="' + state.currentMonth + '" data-jump-day="' + day + '">' +
            'Em comum: ' + dow + ' ' + pad2(day) + '/' + pad2(state.currentMonth + 1) +
            '</button>';
        }
      }

      els.monthSummaryCard.innerHTML =
        '<div class="summary-stats-row">' +
          '<div class="stat-box"><span class="stat-box-value">' + stats.counts[state.myScale] + '</span><span class="stat-box-label">Folgas Escala ' + state.myScale + '</span></div>' +
          '<div class="stat-box"><span class="stat-box-value">' + stats.counts[state.compareScale] + '</span><span class="stat-box-label">Folgas Escala ' + state.compareScale + '</span></div>' +
          '<div class="stat-box"><span class="stat-box-value">' + commonCount + '</span><span class="stat-box-label">Folgas em comum</span></div>' +
        '</div>' +
        '<div class="summary-chips">' +
          (commonChips || '<span style="font-size:0.78rem;color:var(--text-subtle);">Nenhuma folga simultânea entre ' + state.myScale + ' e ' + state.compareScale + ' neste mês.</span>') +
        '</div>' +
        holidaysBar;
      return;
    }

    var allHtml = '<div class="all-stats-grid">';
    for (var j = 0; j < EMS.SCALE_ORDER.length; j += 1) {
      var s = EMS.SCALE_ORDER[j];
      var meta = EMS.SCALES[s];
      var isMine = s === state.myScale ? ' is-mine' : '';
      allHtml +=
        '<div class="all-stat-pill' + isMine + '" style="background:' + meta.colorLight + ';color:' + meta.colorDark + '">' +
        '<strong>' + stats.counts[s] + '</strong>' +
        '<span>Escala ' + s + (s === state.myScale ? ' ★' : '') + '</span>' +
        '</div>';
    }
    allHtml += '</div>' + holidaysBar;
    els.monthSummaryCard.innerHTML = allHtml;
  }

  function renderCalendarGrid() {
    els.currentMonthTitle.textContent = EMS.MONTH_NAMES[state.currentMonth] + ' ' + state.currentYear;
    els.prevMonthBtn.disabled = state.currentYear === MIN_YEAR && state.currentMonth === 0;
    els.nextMonthBtn.disabled = state.currentYear === MAX_YEAR && state.currentMonth === 11;

    var canJumpRealToday = realToday.year >= MIN_YEAR && realToday.year <= MAX_YEAR;
    els.quickJumpBtn.textContent = canJumpRealToday ? 'Hoje' : 'Jan 2027';

    var weeks = EMS.getMonthGrid(state.currentYear, state.currentMonth, getHolidayOptions());
    var selectedKey = EMS.formatDateKey(
      state.selectedDate.year,
      state.selectedDate.month,
      state.selectedDate.day
    );
    var todayKey = EMS.formatDateKey(realToday.year, realToday.month, realToday.day);

    var html = '';
    for (var w = 0; w < weeks.length; w += 1) {
      for (var d = 0; d < 7; d += 1) {
        var cell = weeks[w][d];
        var classes = ['day-cell'];
        var inlineStyle = '';
        if (!cell.inCurrentMonth) classes.push('is-outside');
        if (cell.dateKey === selectedKey) classes.push('is-selected');
        if (cell.dateKey === todayKey) classes.push('is-today');

        var innerBottom = '';
        var ariaStatus = '';

        if (state.viewFilter === 'mine') {
          var status = EMS.getScaleDayStatus(cell.year, cell.month, cell.day, state.myScale);
          if (status.isOff) {
            classes.push('is-mine-off');
            if (status.kind === 'double') {
              classes.push(
                status.pattern === 'sab-dom'
                  ? (status.position === 'first' ? 'is-double-sat' : 'is-double-sun')
                  : (status.position === 'first' ? 'is-double-start' : 'is-double-end')
              );
              innerBottom = status.position === 'first'
                ? '<span class="cell-status-tag">DUPLA▸</span>'
                : '<span class="cell-status-tag">◂DUPLA</span>';
              ariaStatus = 'Folga dupla (' + status.patternLabel + ')';
            } else {
              innerBottom = '<span class="cell-status-tag">FOLGA</span>';
              ariaStatus = 'Folga individual';
            }
          } else {
            innerBottom = '<span class="cell-work-tag">Trab ' + status.workDayNumber + '/4</span>';
            ariaStatus = 'Dia de trabalho ' + status.workDayNumber + ' de 4';
          }
        } else if (state.viewFilter === 'compare') {
          var myStatus = EMS.getScaleDayStatus(cell.year, cell.month, cell.day, state.myScale);
          var cmpStatus = EMS.getScaleDayStatus(cell.year, cell.month, cell.day, state.compareScale);
          if (myStatus.isOff && cmpStatus.isOff) {
            classes.push('is-compare-both');
            innerBottom = '<span class="cell-status-tag">' + state.myScale + '+' + state.compareScale + '</span>';
            ariaStatus = 'Ambas de folga (' + state.myScale + ' e ' + state.compareScale + ')';
          } else if (myStatus.isOff) {
            classes.push('is-mine-off');
            innerBottom = myStatus.kind === 'double'
              ? '<span class="cell-status-tag">' + (myStatus.position === 'first' ? 'DUPLA▸' : '◂DUPLA') + '</span>'
              : '<span class="cell-status-tag">FOLGA</span>';
            ariaStatus = 'Sua folga (' + state.myScale + ')';
          } else if (cmpStatus.isOff) {
            var cmpMeta = EMS.SCALES[state.compareScale];
            classes.push('is-compare-other');
            if (!cell.holidayInfo) {
              inlineStyle = 'border-color:' + cmpMeta.color + ';background:' + cmpMeta.colorLight + ';';
            } else {
              inlineStyle = 'border-color:' + cmpMeta.color + ';';
            }
            innerBottom = '<span class="compare-pill is-' + state.compareScale + '">Folga ' + state.compareScale + '</span>';
            ariaStatus = 'Folga da Escala ' + state.compareScale;
          } else {
            innerBottom = '<span class="cell-work-tag">Trab ' + myStatus.workDayNumber + '/4</span>';
            ariaStatus = 'Dia de trabalho ' + myStatus.workDayNumber + ' de 4';
          }
        } else {
          var hasMine = cell.offScales.indexOf(state.myScale) !== -1;
          if (hasMine) classes.push('has-mine-in-all');

          innerBottom = '<div class="all-badges">';
          for (var k = 0; k < cell.offScales.length; k += 1) {
            var sc = cell.offScales[k];
            var pillClasses = ['scale-pill', 'is-' + sc];
            if (sc === state.myScale) pillClasses.push('is-mine-highlight');
            if (state.focusedScaleInAll !== null && state.focusedScaleInAll !== sc) {
              pillClasses.push('is-dimmed');
            }
            innerBottom += '<span class="' + pillClasses.join(' ') + '">' + sc + '</span>';
          }
          innerBottom += '</div>';
          ariaStatus = 'Folgas: ' + cell.offScales.join(' e ');
        }

        var hInfo = cell.holidayInfo;
        if (hInfo) {
          classes.push('is-holiday');
          if (hInfo.type === 'facultativo') classes.push('is-holiday-facultativo');
        }

        var holidayStar = hInfo
          ? '<span class="holiday-star" title="' + escapeHtml(hInfo.name) + '">★</span>'
          : '';
        var holidayLabel = hInfo
          ? '<div class="cell-holiday-label" title="' + escapeHtml(hInfo.name) + '">' +
              '<span class="hl-mobile">' + escapeHtml(hInfo.mobileShort || hInfo.shortName) + '</span>' +
              '<span class="hl-desktop">' + escapeHtml(hInfo.shortName) + '</span>' +
            '</div>'
          : '';

        var personalNote = state.personalNotes[cell.dateKey];
        var noteBadgeHtml = '';
        if (personalNote && (personalNote.tag || personalNote.text)) {
          var tagObj = NOTE_TAGS[personalNote.tag];
          var badgeLabel = tagObj ? tagObj.short : 'NOTA';
          noteBadgeHtml = '<span class="cell-note-badge" title="' + escapeHtml(personalNote.text || badgeLabel) + '">✎ ' + escapeHtml(badgeLabel) + '</span>';
        }

        html +=
          '<button type="button" role="gridcell" class="' + classes.join(' ') + '"' +
          (inlineStyle ? ' style="' + inlineStyle + '"' : '') +
          ' data-cell-year="' + cell.year + '"' +
          ' data-cell-month="' + cell.month + '"' +
          ' data-cell-day="' + cell.day + '"' +
          ' aria-label="' + formatFullDate(cell.year, cell.month, cell.day) + '. ' + ariaStatus +
          (hInfo ? '. Feriado: ' + escapeHtml(hInfo.name) : '') + '">' +
            '<div class="day-top">' +
              '<span class="day-number">' + cell.day + '</span>' +
              holidayStar +
            '</div>' +
            holidayLabel +
            noteBadgeHtml +
            innerBottom +
          '</button>';
      }
    }

    els.calendarGrid.innerHTML = html;
  }

  function buildDayInspectorMarkup(year, monthIndex, day, includeNoteEditor) {
    var holidayInfo = EMS.getHolidayInfo(year, monthIndex, day, getHolidayOptions());
    var myStatus = EMS.getScaleDayStatus(year, monthIndex, day, state.myScale);
    var offScales = EMS.getOffScales(year, monthIndex, day);
    var dateKey = EMS.formatDateKey(year, monthIndex, day);

    var myBadgeText = '';
    var myHeadline = '';
    var myDetail = '';

    if (myStatus.isOff) {
      if (myStatus.kind === 'double') {
        var orderLabel = myStatus.position === 'first' ? '1º dia da folga dupla' : '2º dia da folga dupla';
        myBadgeText = 'Folga Dupla';
        myHeadline = 'Escala ' + state.myScale + ' de folga (' + myStatus.patternLabel + ')';
        myDetail = orderLabel + ' • Par com ' +
          EMS.WEEKDAY_SHORT[myStatus.partnerDate.dow] + ', ' + formatShortDate(myStatus.partnerDate) + '.';
      } else {
        myBadgeText = 'Folga Individual';
        myHeadline = 'Escala ' + state.myScale + ' de folga individual';
        myDetail = 'Folga isolada de 1 dia antes do próximo ciclo de 4 dias de trabalho.';
      }
    } else {
      myBadgeText = 'Dia de Trabalho';
      myHeadline = 'Escala ' + state.myScale + ' trabalhando (' + myStatus.workDayNumber + 'º de 4 dias)';
      if (myStatus.nextOff) {
        var n = myStatus.nextOff;
        var nextText = n.kind === 'double'
          ? 'Folga Dupla (' + n.patternLabel + ') a partir de ' + formatShortDate(n.start)
          : 'Folga Individual (' + n.patternLabel + ') em ' + formatShortDate(n.start);
        var inDays = n.daysUntil === 1 ? 'amanhã' : 'em ' + n.daysUntil + ' dias';
        myDetail = 'Próxima folga ' + inDays + ': ' + nextText + '.';
      }
    }

    var allRowsHtml = '';
    for (var i = 0; i < EMS.SCALE_ORDER.length; i += 1) {
      var s = EMS.SCALE_ORDER[i];
      var sStatus = EMS.getScaleDayStatus(year, monthIndex, day, s);
      var isMineClass = s === state.myScale ? ' is-mine' : '';
      var rowDesc = '';

      if (sStatus.isOff) {
        if (sStatus.kind === 'double') {
          var posDesc = sStatus.position === 'first' ? '1º dia da dupla' : '2º dia da dupla';
          rowDesc = 'Folga Dupla (' + sStatus.patternLabel + ') • ' + posDesc;
        } else {
          rowDesc = 'Folga Individual (' + EMS.WEEKDAY_NAMES[EMS.fromEpochDay(EMS.toEpochDay(year, monthIndex, day)).dow] + ')';
        }
      } else {
        rowDesc = 'Trabalhando • Dia ' + sStatus.workDayNumber + ' de 4';
      }

      allRowsHtml +=
        '<div class="scale-row' + isMineClass + '">' +
          '<div class="scale-row-badge is-' + s + '">' + s + '</div>' +
          '<div class="scale-row-info">' +
            '<strong>Escala ' + s + (s === state.myScale ? ' (Sua escala)' : '') + '</strong>' +
            '<span>' + rowDesc + '</span>' +
          '</div>' +
        '</div>';
    }

    var holidayBannerHtml = '';
    if (holidayInfo) {
      var hKicker = '★ Feriado Nacional (Brasil)';
      if (holidayInfo.type === 'facultativo') hKicker = '★ Ponto Facultativo Nacional (Brasil)';
      else if (holidayInfo.type === 'estadual') hKicker = '★ Feriado Estadual (SP)';
      else if (holidayInfo.type === 'municipal') hKicker = '★ Feriado Municipal (Hortolândia-SP)';
      else if (holidayInfo.type === 'local') hKicker = '★ Feriado Local Personalizado';

      var hMyNote = myStatus.isOff
        ? 'Sua escala (Escala ' + state.myScale + ') estará de FOLGA neste feriado!'
        : 'Sua escala (Escala ' + state.myScale + ') estará trabalhando nesta data.';
      holidayBannerHtml =
        '<div class="holiday-banner">' +
          '<span class="holiday-banner-kicker">' + hKicker + '</span>' +
          '<strong>' + escapeHtml(holidayInfo.name) + '</strong>' +
          '<span class="holiday-banner-sub">' + hMyNote + '</span>' +
        '</div>';
    }

    var wednesdayNote = offScales.length === 2
      ? '<p class="status-detail" style="margin-top:10px;">💡 Na quarta-feira, duas escalas folgam juntas: uma finaliza Ter+Qua e a seguinte inicia Qua+Qui.</p>'
      : '';

    var noteHtml = '';
    if (includeNoteEditor) {
      var existingNote = state.personalNotes[dateKey] || { tag: '', text: '' };
      var tagKeys = Object.keys(NOTE_TAGS);
      var optionsHtml = '<option value="">Sem marcação</option>';
      for (var tk = 0; tk < tagKeys.length; tk += 1) {
        var key = tagKeys[tk];
        var sel = existingNote.tag === key ? ' selected' : '';
        optionsHtml += '<option value="' + key + '"' + sel + '>' + NOTE_TAGS[key].label + '</option>';
      }

      noteHtml =
        '<div class="note-editor-card" data-note-date="' + dateKey + '">' +
          '<h4>Anotação Pessoal (Férias, Trocas, Turno)</h4>' +
          '<div class="note-form-stack">' +
            '<select class="note-tag-select js-note-tag" aria-label="Tipo de anotação">' + optionsHtml + '</select>' +
            '<input type="text" class="note-text-input js-note-text" maxlength="120" placeholder="Ex.: Troca com João, 2º turno, viagem..." value="' + escapeHtml(existingNote.text || '') + '">' +
            '<div class="note-actions-row">' +
              '<button type="button" class="btn-primary js-note-save">Salvar anotação</button>' +
              '<button type="button" class="btn-secondary js-note-clear">Limpar</button>' +
            '</div>' +
          '</div>' +
        '</div>';
    }

    return (
      '<h3 class="inspector-date-title">' + formatFullDate(year, monthIndex, day) + '</h3>' +
      '<p class="inspector-date-sub">Escala de folga do dia: <strong>' + offScales.join(' e ') + '</strong></p>' +
      holidayBannerHtml +
      '<div class="my-status-card' + (myStatus.isOff ? ' is-off' : '') + '">' +
        '<span class="status-badge">' + myBadgeText + '</span>' +
        '<p class="status-headline">' + myHeadline + '</p>' +
        '<p class="status-detail">' + myDetail + '</p>' +
      '</div>' +
      '<div class="inspector-section-title">Todas as escalas nesta data</div>' +
      '<div class="scale-breakdown-list">' + allRowsHtml + '</div>' +
      wednesdayNote +
      noteHtml
    );
  }

  function renderInspectors(openSheetOnMobile, triggerEl) {
    var d = state.selectedDate;
    var markup = buildDayInspectorMarkup(d.year, d.month, d.day, true);
    els.desktopInspector.innerHTML = markup;
    els.mobileSheetBody.innerHTML = markup;

    if (openSheetOnMobile && !isDesktopViewport()) {
      els.daySheetBackdrop.hidden = false;
      var sheetEl = els.daySheetBackdrop.querySelector('.bottom-sheet');
      activateFocusTrap(sheetEl, triggerEl);
    }
  }

  function renderYearView() {
    var yearStats = EMS.getYearStats(state.currentYear);
    var myTotal = yearStats.totals[state.myScale];
    var hOpts = getHolidayOptions();
    var allHolidays = EMS.getHolidaysForYear(state.currentYear, hOpts);

    var titleText = 'Visão Anual ' + state.currentYear + ' • Escala ' + state.myScale;
    var subText = 'Semana sempre de Domingo a Sábado. ' + allHolidays.length + ' feriados/facultativos destacados com borda dourada.';
    var countText = myTotal + ' folgas em ' + state.currentYear;

    if (state.viewFilter === 'compare') {
      titleText = 'Visão Anual ' + state.currentYear + ' • ' + state.myScale + ' vs ' + state.compareScale;
      subText = 'Compare suas folgas (' + state.myScale + ') com a Escala ' + state.compareScale + ' em todo o ano.';
      countText = state.myScale + ': ' + myTotal + ' • ' + state.compareScale + ': ' + yearStats.totals[state.compareScale];
    } else if (state.viewFilter === 'all') {
      titleText = 'Visão Anual ' + state.currentYear + ' • Todas as Escalas';
      subText = 'Quartas-feiras mostram as duas escalas divididas em diagonal; feriados têm borda dourada.';
      countText = 'Total geral: ' + yearStats.grandTotal + ' folgas';
    }

    els.yearHeaderCard.innerHTML =
      '<div>' +
        '<h2 style="margin:0 0 4px;font-size:1.1rem;">' + titleText + '</h2>' +
        '<p style="margin:0;font-size:0.84rem;color:var(--text-muted);">' + subText + '</p>' +
      '</div>' +
      '<div class="year-controls-row">' +
        '<button type="button" id="toggleYearLettersBtn" class="toggle-pill-btn' + (state.showYearLetters ? ' is-on' : '') + '">' +
          (state.showYearLetters ? '✓ Letras visíveis' : 'Mostrar letras') +
        '</button>' +
        '<span class="mini-month-count" style="font-size:0.84rem;padding:6px 12px;">' + countText + '</span>' +
      '</div>';

    var gridHtml = '';
    for (var m = 0; m < 12; m += 1) {
      var daysInMonth = new Date(Date.UTC(state.currentYear, m + 1, 0)).getUTCDate();
      var firstDow = EMS.fromEpochDay(EMS.toEpochDay(state.currentYear, m, 1)).dow; // 0=Dom .. 6=Sáb
      var countLabel = state.viewFilter === 'mine'
        ? yearStats.months[m].counts[state.myScale] + ' folgas'
        : (state.viewFilter === 'compare'
          ? state.myScale + ': ' + yearStats.months[m].counts[state.myScale] + ' | ' + state.compareScale + ': ' + yearStats.months[m].counts[state.compareScale]
          : yearStats.months[m].total + ' folgas');
      var monthHolidays = EMS.getHolidaysForMonth(state.currentYear, m, hOpts);

      var daysHtml = '';
      for (var blank = 0; blank < firstDow; blank += 1) {
        daysHtml += '<span class="mini-day is-empty"></span>';
      }

      for (var day = 1; day <= daysInMonth; day += 1) {
        var off = EMS.getOffScales(state.currentYear, m, day);
        var hInfo = EMS.getHolidayInfo(state.currentYear, m, day, hOpts);
        var cls = ['mini-day'];
        var styleAttr = '';
        var letterHtml = '';

        if (state.viewFilter === 'mine') {
          if (off.indexOf(state.myScale) !== -1) {
            cls.push('is-mine-off');
            if (state.showYearLetters) {
              letterHtml = '<span class="mini-day-letter">' + state.myScale + '</span>';
            }
          }
        } else if (state.viewFilter === 'compare') {
          var hasMy = off.indexOf(state.myScale) !== -1;
          var hasCmp = off.indexOf(state.compareScale) !== -1;
          if (hasMy && hasCmp) {
            cls.push('is-all-split');
            var myC = EMS.SCALES[state.myScale].color;
            var cmpC = EMS.SCALES[state.compareScale].color;
            styleAttr = ' style="background:linear-gradient(135deg,' + myC + ' 50%,' + cmpC + ' 50%);"';
            if (state.showYearLetters) {
              letterHtml = '<span class="mini-day-letter">' + state.myScale + state.compareScale + '</span>';
            }
          } else if (hasMy) {
            cls.push('is-mine-off');
            if (state.showYearLetters) {
              letterHtml = '<span class="mini-day-letter">' + state.myScale + '</span>';
            }
          } else if (hasCmp) {
            var cmpMeta = EMS.SCALES[state.compareScale];
            styleAttr = ' style="background:' + cmpMeta.colorLight + ';color:' + cmpMeta.colorDark + ';border:1px solid ' + cmpMeta.color + ';"';
            if (state.showYearLetters) {
              letterHtml = '<span class="mini-day-letter">' + state.compareScale + '</span>';
            }
          }
        } else {
          if (off.length === 1) {
            cls.push('is-all-' + off[0]);
            if (state.showYearLetters) {
              letterHtml = '<span class="mini-day-letter">' + off[0] + '</span>';
            }
          } else if (off.length === 2) {
            cls.push('is-all-split');
            var c1 = EMS.SCALES[off[0]].color;
            var c2 = EMS.SCALES[off[1]].color;
            styleAttr = ' style="background:linear-gradient(135deg,' + c1 + ' 50%,' + c2 + ' 50%);"';
            if (state.showYearLetters) {
              letterHtml = '<span class="mini-day-letter">' + off[0] + off[1] + '</span>';
            }
          }
        }

        if (hInfo) {
          cls.push('is-mini-holiday');
        }

        var tooltip = pad2(day) + '/' + pad2(m + 1) + ': Escala ' + off.join(' e ') +
          (hInfo ? ' • ★ ' + escapeHtml(hInfo.name) : '');

        daysHtml +=
          '<span class="' + cls.join(' ') + '"' + styleAttr +
          ' title="' + tooltip + '">' +
          '<span>' + day + '</span>' +
          letterHtml +
          '</span>';
      }

      var miniHolidaysHtml = '';
      if (monthHolidays.length > 0) {
        miniHolidaysHtml = '<div class="mini-month-holidays">';
        for (var hi = 0; hi < monthHolidays.length; hi += 1) {
          var mh = monthHolidays[hi];
          miniHolidaysHtml +=
            '<span class="mini-holiday-pill' + (mh.type === 'facultativo' ? ' is-facultativo' : '') + '">' +
            '★ ' + pad2(mh.day) + '/' + pad2(mh.month + 1) + ' ' + escapeHtml(mh.shortName) +
            '</span>';
        }
        miniHolidaysHtml += '</div>';
      }

      gridHtml +=
        '<button type="button" class="mini-month-card" data-open-month="' + m + '">' +
          '<div class="mini-month-head">' +
            '<span class="mini-month-name">' + EMS.MONTH_NAMES[m] + '</span>' +
            '<span class="mini-month-count">' + countLabel + '</span>' +
          '</div>' +
          '<div class="mini-weekdays">' +
            '<span>D</span><span>S</span><span>T</span><span>Q</span><span>Q</span><span>S</span><span>S</span>' +
          '</div>' +
          '<div class="mini-days-grid">' + daysHtml + '</div>' +
          miniHolidaysHtml +
        '</button>';
    }

    els.yearGrid.innerHTML = gridHtml;
  }

  function renderLookupResult() {
    var resultEl = document.getElementById('dateLookupResult');
    if (!resultEl) return;

    var parts = state.lookupDateKey.split('-');
    if (parts.length !== 3) return;
    var y = parseInt(parts[0], 10);
    var m = parseInt(parts[1], 10) - 1;
    var d = parseInt(parts[2], 10);
    if (isNaN(y) || isNaN(m) || isNaN(d)) return;

    resultEl.innerHTML = buildDayInspectorMarkup(y, m, d, false);
  }

  function renderGuideView() {
    var cycleWeeks = EMS.getCycleWeeks();
    var yearStats = EMS.getYearStats(state.currentYear);
    var weekends = EMS.getWeekendOffs(state.currentYear, state.myScale);
    var hOpts = getHolidayOptions();
    var allHolidays = EMS.getHolidaysForYear(state.currentYear, hOpts);

    var nationalCount = 0;
    var extraCount = 0;
    var myOffHolidayCount = 0;
    var holidaysListHtml = '';

    for (var hi = 0; hi < allHolidays.length; hi += 1) {
      var h = allHolidays[hi];
      if (h.type === 'nacional') {
        nationalCount += 1;
      } else {
        extraCount += 1;
      }

      var myHStatus = EMS.getScaleDayStatus(h.year, h.month, h.day, state.myScale);
      if (myHStatus.isOff) myOffHolidayCount += 1;

      var myPillText = myHStatus.isOff
        ? (myHStatus.kind === 'double' ? 'Folga Dupla' : 'Folga Indiv.')
        : 'Trabalho';

      var typeLabel = 'Feriado Nacional';
      if (h.type === 'facultativo') typeLabel = 'Ponto Facultativo';
      else if (h.type === 'estadual') typeLabel = 'Estadual (SP)';
      else if (h.type === 'municipal') typeLabel = 'Municipal (Hortolândia)';
      else if (h.type === 'local') typeLabel = 'Feriado Local';

      holidaysListHtml +=
        '<button type="button" class="holiday-row-btn' + (h.type === 'facultativo' ? ' is-facultativo' : '') + '"' +
        ' data-jump-year="' + h.year + '" data-jump-month="' + h.month + '" data-jump-day="' + h.day + '">' +
          '<div class="holiday-row-left">' +
            '<div class="holiday-date-box">' +
              '<strong>' + pad2(h.day) + '/' + pad2(h.month + 1) + '</strong>' +
              '<span>' + EMS.WEEKDAY_SHORT[h.dow] + '</span>' +
            '</div>' +
            '<div class="holiday-row-text">' +
              '<strong>★ ' + escapeHtml(h.name) + '</strong>' +
              '<div class="holiday-row-meta">' +
                '<span class="holiday-type-tag">' + typeLabel + '</span>' +
                '<span>Folga: Escala ' + h.offScales.join(' e ') + '</span>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div class="holiday-row-right">' +
            '<span class="holiday-status-pill ' + (myHStatus.isOff ? 'is-off' : 'is-work') + '">' + myPillText + '</span>' +
          '</div>' +
        '</button>';
    }

    // Custom holidays list HTML
    var customListHtml = '';
    if (state.customHolidays.length > 0) {
      customListHtml = '<div class="custom-holiday-list">';
      for (var chIdx = 0; chIdx < state.customHolidays.length; chIdx += 1) {
        var ch = state.customHolidays[chIdx];
        var chParts = String(ch.dateKey || '').split('-');
        var formattedChDate = chParts.length === 3 ? (chParts[2] + '/' + chParts[1] + '/' + chParts[0]) : ch.dateKey;
        customListHtml +=
          '<div class="custom-holiday-item">' +
            '<span><strong>' + escapeHtml(formattedChDate) + '</strong> — ' + escapeHtml(ch.name) + '</span>' +
            '<button type="button" class="custom-holiday-remove-btn" data-remove-custom-holiday="' + escapeHtml(ch.id) + '">Remover</button>' +
          '</div>';
      }
      customListHtml += '</div>';
    }

    // Cycle table rows (Mon -> Sun standard 28-day cycle table)
    var cycleRowsHtml = '';
    for (var w = 0; w < cycleWeeks.length; w += 1) {
      var wk = cycleWeeks[w];
      cycleRowsHtml += '<tr><td>Semana ' + wk.weekNumber + '</td>';
      for (var d = 0; d < wk.days.length; d += 1) {
        var cellScales = wk.days[d].scales;
        cycleRowsHtml += '<td><span class="cycle-pair">';
        for (var k = 0; k < cellScales.length; k += 1) {
          var s = cellScales[k];
          var dimClass = s === state.myScale ? '' : ' is-dim';
          cycleRowsHtml += '<span class="cycle-badge is-' + s + dimClass + '">' + s + '</span>';
        }
        cycleRowsHtml += '</span></td>';
      }
      cycleRowsHtml += '</tr>';
    }

    // Weekend list for myScale
    var weekendHtml = '';
    for (var i = 0; i < weekends.length; i += 1) {
      var wknd = weekends[i];
      weekendHtml +=
        '<button type="button" class="weekend-item-btn" data-jump-year="' + wknd.saturday.year +
        '" data-jump-month="' + wknd.saturday.month + '" data-jump-day="' + wknd.saturday.day + '">' +
        'Sáb ' + formatShortDate(wknd.saturday) + ' + Dom ' + formatShortDate(wknd.sunday) +
        '<span>' + EMS.MONTH_NAMES[wknd.saturday.month] + ' • Abrir no calendário</span>' +
        '</button>';
    }

    // Annual table rows
    var statsRowsHtml = '';
    for (var m = 0; m < yearStats.months.length; m += 1) {
      var ms = yearStats.months[m];
      statsRowsHtml +=
        '<tr>' +
          '<td>' + ms.monthName + '</td>' +
          '<td class="' + (state.myScale === 'A' ? 'is-my-col' : '') + '">' + ms.counts.A + '</td>' +
          '<td class="' + (state.myScale === 'B' ? 'is-my-col' : '') + '">' + ms.counts.B + '</td>' +
          '<td class="' + (state.myScale === 'C' ? 'is-my-col' : '') + '">' + ms.counts.C + '</td>' +
          '<td class="' + (state.myScale === 'D' ? 'is-my-col' : '') + '">' + ms.counts.D + '</td>' +
          '<td><strong>' + ms.total + '</strong></td>' +
        '</tr>';
    }
    statsRowsHtml +=
      '<tr class="total-row">' +
        '<td>Total ' + state.currentYear + '</td>' +
        '<td class="' + (state.myScale === 'A' ? 'is-my-col' : '') + '">' + yearStats.totals.A + '</td>' +
        '<td class="' + (state.myScale === 'B' ? 'is-my-col' : '') + '">' + yearStats.totals.B + '</td>' +
        '<td class="' + (state.myScale === 'C' ? 'is-my-col' : '') + '">' + yearStats.totals.C + '</td>' +
        '<td class="' + (state.myScale === 'D' ? 'is-my-col' : '') + '">' + yearStats.totals.D + '</td>' +
        '<td>' + yearStats.grandTotal + '</td>' +
      '</tr>';

    els.guideContent.innerHTML =
      '<article class="guide-card is-full-span">' +
        '<h2>Como funciona o padrão de folgas da EMS</h2>' +
        '<p>As 4 escalas (<strong>A, B, C e D</strong>) giram em sequência contínua sem parar na virada dos meses ou dos anos. Cada escala trabalha sempre <strong>4 dias seguidos</strong> entre uma folga e outra.</p>' +
        '<div class="pattern-cards">' +
          '<div class="pattern-box">' +
            '<strong>Folgas Duplas (2 dias seguidos)</strong>' +
            '<span>Sempre acontecem em: <strong>Terça + Quarta</strong>, <strong>Quarta + Quinta</strong> ou <strong>Sábado + Domingo</strong>.</span>' +
          '</div>' +
          '<div class="pattern-box">' +
            '<strong>Folgas Individuais (1 dia)</strong>' +
            '<span>Fora os três pares duplos, toda folga restante é individual: sempre <strong>Segunda</strong> ou <strong>Sexta</strong>.</span>' +
          '</div>' +
          '<div class="pattern-box">' +
            '<strong>Por que Quarta tem 2 escalas?</strong>' +
            '<span>Toda quarta-feira uma escala encerra a dupla <em>Ter+Qua</em> enquanto a próxima inicia a dupla <em>Qua+Qui</em>.</span>' +
          '</div>' +
        '</div>' +
      '</article>' +

      '<article class="guide-card is-full-span">' +
        '<h2>Exportar Agenda &amp; Feriados Locais</h2>' +
        '<p>Leve sua escala para o calendário do celular e ative feriados regionais ou datas personalizadas:</p>' +
        '<div class="tools-grid">' +
          '<div class="tool-box">' +
            '<h3>Exportar para Google / Apple Calendar (.ics)</h3>' +
            '<p style="margin-bottom:10px;">Gera um arquivo padrão <code>.ics</code> com todas as folgas da <strong>Escala ' + state.myScale + '</strong> em <strong>' + state.currentYear + '</strong> (incluindo suas anotações pessoais).</p>' +
            '<button type="button" id="exportIcsBtn" class="ics-export-btn">⬇ Baixar folgas de ' + state.currentYear + ' (.ics)</button>' +
          '</div>' +
          '<div class="tool-box">' +
            '<h3>Feriados Regionais e Personalizados</h3>' +
            '<label class="preset-check-label">' +
              '<input type="checkbox" id="spHortolandiaCheck"' + (state.includeSpHortolandia ? ' checked' : '') + '>' +
              '<span>Incluir feriados de <strong>SP / Hortolândia</strong> (19/05 Aniv. Hortolândia e 09/07 Rev. 1932 SP)</span>' +
            '</label>' +
            '<form id="customHolidayForm" class="custom-holiday-form">' +
              '<input type="date" id="customHolidayDate" class="date-input" min="' + MIN_YEAR + '-01-01" max="' + MAX_YEAR + '-12-31" required aria-label="Data do feriado personalizado">' +
              '<input type="text" id="customHolidayName" class="note-text-input" maxlength="50" placeholder="Nome do feriado local" required aria-label="Nome do feriado personalizado">' +
              '<button type="submit" class="btn-primary" style="flex:0 0 auto;">Adicionar</button>' +
            '</form>' +
            customListHtml +
          '</div>' +
        '</div>' +
      '</article>' +

      '<article class="guide-card is-full-span">' +
        '<h2>★ Feriados em ' + state.currentYear + ' × Escala ' + state.myScale + '</h2>' +
        '<p>Todos os feriados cadastrados para ' + state.currentYear + '. Toque em qualquer feriado para abrir o dia direto no calendário:</p>' +
        '<div class="holiday-year-summary">' +
          '<div class="stat-box"><span class="stat-box-value">' + nationalCount + '</span><span class="stat-box-label">Feriados Nacionais</span></div>' +
          '<div class="stat-box"><span class="stat-box-value">' + extraCount + '</span><span class="stat-box-label">Facultativos / Locais</span></div>' +
          '<div class="stat-box"><span class="stat-box-value">' + myOffHolidayCount + '</span><span class="stat-box-label">Na folga da Escala ' + state.myScale + '</span></div>' +
        '</div>' +
        '<div class="holiday-year-list">' + holidaysListHtml + '</div>' +
      '</article>' +

      '<article class="guide-card">' +
        '<h2>Fins de semana de folga • Escala ' + state.myScale + '</h2>' +
        '<p>Todos os <strong>' + weekends.length + ' fins de semana (Sáb + Dom)</strong> da Escala ' + state.myScale + ' em ' + state.currentYear + '. Toque em qualquer um para abrir no calendário:</p>' +
        '<div class="weekend-list">' + weekendHtml + '</div>' +
      '</article>' +

      '<article class="guide-card">' +
        '<h2>Consulta rápida por data</h2>' +
        '<p>Escolha qualquer data entre ' + MIN_YEAR + ' e ' + MAX_YEAR + ' para conferir na hora quem folga e a situação da Escala ' + state.myScale + ':</p>' +
        '<div class="date-lookup-bar">' +
          '<input type="date" id="dateLookupInput" class="date-input" min="' + MIN_YEAR + '-01-01" max="' + MAX_YEAR + '-12-31" value="' + state.lookupDateKey + '">' +
        '</div>' +
        '<div id="dateLookupResult"></div>' +
      '</article>' +

      '<article class="guide-card">' +
        '<h2>Ciclo padrão de 28 dias (A → B → C → D)</h2>' +
        '<p>Sua escala atual (<strong>' + state.myScale + '</strong>) está destacada na tabela de rotação contínua de 4 semanas:</p>' +
        '<div class="table-scroll">' +
          '<table class="data-table">' +
            '<thead><tr><th>Ciclo</th><th>Seg</th><th>Ter</th><th>Qua (Dupla)</th><th>Qui</th><th>Sex</th><th>Sáb</th><th>Dom</th></tr></thead>' +
            '<tbody>' + cycleRowsHtml + '</tbody>' +
          '</table>' +
        '</div>' +
      '</article>' +

      '<article class="guide-card">' +
        '<h2>Folgas por mês e escala em ' + state.currentYear + '</h2>' +
        '<p>Contagem exata de dias de folga em cada mês do ano (coluna da Escala ' + state.myScale + ' destacada):</p>' +
        '<div class="table-scroll">' +
          '<table class="data-table">' +
            '<thead><tr><th>Mês</th><th class="' + (state.myScale === 'A' ? 'is-my-col' : '') + '">Escala A</th><th class="' + (state.myScale === 'B' ? 'is-my-col' : '') + '">Escala B</th><th class="' + (state.myScale === 'C' ? 'is-my-col' : '') + '">Escala C</th><th class="' + (state.myScale === 'D' ? 'is-my-col' : '') + '">Escala D</th><th>Total</th></tr></thead>' +
            '<tbody>' + statsRowsHtml + '</tbody>' +
          '</table>' +
        '</div>' +
      '</article>';

    renderLookupResult();
  }

  function renderScalePickerModal() {
    var yearStats = EMS.getYearStats(state.currentYear);
    var html = '';

    for (var i = 0; i < EMS.SCALE_ORDER.length; i += 1) {
      var s = EMS.SCALE_ORDER[i];
      var isActive = s === state.myScale;
      var weekends = EMS.getWeekendOffs(state.currentYear, s);
      var firstWeekend = weekends[0];
      html +=
        '<button type="button" class="scale-card-btn' + (isActive ? ' is-active' : '') + '" data-pick-scale="' + s + '">' +
          '<div class="scale-card-top">' +
            '<span class="scale-card-letter is-' + s + '">' + s + '</span>' +
            (isActive ? '<span class="scale-card-active-tag">Atual</span>' : '') +
          '</div>' +
          '<strong>Escala ' + s + '</strong>' +
          '<small>' + yearStats.totals[s] + ' folgas em ' + state.currentYear + ' • 1º Sáb+Dom: ' +
            formatShortDate(firstWeekend.saturday) + '</small>' +
        '</button>';
    }

    els.scalePickerGrid.innerHTML = html;
  }

  function renderViewTabs() {
    var tabButtons = document.querySelectorAll('[data-view]');
    for (var i = 0; i < tabButtons.length; i += 1) {
      var btn = tabButtons[i];
      btn.classList.toggle('active', btn.getAttribute('data-view') === state.activeView);
    }

    var viewKeys = Object.keys(els.viewSections);
    for (var j = 0; j < viewKeys.length; j += 1) {
      var key = viewKeys[j];
      var sec = els.viewSections[key];
      var isActive = key === state.activeView;
      sec.hidden = !isActive;
      sec.classList.toggle('active', isActive);
    }
  }

  function renderAll(options) {
    var opts = options || {};
    applyThemeAndScaleAttributes();
    renderViewTabs();
    renderLegend();
    renderMonthPills();
    renderMonthSummary();
    renderCalendarGrid();
    renderInspectors(Boolean(opts.openSheetOnMobile), opts.triggerEl);

    if (state.activeView === 'year') {
      renderYearView();
    } else if (state.activeView === 'guide') {
      renderGuideView();
    }
  }

  function setYearAndMonth(year, monthIndex, keepSelectedDay) {
    if (year < MIN_YEAR) {
      year = MIN_YEAR;
      monthIndex = 0;
    } else if (year > MAX_YEAR) {
      year = MAX_YEAR;
      monthIndex = 11;
    }
    if (monthIndex < 0) monthIndex = 0;
    if (monthIndex > 11) monthIndex = 11;

    state.currentYear = year;
    state.currentMonth = monthIndex;
    if (!keepSelectedDay) {
      state.selectedDate = { year: year, month: monthIndex, day: 1 };
    }
    if (state.lookupDateKey.indexOf(year + '-') !== 0) {
      state.lookupDateKey = EMS.formatDateKey(year, monthIndex, 1);
    }
    renderAll();
  }

  function setMonth(monthIndex, keepSelectedDay) {
    setYearAndMonth(state.currentYear, monthIndex, keepSelectedDay);
  }

  function stepMonth(delta) {
    var targetMonth = state.currentMonth + delta;
    var targetYear = state.currentYear;
    if (targetMonth < 0) {
      if (targetYear <= MIN_YEAR) return;
      targetYear -= 1;
      targetMonth = 11;
    } else if (targetMonth > 11) {
      if (targetYear >= MAX_YEAR) return;
      targetYear += 1;
      targetMonth = 0;
    }
    setYearAndMonth(targetYear, targetMonth);
  }

  function setActiveView(viewName) {
    state.activeView = viewName;
    renderAll();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function setMyScale(newScale) {
    if (EMS.SCALE_ORDER.indexOf(newScale) === -1) return;
    state.myScale = newScale;
    safeStorageSet(STORAGE_KEYS.myScale, newScale);
    if (state.compareScale === newScale) {
      state.compareScale = pickOtherScale(newScale);
      safeStorageSet(STORAGE_KEYS.compareScale, state.compareScale);
    }
    closeScaleModal();
    renderAll();
  }

  function openScaleModal() {
    renderScalePickerModal();
    els.scaleModalBackdrop.hidden = false;
    var dialog = els.scaleModalBackdrop.querySelector('.modal-dialog');
    activateFocusTrap(dialog, els.myScaleTrigger);
  }

  function closeScaleModal() {
    if (els.scaleModalBackdrop.hidden) return;
    els.scaleModalBackdrop.hidden = true;
    releaseFocusTrap();
  }

  function closeDaySheet() {
    if (els.daySheetBackdrop.hidden) return;
    els.daySheetBackdrop.hidden = true;
    releaseFocusTrap();
  }

  function handleNoteAction(container, actionType) {
    var card = container.querySelector('.note-editor-card');
    if (!card) return;
    var dateKey = card.getAttribute('data-note-date');
    if (!dateKey) return;

    if (actionType === 'clear') {
      delete state.personalNotes[dateKey];
    } else {
      var tagEl = card.querySelector('.js-note-tag');
      var textEl = card.querySelector('.js-note-text');
      var tagVal = tagEl ? tagEl.value : '';
      var textVal = textEl ? textEl.value.trim() : '';

      if (!tagVal && !textVal) {
        delete state.personalNotes[dateKey];
      } else {
        state.personalNotes[dateKey] = {
          tag: tagVal || 'nota',
          text: textVal
        };
      }
    }

    safeStorageSet(STORAGE_KEYS.personalNotes, JSON.stringify(state.personalNotes));
    renderAll({ openSheetOnMobile: false });
  }

  function downloadICS() {
    var content = EMS.generateICS(state.currentYear, state.myScale, {
      holidayOptions: getHolidayOptions(),
      personalNotes: state.personalNotes
    });
    var blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'escalas-ems-' + state.currentYear + '-escala-' + state.myScale.toLowerCase() + '.ics';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 1000);
  }

  function bindEvents() {
    els.myScaleTrigger.addEventListener('click', openScaleModal);
    els.closeScaleModalBtn.addEventListener('click', closeScaleModal);
    els.scaleModalBackdrop.addEventListener('click', function (e) {
      if (e.target === els.scaleModalBackdrop) closeScaleModal();
    });

    els.scalePickerGrid.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-pick-scale]');
      if (btn) setMyScale(btn.getAttribute('data-pick-scale'));
    });

    els.themeToggle.addEventListener('click', function () {
      state.theme = state.theme === 'light' ? 'dark' : 'light';
      safeStorageSet(STORAGE_KEYS.theme, state.theme);
      applyThemeAndScaleAttributes();
    });

    els.filterMineBtn.addEventListener('click', function () {
      state.viewFilter = 'mine';
      state.focusedScaleInAll = null;
      safeStorageSet(STORAGE_KEYS.viewFilter, 'mine');
      renderAll();
    });

    els.filterCompareBtn.addEventListener('click', function () {
      state.viewFilter = 'compare';
      state.focusedScaleInAll = null;
      safeStorageSet(STORAGE_KEYS.viewFilter, 'compare');
      renderAll();
    });

    els.filterAllBtn.addEventListener('click', function () {
      state.viewFilter = 'all';
      safeStorageSet(STORAGE_KEYS.viewFilter, 'all');
      renderAll();
    });

    els.legendStrip.addEventListener('click', function (e) {
      var cmpChip = e.target.closest('[data-compare-scale]');
      if (cmpChip) {
        var nextCmp = cmpChip.getAttribute('data-compare-scale');
        if (nextCmp && nextCmp !== state.myScale) {
          state.compareScale = nextCmp;
          safeStorageSet(STORAGE_KEYS.compareScale, nextCmp);
          renderAll();
        }
        return;
      }

      var chip = e.target.closest('[data-focus-scale]');
      if (!chip) return;
      var sc = chip.getAttribute('data-focus-scale');
      state.focusedScaleInAll = state.focusedScaleInAll === sc ? null : sc;
      renderLegend();
      renderCalendarGrid();
    });

    els.yearSelect.addEventListener('change', function () {
      var pickedYear = parseInt(els.yearSelect.value, 10);
      if (!isNaN(pickedYear)) {
        setYearAndMonth(pickedYear, state.currentMonth);
      }
    });

    document.addEventListener('click', function (e) {
      if (e.target && e.target.id === 'toggleYearLettersBtn') {
        state.showYearLetters = !state.showYearLetters;
        safeStorageSet(STORAGE_KEYS.showYearLetters, String(state.showYearLetters));
        renderYearView();
        return;
      }

      if (e.target && e.target.id === 'exportIcsBtn') {
        downloadICS();
        return;
      }

      var removeCustomBtn = e.target.closest('[data-remove-custom-holiday]');
      if (removeCustomBtn) {
        var remId = removeCustomBtn.getAttribute('data-remove-custom-holiday');
        state.customHolidays = state.customHolidays.filter(function (item) {
          return item.id !== remId;
        });
        safeStorageSet(STORAGE_KEYS.customHolidays, JSON.stringify(state.customHolidays));
        renderAll();
        return;
      }

      var viewBtn = e.target.closest('[data-view]');
      if (viewBtn) {
        setActiveView(viewBtn.getAttribute('data-view'));
        return;
      }

      var pill = e.target.closest('[data-month-index]');
      if (pill) {
        setMonth(parseInt(pill.getAttribute('data-month-index'), 10));
        return;
      }

      var openMonthCard = e.target.closest('[data-open-month]');
      if (openMonthCard) {
        state.activeView = 'month';
        setMonth(parseInt(openMonthCard.getAttribute('data-open-month'), 10));
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      var jumpBtn = e.target.closest('[data-jump-day]');
      if (jumpBtn) {
        var jy = parseInt(jumpBtn.getAttribute('data-jump-year'), 10);
        var jm = parseInt(jumpBtn.getAttribute('data-jump-month'), 10);
        var jd = parseInt(jumpBtn.getAttribute('data-jump-day'), 10);
        if (jy >= MIN_YEAR && jy <= MAX_YEAR) {
          state.activeView = 'month';
          state.currentYear = jy;
          state.currentMonth = jm;
          state.selectedDate = { year: jy, month: jm, day: jd };
          renderAll({ openSheetOnMobile: true, triggerEl: jumpBtn });
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
        return;
      }

      var cellBtn = e.target.closest('[data-cell-day]');
      if (cellBtn) {
        var cy = parseInt(cellBtn.getAttribute('data-cell-year'), 10);
        var cm = parseInt(cellBtn.getAttribute('data-cell-month'), 10);
        var cd = parseInt(cellBtn.getAttribute('data-cell-day'), 10);
        if (cy >= MIN_YEAR && cy <= MAX_YEAR) {
          state.currentYear = cy;
          state.currentMonth = cm;
        }
        state.selectedDate = { year: cy, month: cm, day: cd };
        renderAll({ openSheetOnMobile: true, triggerEl: cellBtn });
      }
    });

    // Save/Clear personal notes in desktop & mobile inspectors
    [els.desktopInspector, els.mobileSheetBody].forEach(function (container) {
      container.addEventListener('click', function (e) {
        if (e.target.closest('.js-note-save')) {
          handleNoteAction(container, 'save');
        } else if (e.target.closest('.js-note-clear')) {
          handleNoteAction(container, 'clear');
        }
      });
    });

    els.prevMonthBtn.addEventListener('click', function () {
      stepMonth(-1);
    });

    els.nextMonthBtn.addEventListener('click', function () {
      stepMonth(1);
    });

    els.quickJumpBtn.addEventListener('click', function () {
      if (realToday.year >= MIN_YEAR && realToday.year <= MAX_YEAR) {
        state.currentYear = realToday.year;
        state.currentMonth = realToday.month;
        state.selectedDate = { year: realToday.year, month: realToday.month, day: realToday.day };
        renderAll();
      } else {
        setYearAndMonth(2027, 0);
      }
    });

    els.closeDaySheetBtn.addEventListener('click', closeDaySheet);
    els.daySheetBackdrop.addEventListener('click', function (e) {
      if (e.target === els.daySheetBackdrop) closeDaySheet();
    });

    // Delegate guide inputs & custom holiday form
    els.guideContent.addEventListener('change', function (e) {
      if (e.target && e.target.id === 'dateLookupInput') {
        var val = e.target.value;
        if (val && /^\d{4}-\d{2}-\d{2}$/.test(val)) {
          state.lookupDateKey = val;
          renderLookupResult();
        }
        return;
      }

      if (e.target && e.target.id === 'spHortolandiaCheck') {
        state.includeSpHortolandia = Boolean(e.target.checked);
        safeStorageSet(STORAGE_KEYS.spHortolandia, String(state.includeSpHortolandia));
        renderAll();
      }
    });

    els.guideContent.addEventListener('submit', function (e) {
      if (e.target && e.target.id === 'customHolidayForm') {
        e.preventDefault();
        var dateEl = document.getElementById('customHolidayDate');
        var nameEl = document.getElementById('customHolidayName');
        var dateVal = dateEl ? dateEl.value : '';
        var nameVal = nameEl ? nameEl.value.trim() : '';
        if (!dateVal || !nameVal) return;

        state.customHolidays.push({
          id: dateVal + '-' + Date.now(),
          dateKey: dateVal,
          name: nameVal
        });
        safeStorageSet(STORAGE_KEYS.customHolidays, JSON.stringify(state.customHolidays));
        renderAll();
      }
    });

    // Touch swipe navigation on month grid
    var touchStartX = null;
    var touchStartY = null;
    els.calendarTouchArea.addEventListener('touchstart', function (e) {
      if (e.touches.length !== 1) return;
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
    }, { passive: true });

    els.calendarTouchArea.addEventListener('touchend', function (e) {
      if (touchStartX === null || e.changedTouches.length !== 1) return;
      var dx = e.changedTouches[0].clientX - touchStartX;
      var dy = e.changedTouches[0].clientY - touchStartY;
      touchStartX = null;
      touchStartY = null;
      if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.3) {
        if (dx < 0) stepMonth(1);
        else if (dx > 0) stepMonth(-1);
      }
    }, { passive: true });

    // Keyboard shortcuts + Focus Trap
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Tab' && focusTrapState.container) {
        var focusables = getFocusableElements(focusTrapState.container);
        if (focusables.length > 0) {
          var first = focusables[0];
          var last = focusables[focusables.length - 1];
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
        return;
      }

      if (e.key === 'Escape') {
        closeDaySheet();
        closeScaleModal();
        return;
      }

      if (state.activeView !== 'month') return;
      var tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (!els.scaleModalBackdrop.hidden || !els.daySheetBackdrop.hidden) return;

      if (e.key === 'ArrowLeft') {
        stepMonth(-1);
      } else if (e.key === 'ArrowRight') {
        stepMonth(1);
      }
    });
  }

  function registerServiceWorker() {
    if (
      'serviceWorker' in navigator &&
      (window.location.protocol === 'https:' ||
        window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1')
    ) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('./sw.js').catch(function () {
          // Ignore registration issues in restricted environments
        });
      });
    }
  }

  bindEvents();
  renderAll();
  registerServiceWorker();
}());
