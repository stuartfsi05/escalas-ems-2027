(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.EMSApp = api;
    api.initApp(root, root.document, root.EMSSchedule);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var MIN_YEAR = 2024;
  var MAX_YEAR = 2035;
  var SCALE_IDS = ['A', 'B', 'C', 'D'];

  var STORAGE_KEYS = {
    myScale: 'ems_myScale',
    compareScale: 'ems_compareScale',
    viewFilter: 'ems_viewFilter',
    theme: 'ems_theme',
    showYearLetters: 'ems_showYearLetters',
    yearDensity: 'ems_yearDensity',
    spHortolandia: 'ems_spHortolandia',
    customHolidays: 'ems_customHolidays',
    personalNotes: 'ems_personalNotes'
  };

  var LEGACY_STORAGE_KEYS = {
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

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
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

  function readMigratedStorage(storage, keyName, fallback) {
    var newKey = STORAGE_KEYS[keyName];
    var oldKey = LEGACY_STORAGE_KEYS[keyName];
    if (!storage || !newKey) return fallback;

    try {
      var val = storage.getItem(newKey);
      if (val !== null) return val;

      if (oldKey) {
        var legacyVal = storage.getItem(oldKey);
        if (legacyVal !== null) {
          try {
            storage.setItem(newKey, legacyVal);
          } catch (_writeErr) {
            // Ignore write errors in restricted storage contexts
          }
          return legacyVal;
        }
      }
      return fallback;
    } catch (_err) {
      return fallback;
    }
  }

  function writeStorage(storage, keyName, value) {
    var newKey = STORAGE_KEYS[keyName];
    if (!storage || !newKey) return;
    try {
      storage.setItem(newKey, value);
    } catch (_err) {
      // Ignore storage errors in restricted contexts
    }
  }

  function resolveJumpTarget(item, minYear, maxYear) {
    if (!item || !item.start) return null;
    if (item.start.year >= minYear && item.start.year <= maxYear) {
      return item.start;
    }
    if (item.end && item.end.year >= minYear && item.end.year <= maxYear) {
      return item.end;
    }
    return null;
  }

  function isValidDateKey(dateKey) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return false;
    var parts = dateKey.split('-');
    var y = parseInt(parts[0], 10);
    var m = parseInt(parts[1], 10);
    var d = parseInt(parts[2], 10);
    if (y < 1900 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
    var check = new Date(Date.UTC(y, m - 1, d));
    return check.getUTCFullYear() === y && check.getUTCMonth() === m - 1 && check.getUTCDate() === d;
  }

  function isOwnNoteTag(tag) {
    return typeof tag === 'string' && Object.prototype.hasOwnProperty.call(NOTE_TAGS, tag);
  }

  function sanitizeCustomHolidaysList(rawList) {
    if (!Array.isArray(rawList)) return [];
    var out = [];
    for (var i = 0; i < rawList.length; i += 1) {
      var item = rawList[i];
      if (!item || typeof item !== 'object') continue;
      var dateKey = String(item.dateKey || '').trim();
      var name = String(item.name || '').trim().slice(0, 50);
      if (!isValidDateKey(dateKey) || !name) continue;
      out.push({
        id: item.id ? String(item.id) : dateKey + '-' + i,
        dateKey: dateKey,
        name: name
      });
    }
    return out;
  }

  function sanitizePersonalNotesMap(rawMap) {
    if (!rawMap || typeof rawMap !== 'object' || Array.isArray(rawMap)) return {};
    var out = {};
    var keys = Object.keys(rawMap);
    for (var i = 0; i < keys.length; i += 1) {
      var k = keys[i];
      if (!isValidDateKey(k)) continue;
      var entry = rawMap[k];
      if (!entry || typeof entry !== 'object') continue;
      var tag = isOwnNoteTag(entry.tag) ? entry.tag : '';
      var text = String(entry.text || '').trim().slice(0, 120);
      if (!tag && !text) continue;
      out[k] = {
        tag: tag || 'nota',
        text: text
      };
    }
    return out;
  }

  function createBackupPayload(stateObj) {
    return {
      app: 'escalas-ems',
      version: 1,
      exportedAt: new Date().toISOString(),
      data: {
        myScale: stateObj.myScale,
        compareScale: stateObj.compareScale,
        theme: stateObj.theme,
        showYearLetters: Boolean(stateObj.showYearLetters),
        yearDensity: stateObj.yearDensity === 'detailed' ? 'detailed' : 'compact',
        includeSpHortolandia: Boolean(stateObj.includeSpHortolandia),
        customHolidays: sanitizeCustomHolidaysList(stateObj.customHolidays),
        personalNotes: sanitizePersonalNotesMap(stateObj.personalNotes)
      }
    };
  }

  function parseBackupPayload(rawText) {
    var parsed = typeof rawText === 'string' ? JSON.parse(rawText) : rawText;
    if (!parsed || typeof parsed !== 'object' || parsed.app !== 'escalas-ems' || !parsed.data || typeof parsed.data !== 'object') {
      throw new Error('Formato de backup inválido.');
    }
    var d = parsed.data;
    var myScale = SCALE_IDS.indexOf(d.myScale) !== -1 ? d.myScale : 'B';
    var compareScale = SCALE_IDS.indexOf(d.compareScale) !== -1 && d.compareScale !== myScale
      ? d.compareScale
      : SCALE_IDS[(SCALE_IDS.indexOf(myScale) + 1) % SCALE_IDS.length];
    var theme = d.theme === 'dark' ? 'dark' : 'light';

    return {
      myScale: myScale,
      compareScale: compareScale,
      theme: theme,
      showYearLetters: d.showYearLetters !== false,
      yearDensity: d.yearDensity === 'detailed' ? 'detailed' : 'compact',
      includeSpHortolandia: Boolean(d.includeSpHortolandia),
      customHolidays: sanitizeCustomHolidaysList(d.customHolidays),
      personalNotes: sanitizePersonalNotesMap(d.personalNotes)
    };
  }

  function initApp(win, doc, EMS) {
    if (!win || !doc || !EMS) return null;

    var storage = null;
    try {
      storage = win.localStorage;
    } catch (_err) {
      storage = null;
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

    function getPreferredTheme() {
      var stored = readMigratedStorage(storage, 'theme', null);
      if (stored === 'light' || stored === 'dark') return stored;
      if (win.matchMedia && win.matchMedia('(prefers-color-scheme: dark)').matches) {
        return 'dark';
      }
      return 'light';
    }

    var initialToday = getRealToday();
    var isTodayInRange = initialToday.year >= MIN_YEAR && initialToday.year <= MAX_YEAR;
    var initialYear = isTodayInRange ? initialToday.year : 2027;
    var initialMonth = isTodayInRange ? initialToday.month : 0;
    var initialDay = isTodayInRange ? initialToday.day : 1;

    var savedScale = readMigratedStorage(storage, 'myScale', 'B');
    if (EMS.SCALE_ORDER.indexOf(savedScale) === -1) savedScale = 'B';

    var savedCompare = readMigratedStorage(storage, 'compareScale', pickOtherScale(savedScale));
    if (EMS.SCALE_ORDER.indexOf(savedCompare) === -1 || savedCompare === savedScale) {
      savedCompare = pickOtherScale(savedScale);
    }

    var savedFilter = readMigratedStorage(storage, 'viewFilter', 'mine');
    if (savedFilter !== 'mine' && savedFilter !== 'compare' && savedFilter !== 'all') {
      savedFilter = 'mine';
    }

    var savedShowLetters = readMigratedStorage(storage, 'showYearLetters', 'true') !== 'false';
    var savedYearDensity = readMigratedStorage(storage, 'yearDensity', 'compact');
    if (savedYearDensity !== 'compact' && savedYearDensity !== 'detailed') {
      savedYearDensity = 'compact';
    }
    var savedSpHortolandia = readMigratedStorage(storage, 'spHortolandia', 'false') === 'true';
    var savedCustomHolidays = sanitizeCustomHolidaysList(
      safeJsonParse(readMigratedStorage(storage, 'customHolidays', '[]'), [])
    );
    var savedPersonalNotes = sanitizePersonalNotesMap(
      safeJsonParse(readMigratedStorage(storage, 'personalNotes', '{}'), {})
    );

    var state = {
      myScale: savedScale,
      compareScale: savedCompare,
      viewFilter: savedFilter,
      theme: getPreferredTheme(),
      showYearLetters: savedShowLetters,
      yearDensity: savedYearDensity,
      yearPreviewScale: savedScale,
      includeSpHortolandia: savedSpHortolandia,
      customHolidays: savedCustomHolidays,
      personalNotes: savedPersonalNotes,
      activeView: 'month',
      currentYear: initialYear,
      currentMonth: initialMonth,
      selectedDate: { year: initialYear, month: initialMonth, day: initialDay },
      focusedScaleInAll: null,
      lookupDateKey: EMS.formatDateKey(initialYear, initialMonth, initialDay)
    };

    var lastKnownTodayKey = EMS.formatDateKey(initialToday.year, initialToday.month, initialToday.day);

    var els = {
      html: doc.documentElement,
      themeColorMeta: doc.getElementById('themeColorMeta'),
      headerYearBadge: doc.getElementById('headerYearBadge'),
      myScaleTrigger: doc.getElementById('myScaleTrigger'),
      myScaleDot: doc.getElementById('myScaleDot'),
      myScaleValueText: doc.getElementById('myScaleValueText'),
      themeToggle: doc.getElementById('themeToggle'),
      filterMineBtn: doc.getElementById('filterMineBtn'),
      filterCompareBtn: doc.getElementById('filterCompareBtn'),
      filterAllBtn: doc.getElementById('filterAllBtn'),
      filterMineLabel: doc.getElementById('filterMineLabel'),
      filterCompareLabel: doc.getElementById('filterCompareLabel'),
      legendStrip: doc.getElementById('legendStrip'),
      prevMonthBtn: doc.getElementById('prevMonthBtn'),
      nextMonthBtn: doc.getElementById('nextMonthBtn'),
      yearSelect: doc.getElementById('yearSelect'),
      quickJumpBtn: doc.getElementById('quickJumpBtn'),
      currentMonthTitle: doc.getElementById('currentMonthTitle'),
      monthPills: doc.getElementById('monthPills'),
      monthSummaryCard: doc.getElementById('monthSummaryCard'),
      calendarGrid: doc.getElementById('calendarGrid'),
      calendarTouchArea: doc.getElementById('calendarTouchArea'),
      desktopInspector: doc.getElementById('desktopInspector'),
      yearHeaderCard: doc.getElementById('yearHeaderCard'),
      yearGrid: doc.getElementById('yearGrid'),
      guideContent: doc.getElementById('guideContent'),
      daySheetBackdrop: doc.getElementById('daySheetBackdrop'),
      closeDaySheetBtn: doc.getElementById('closeDaySheetBtn'),
      mobileSheetBody: doc.getElementById('mobileSheetBody'),
      scaleModalBackdrop: doc.getElementById('scaleModalBackdrop'),
      closeScaleModalBtn: doc.getElementById('closeScaleModalBtn'),
      scalePickerGrid: doc.getElementById('scalePickerGrid'),
      toastRegion: doc.getElementById('toastRegion'),
      pwaUpdateBanner: doc.getElementById('pwaUpdateBanner'),
      pwaUpdateReloadBtn: doc.getElementById('pwaUpdateReloadBtn'),
      pwaUpdateDismissBtn: doc.getElementById('pwaUpdateDismissBtn'),
      viewSections: {
        month: doc.getElementById('view-month'),
        year: doc.getElementById('view-year'),
        guide: doc.getElementById('view-guide')
      }
    };

    function populateYearSelect() {
      if (!els.yearSelect) return;
      var html = '';
      for (var y = MIN_YEAR; y <= MAX_YEAR; y += 1) {
        html += '<option value="' + y + '">' + y + '</option>';
      }
      els.yearSelect.innerHTML = html;
      els.yearSelect.value = String(state.currentYear);
    }

    function formatShortDate(dateObj) {
      return pad2(dateObj.day) + '/' + pad2(dateObj.month + 1);
    }

    function formatFullDate(year, monthIndex, day) {
      var dow = EMS.fromEpochDay(EMS.toEpochDay(year, monthIndex, day)).dow;
      return EMS.WEEKDAY_NAMES[dow] + ', ' + pad2(day) + ' de ' + EMS.MONTH_NAMES[monthIndex] + ' de ' + year;
    }

    function isDesktopViewport() {
      return win.matchMedia('(min-width: 960px)').matches;
    }

    function prefersReducedMotion() {
      return Boolean(win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches);
    }

    function getScrollBehavior() {
      return prefersReducedMotion() ? 'auto' : 'smooth';
    }

    function getHolidayOptions() {
      return {
        includeSpHortolandia: state.includeSpHortolandia,
        customHolidays: state.customHolidays
      };
    }

    function getActiveScales() {
      return EMS.getScalePalette(state.myScale);
    }

    function showToast(message) {
      if (!els.toastRegion || !message) return;
      els.toastRegion.innerHTML = '';
      var toast = doc.createElement('div');
      toast.className = 'toast-item';
      toast.textContent = message;
      els.toastRegion.appendChild(toast);
      win.setTimeout(function () {
        if (toast.parentNode === els.toastRegion) {
          els.toastRegion.removeChild(toast);
        }
      }, 3200);
    }

    function copyTextToClipboard(text, successMessage) {
      if (!text) return;
      if (win.navigator && win.navigator.clipboard && typeof win.navigator.clipboard.writeText === 'function') {
        win.navigator.clipboard.writeText(text).then(function () {
          showToast(successMessage || 'Copiado!');
        }).catch(function () {
          fallbackCopyText(text, successMessage);
        });
        return;
      }
      fallbackCopyText(text, successMessage);
    }

    function fallbackCopyText(text, successMessage) {
      try {
        var ta = doc.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        doc.body.appendChild(ta);
        ta.select();
        doc.execCommand('copy');
        doc.body.removeChild(ta);
        showToast(successMessage || 'Copiado!');
      } catch (_err) {
        showToast('Não foi possível copiar automaticamente.');
      }
    }

    function triggerDownload(filename, content, mimeType) {
      var blob = new win.Blob([content], { type: mimeType });
      var url = win.URL.createObjectURL(blob);
      var a = doc.createElement('a');
      a.href = url;
      a.download = filename;
      doc.body.appendChild(a);
      a.click();
      doc.body.removeChild(a);
      win.setTimeout(function () {
        win.URL.revokeObjectURL(url);
      }, 1000);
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
      focusTrapState.triggerEl = triggerEl || doc.activeElement;
      var focusables = getFocusableElements(container);
      if (focusables.length > 0) {
        win.setTimeout(function () {
          focusables[0].focus();
        }, 0);
      }
    }

    function releaseFocusTrap() {
      var trigger = focusTrapState.triggerEl;
      focusTrapState.container = null;
      focusTrapState.triggerEl = null;
      if (trigger && typeof trigger.focus === 'function' && doc.contains(trigger)) {
        trigger.focus();
      }
    }

    function applyThemeAndScaleAttributes() {
      els.html.setAttribute('data-theme', state.theme);
      els.html.setAttribute('data-my-scale', state.myScale);
      if (els.themeColorMeta) {
        els.themeColorMeta.setAttribute('content', state.theme === 'dark' ? '#0b1120' : '#f1f5f9');
      }

      els.myScaleDot.textContent = state.myScale;
      els.myScaleValueText.textContent = 'Escala ' + state.myScale;
      els.filterMineLabel.textContent = 'Minha (' + state.myScale + ')';
      els.filterCompareLabel.textContent = state.viewFilter === 'compare'
        ? state.myScale + ' vs ' + state.compareScale
        : 'Comparar';

      els.headerYearBadge.textContent = String(state.currentYear);
      els.yearSelect.value = String(state.currentYear);
      doc.title = 'Escalas de Folga EMS ' + state.currentYear;

      var yearSpans = doc.querySelectorAll('.js-year-text');
      for (var i = 0; i < yearSpans.length; i += 1) {
        yearSpans[i].textContent = String(state.currentYear);
      }

      var isMine = state.viewFilter === 'mine';
      var isCompare = state.viewFilter === 'compare';
      var isAll = state.viewFilter === 'all';
      els.filterMineBtn.classList.toggle('active', isMine);
      els.filterCompareBtn.classList.toggle('active', isCompare);
      els.filterAllBtn.classList.toggle('active', isAll);
      els.filterMineBtn.setAttribute('aria-pressed', String(isMine));
      els.filterCompareBtn.setAttribute('aria-pressed', String(isCompare));
      els.filterAllBtn.setAttribute('aria-pressed', String(isAll));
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

      var activeScales = getActiveScales();

      if (state.viewFilter === 'compare') {
        var cmpHtml = '<span style="font-weight:700;">Comparar ' + state.myScale + ' com:</span>';
        for (var c = 0; c < EMS.SCALE_ORDER.length; c += 1) {
          var cs = EMS.SCALE_ORDER[c];
          if (cs === state.myScale) continue;
          var cMeta = activeScales[cs];
          var isSelected = cs === state.compareScale;
          cmpHtml +=
            '<button type="button" class="scale-chip-btn' + (isSelected ? ' is-focused' : '') +
            '" aria-pressed="' + (isSelected ? 'true' : 'false') + '" data-compare-scale="' + cs + '">' +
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
        var meta = activeScales[s];
        var isFocused = state.focusedScaleInAll === s;
        var isDimmed = state.focusedScaleInAll !== null && !isFocused;
        var suffix = s === state.myScale ? ' (Minha)' : '';
        html +=
          '<button type="button" class="scale-chip-btn' +
          (isFocused ? ' is-focused' : '') +
          (isDimmed ? ' is-dimmed' : '') +
          '" aria-pressed="' + (isFocused ? 'true' : 'false') + '" data-focus-scale="' + s + '">' +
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
        activePill.scrollIntoView({ behavior: getScrollBehavior(), inline: 'center', block: 'nearest' });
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
      var shareBar =
        '<div class="summary-actions-row">' +
          '<button type="button" class="share-btn" data-share-month="true">Copiar folgas do mês (WhatsApp)</button>' +
        '</div>';

      if (state.viewFilter === 'mine') {
        var d = stats.details[state.myScale];
        var doublePairs = 0;
        var chipsHtml = '';

        for (var i = 0; i < d.items.length; i += 1) {
          var item = d.items[i];
          var jumpTarget = resolveJumpTarget(item, MIN_YEAR, MAX_YEAR);
          var jumpAttrs = jumpTarget
            ? ' data-jump-year="' + jumpTarget.year + '" data-jump-month="' + jumpTarget.month + '" data-jump-day="' + jumpTarget.day + '"'
            : '';

          if (item.kind === 'double') {
            doublePairs += 1;
            var startDow = EMS.WEEKDAY_SHORT[EMS.fromEpochDay(EMS.toEpochDay(item.start.year, item.start.month, item.start.day)).dow];
            var endDow = EMS.WEEKDAY_SHORT[EMS.fromEpochDay(EMS.toEpochDay(item.end.year, item.end.month, item.end.day)).dow];
            chipsHtml +=
              '<button type="button" class="off-chip"' + jumpAttrs + '>' +
              'Dupla: ' + startDow + ' ' + formatShortDate(item.start) + ' + ' + endDow + ' ' + formatShortDate(item.end) +
              '</button>';
          } else {
            var singleDow = EMS.WEEKDAY_SHORT[EMS.fromEpochDay(EMS.toEpochDay(item.start.year, item.start.month, item.start.day)).dow];
            chipsHtml +=
              '<button type="button" class="off-chip is-single"' + jumpAttrs + '>' +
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
          holidaysBar +
          shareBar;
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
          holidaysBar +
          shareBar;
        return;
      }

      var allHtml = '<div class="all-stats-grid">';
      for (var j = 0; j < EMS.SCALE_ORDER.length; j += 1) {
        var s = EMS.SCALE_ORDER[j];
        var isMine = s === state.myScale ? ' is-mine' : '';
        allHtml +=
          '<div class="all-stat-pill is-' + s + isMine + '">' +
          '<strong>' + stats.counts[s] + '</strong>' +
          '<span>Escala ' + s + (s === state.myScale ? ' ★' : '') + '</span>' +
          '</div>';
      }
      allHtml += '</div>' + holidaysBar + shareBar;
      els.monthSummaryCard.innerHTML = allHtml;
    }

    function renderCalendarGrid() {
      var realToday = getRealToday();
      lastKnownTodayKey = EMS.formatDateKey(realToday.year, realToday.month, realToday.day);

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
      var todayKey = lastKnownTodayKey;

      var html = '';
      for (var w = 0; w < weeks.length; w += 1) {
        for (var d = 0; d < 7; d += 1) {
          var cell = weeks[w][d];
          var classes = ['day-cell'];
          var isSelected = cell.dateKey === selectedKey;
          var isToday = cell.dateKey === todayKey;
          if (!cell.inCurrentMonth) classes.push('is-outside');
          if (isSelected) classes.push('is-selected');
          if (isToday) classes.push('is-today');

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
              classes.push('is-compare-other', 'is-other-' + state.compareScale);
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
            var tagObj = isOwnNoteTag(personalNote.tag) ? NOTE_TAGS[personalNote.tag] : null;
            var badgeLabel = tagObj ? tagObj.short : 'NOTA';
            noteBadgeHtml = '<span class="cell-note-badge" title="' + escapeHtml(personalNote.text || badgeLabel) + '">✎ ' + escapeHtml(badgeLabel) + '</span>';
          }

          html +=
            '<button type="button" role="gridcell" class="' + classes.join(' ') + '"' +
            ' aria-selected="' + (isSelected ? 'true' : 'false') + '"' +
            (isToday ? ' aria-current="date"' : '') +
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

    function updateSelectedCellInPlace() {
      var selectedKey = EMS.formatDateKey(
        state.selectedDate.year,
        state.selectedDate.month,
        state.selectedDate.day
      );
      var buttons = els.calendarGrid.querySelectorAll('.day-cell');
      for (var i = 0; i < buttons.length; i += 1) {
        var btn = buttons[i];
        var cy = parseInt(btn.getAttribute('data-cell-year'), 10);
        var cm = parseInt(btn.getAttribute('data-cell-month'), 10);
        var cd = parseInt(btn.getAttribute('data-cell-day'), 10);
        var match = EMS.formatDateKey(cy, cm, cd) === selectedKey;
        btn.classList.toggle('is-selected', match);
        btn.setAttribute('aria-selected', match ? 'true' : 'false');
      }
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
        if (holidayInfo.hasCustom && holidayInfo.type !== 'local') {
          hKicker += ' + Personalizado';
        }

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
        '<div class="inspector-header-row">' +
          '<h3 class="inspector-date-title">' + formatFullDate(year, monthIndex, day) + '</h3>' +
          '<button type="button" class="share-btn-sm inspector-share-btn" data-share-day="true" data-share-year="' + year + '" data-share-month="' + monthIndex + '" data-share-day-num="' + day + '">Copiar dia</button>' +
        '</div>' +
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
      var activeScales = getActiveScales();
      var activeYearScale = state.viewFilter === 'mine' ? state.yearPreviewScale : state.myScale;
      var yearStats = EMS.getYearStats(state.currentYear);
      var activeTotal = yearStats.totals[activeYearScale];
      var hOpts = getHolidayOptions();
      var allHolidays = EMS.getHolidaysForYear(state.currentYear, hOpts);
      var isCompact = state.yearDensity === 'compact';

      els.yearGrid.classList.toggle('is-compact', isCompact);

      var titleText = 'Visão Anual ' + state.currentYear + ' • Escala ' + activeYearScale;
      var subText = 'Semana sempre de Domingo a Sábado. ' + allHolidays.length + ' feriados/facultativos destacados com borda dourada.';
      var countText = activeTotal + ' folgas em ' + state.currentYear;

      if (state.viewFilter === 'compare') {
        titleText = 'Visão Anual ' + state.currentYear + ' • ' + state.myScale + ' vs ' + state.compareScale;
        subText = 'Compare suas folgas (' + state.myScale + ') com a Escala ' + state.compareScale + ' em todo o ano.';
        countText = state.myScale + ': ' + activeTotal + ' • ' + state.compareScale + ': ' + yearStats.totals[state.compareScale];
      } else if (state.viewFilter === 'all') {
        titleText = 'Visão Anual ' + state.currentYear + ' • Todas as Escalas';
        subText = 'Quartas-feiras mostram as duas escalas divididas em diagonal; feriados têm borda dourada.';
        countText = 'Total geral: ' + yearStats.grandTotal + ' folgas';
      }

      var yearOptionsHtml = '';
      for (var yOpt = MIN_YEAR; yOpt <= MAX_YEAR; yOpt += 1) {
        yearOptionsHtml += '<option value="' + yOpt + '"' + (yOpt === state.currentYear ? ' selected' : '') + '>' + yOpt + '</option>';
      }

      var scaleSwitcherHtml = '';
      if (state.viewFilter === 'mine') {
        scaleSwitcherHtml = '<div class="year-scale-switcher" role="group" aria-label="Selecionar escala na visão anual"><span class="year-scale-switcher-label">Escala:</span>';
        for (var si = 0; si < EMS.SCALE_ORDER.length; si += 1) {
          var scId = EMS.SCALE_ORDER[si];
          var isSel = scId === activeYearScale;
          var mineStar = scId === state.myScale ? ' ★' : '';
          scaleSwitcherHtml +=
            '<button type="button" class="year-scale-btn is-scale-' + scId + (isSel ? ' is-active' : '') + '"' +
            ' data-year-scale="' + scId + '" aria-pressed="' + (isSel ? 'true' : 'false') + '">' +
              '<span class="year-scale-dot is-' + scId + '"></span>' +
              'Escala ' + scId + mineStar +
            '</button>';
        }
        scaleSwitcherHtml += '</div>';
      }

      var totalPillClass = 'mini-month-count' + (state.viewFilter === 'mine' ? ' is-scale-' + activeYearScale : '');

      els.yearHeaderCard.innerHTML =
        '<div class="year-header-top">' +
          '<div class="year-header-text">' +
            '<h2 style="margin:0 0 4px;font-size:1.1rem;">' + titleText + '</h2>' +
            '<p style="margin:0;font-size:0.84rem;color:var(--text-muted);">' + subText + '</p>' +
          '</div>' +
          '<div class="year-nav-inline">' +
            '<button type="button" class="nav-arrow-btn year-nav-btn" data-year-step="-1" aria-label="Ano anterior"' + (state.currentYear <= MIN_YEAR ? ' disabled' : '') + '>‹</button>' +
            '<select id="yearViewSelect" class="year-select" aria-label="Selecionar ano na visão anual">' + yearOptionsHtml + '</select>' +
            '<button type="button" class="nav-arrow-btn year-nav-btn" data-year-step="1" aria-label="Próximo ano"' + (state.currentYear >= MAX_YEAR ? ' disabled' : '') + '>›</button>' +
          '</div>' +
        '</div>' +
        scaleSwitcherHtml +
        '<div class="year-controls-row">' +
          '<div class="year-density-group" role="group" aria-label="Modo da visão anual">' +
            '<button type="button" class="year-density-btn' + (isCompact ? ' is-active' : '') + '" data-year-density="compact" aria-pressed="' + (isCompact ? 'true' : 'false') + '">Ano completo</button>' +
            '<button type="button" class="year-density-btn' + (!isCompact ? ' is-active' : '') + '" data-year-density="detailed" aria-pressed="' + (!isCompact ? 'true' : 'false') + '">Detalhado</button>' +
          '</div>' +
          '<button type="button" id="toggleYearLettersBtn" class="toggle-pill-btn' + (state.showYearLetters ? ' is-on' : '') + '" aria-pressed="' + (state.showYearLetters ? 'true' : 'false') + '">' +
            (state.showYearLetters ? '✓ Letras visíveis' : 'Mostrar letras') +
          '</button>' +
          '<span class="' + totalPillClass + '" style="font-size:0.84rem;padding:6px 12px;">' + countText + '</span>' +
        '</div>';

      var gridHtml = '';
      for (var m = 0; m < 12; m += 1) {
        var daysInMonth = new Date(Date.UTC(state.currentYear, m + 1, 0)).getUTCDate();
        var firstDow = EMS.fromEpochDay(EMS.toEpochDay(state.currentYear, m, 1)).dow;
        var countLabel = state.viewFilter === 'mine'
          ? yearStats.months[m].counts[activeYearScale] + ' folgas'
          : (state.viewFilter === 'compare'
            ? state.myScale + ': ' + yearStats.months[m].counts[state.myScale] + ' | ' + state.compareScale + ': ' + yearStats.months[m].counts[state.compareScale]
            : yearStats.months[m].total + ' folgas');
        var shortCountLabel = state.viewFilter === 'mine'
          ? String(yearStats.months[m].counts[activeYearScale])
          : (state.viewFilter === 'compare'
            ? yearStats.months[m].counts[state.myScale] + '|' + yearStats.months[m].counts[state.compareScale]
            : String(yearStats.months[m].total));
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
            if (off.indexOf(activeYearScale) !== -1) {
              cls.push('is-all-' + activeYearScale);
              if (state.showYearLetters) {
                letterHtml = '<span class="mini-day-letter">' + activeYearScale + '</span>';
              }
            }
          } else if (state.viewFilter === 'compare') {
            var hasMy = off.indexOf(state.myScale) !== -1;
            var hasCmp = off.indexOf(state.compareScale) !== -1;
            if (hasMy && hasCmp) {
              cls.push('is-all-split');
              var myC = activeScales[state.myScale].color;
              var cmpC = activeScales[state.compareScale].color;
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
              cls.push('is-compare-other-' + state.compareScale);
              if (state.showYearLetters) {
                letterHtml = '<span class="mini-day-letter">' + state.compareScale + '</span>';
              }
            }
          } else {
            var focused = state.focusedScaleInAll;
            if (focused !== null) {
              if (off.indexOf(focused) !== -1) {
                cls.push('is-all-' + focused);
                if (state.showYearLetters) {
                  letterHtml = '<span class="mini-day-letter">' + focused + '</span>';
                }
              } else {
                if (off.length === 1) {
                  cls.push('is-all-' + off[0]);
                } else if (off.length === 2) {
                  cls.push('is-all-split');
                  var dc1 = activeScales[off[0]].color;
                  var dc2 = activeScales[off[1]].color;
                  styleAttr = ' style="background:linear-gradient(135deg,' + dc1 + ' 50%,' + dc2 + ' 50%);"';
                }
                cls.push('is-mini-dimmed');
              }
            } else {
              if (off.length === 1) {
                cls.push('is-all-' + off[0]);
                if (state.showYearLetters) {
                  letterHtml = '<span class="mini-day-letter">' + off[0] + '</span>';
                }
              } else if (off.length === 2) {
                cls.push('is-all-split');
                var c1 = activeScales[off[0]].color;
                var c2 = activeScales[off[1]].color;
                styleAttr = ' style="background:linear-gradient(135deg,' + c1 + ' 50%,' + c2 + ' 50%);"';
                if (state.showYearLetters) {
                  letterHtml = '<span class="mini-day-letter">' + off[0] + off[1] + '</span>';
                }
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

        var monthCountClass = 'mini-month-count' + (state.viewFilter === 'mine' ? ' is-scale-' + activeYearScale : '');

        gridHtml +=
          '<button type="button" class="mini-month-card" data-open-month="' + m + '">' +
            '<div class="mini-month-head">' +
              '<span class="mini-month-name"><span class="mm-full">' + EMS.MONTH_NAMES[m] + '</span><span class="mm-short">' + EMS.MONTH_SHORT[m] + '</span></span>' +
              '<span class="' + monthCountClass + '"><span class="mc-full">' + countLabel + '</span><span class="mc-short">' + shortCountLabel + '</span></span>' +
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
      var resultEl = doc.getElementById('dateLookupResult');
      if (!resultEl) return;

      var parts = state.lookupDateKey.split('-');
      if (parts.length !== 3) return;
      var y = parseInt(parts[0], 10);
      var m = parseInt(parts[1], 10) - 1;
      var d = parseInt(parts[2], 10);
      if (isNaN(y) || isNaN(m) || isNaN(d)) return;

      resultEl.innerHTML = buildDayInspectorMarkup(y, m, d, false);
    }

    function buildPersonalNotesSummaryHtml() {
      var prefix = state.currentYear + '-';
      var noteKeys = Object.keys(state.personalNotes).filter(function (k) {
        return k.indexOf(prefix) === 0;
      }).sort();

      if (!noteKeys.length) {
        return '<p class="note-empty-state">Nenhuma anotação cadastrada para ' + state.currentYear + '. Toque em qualquer dia no calendário para registrar férias, trocas ou turnos.</p>';
      }

      var html = '<div class="notes-summary-list">';
      for (var i = 0; i < noteKeys.length; i += 1) {
        var key = noteKeys[i];
        var note = state.personalNotes[key];
        var parts = key.split('-');
        var ny = parseInt(parts[0], 10);
        var nm = parseInt(parts[1], 10) - 1;
        var nd = parseInt(parts[2], 10);
        var dow = EMS.fromEpochDay(EMS.toEpochDay(ny, nm, nd)).dow;
        var tagObj = isOwnNoteTag(note.tag) ? NOTE_TAGS[note.tag] : NOTE_TAGS.nota;

        html +=
          '<div class="note-summary-item">' +
            '<button type="button" class="note-summary-main" data-jump-year="' + ny + '" data-jump-month="' + nm + '" data-jump-day="' + nd + '">' +
              '<div class="note-summary-head">' +
                '<span>' + pad2(nd) + '/' + pad2(nm + 1) + '/' + ny + ' (' + EMS.WEEKDAY_SHORT[dow] + ')</span>' +
                '<span class="note-tag-pill">' + escapeHtml(tagObj.label) + '</span>' +
              '</div>' +
              (note.text ? '<span class="note-summary-text">' + escapeHtml(note.text) + '</span>' : '') +
            '</button>' +
            '<button type="button" class="custom-holiday-remove-btn" data-remove-note-date="' + escapeHtml(key) + '">Remover</button>' +
          '</div>';
      }
      html += '</div>';
      return html;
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
        if (h.hasCustom && h.type !== 'local') {
          typeLabel += ' + Local';
        }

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
          '<h2>Exportar Agenda, Backup &amp; Feriados Locais</h2>' +
          '<p>Leve sua escala para o calendário do celular, salve um backup das suas anotações e ative feriados locais:</p>' +
          '<div class="tools-grid">' +
            '<div class="tool-box">' +
              '<h3>Exportar para Google / Apple Calendar (.ics)</h3>' +
              '<p style="margin-bottom:10px;">Gera um arquivo padrão <code>.ics</code> com todas as folgas da <strong>Escala ' + state.myScale + '</strong> em <strong>' + state.currentYear + '</strong> (incluindo suas anotações pessoais).</p>' +
              '<button type="button" id="exportIcsBtn" class="ics-export-btn">⬇ Baixar folgas de ' + state.currentYear + ' (.ics)</button>' +
              '<h3 style="margin-top:14px;">Backup das Preferências &amp; Anotações (.json)</h3>' +
              '<p style="margin-bottom:8px;">Salve ou restaure suas anotações, escala e feriados personalizados ao trocar de aparelho.</p>' +
              '<div class="backup-actions-row">' +
                '<button type="button" id="exportBackupBtn" class="btn-primary">Exportar backup (.json)</button>' +
                '<button type="button" id="importBackupBtn" class="btn-secondary">Importar backup</button>' +
                '<input type="file" id="importBackupInput" accept="application/json,.json" hidden aria-label="Selecionar arquivo de backup JSON">' +
              '</div>' +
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
          '<h2>Minhas Anotações em ' + state.currentYear + '</h2>' +
          '<p>Resumo de férias, trocas de folga, banco de horas e turnos registrados neste ano:</p>' +
          buildPersonalNotesSummaryHtml() +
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
      var tabButtons = doc.querySelectorAll('[data-view]');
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

    function selectDay(year, monthIndex, day, openSheetOnMobile, triggerEl) {
      var changedMonth = year !== state.currentYear || monthIndex !== state.currentMonth;
      if (year >= MIN_YEAR && year <= MAX_YEAR) {
        state.currentYear = year;
        state.currentMonth = monthIndex;
      }
      state.selectedDate = { year: year, month: monthIndex, day: day };

      if (changedMonth) {
        renderAll({ openSheetOnMobile: openSheetOnMobile, triggerEl: triggerEl });
      } else {
        updateSelectedCellInPlace();
        renderInspectors(Boolean(openSheetOnMobile), triggerEl);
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
      win.scrollTo({ top: 0, behavior: getScrollBehavior() });
    }

    function setMyScale(newScale) {
      if (EMS.SCALE_ORDER.indexOf(newScale) === -1) return;
      state.myScale = newScale;
      state.yearPreviewScale = newScale;
      writeStorage(storage, 'myScale', newScale);
      if (state.compareScale === newScale) {
        state.compareScale = pickOtherScale(newScale);
        writeStorage(storage, 'compareScale', state.compareScale);
      }
      closeScaleModal();
      renderAll();
      showToast('Escala atual alterada para Escala ' + newScale + '.');
    }

    function openScaleModal() {
      renderScalePickerModal();
      els.scaleModalBackdrop.hidden = false;
      els.myScaleTrigger.setAttribute('aria-expanded', 'true');
      var dialog = els.scaleModalBackdrop.querySelector('.modal-dialog');
      activateFocusTrap(dialog, els.myScaleTrigger);
    }

    function closeScaleModal() {
      if (els.scaleModalBackdrop.hidden) return;
      els.scaleModalBackdrop.hidden = true;
      els.myScaleTrigger.setAttribute('aria-expanded', 'false');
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

      var prevScrollTop = container.scrollTop;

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

      writeStorage(storage, 'personalNotes', JSON.stringify(state.personalNotes));
      renderCalendarGrid();
      renderInspectors(false);
      if (state.activeView === 'guide') {
        renderGuideView();
      }
      container.scrollTop = prevScrollTop;
      showToast(actionType === 'clear' ? 'Anotação removida.' : 'Anotação salva!');
    }

    function downloadICS() {
      var content = EMS.generateICS(state.currentYear, state.myScale, {
        holidayOptions: getHolidayOptions(),
        personalNotes: state.personalNotes
      });
      triggerDownload(
        'escalas-ems-' + state.currentYear + '-escala-' + state.myScale.toLowerCase() + '.ics',
        content,
        'text/calendar;charset=utf-8'
      );
      showToast('Agenda .ics baixada!');
    }

    function downloadBackup() {
      var realToday = getRealToday();
      var stamp = EMS.formatDateKey(realToday.year, realToday.month, realToday.day);
      var payload = createBackupPayload(state);
      triggerDownload(
        'escalas-ems-backup-' + stamp + '.json',
        JSON.stringify(payload, null, 2),
        'application/json;charset=utf-8'
      );
      showToast('Backup exportado!');
    }

    function persistAllStateToStorage() {
      writeStorage(storage, 'myScale', state.myScale);
      writeStorage(storage, 'compareScale', state.compareScale);
      writeStorage(storage, 'theme', state.theme);
      writeStorage(storage, 'showYearLetters', String(state.showYearLetters));
      writeStorage(storage, 'yearDensity', state.yearDensity);
      writeStorage(storage, 'spHortolandia', String(state.includeSpHortolandia));
      writeStorage(storage, 'customHolidays', JSON.stringify(state.customHolidays));
      writeStorage(storage, 'personalNotes', JSON.stringify(state.personalNotes));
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
        writeStorage(storage, 'theme', state.theme);
        applyThemeAndScaleAttributes();
      });

      els.filterMineBtn.addEventListener('click', function () {
        state.viewFilter = 'mine';
        state.focusedScaleInAll = null;
        writeStorage(storage, 'viewFilter', 'mine');
        renderAll();
      });

      els.filterCompareBtn.addEventListener('click', function () {
        state.viewFilter = 'compare';
        state.focusedScaleInAll = null;
        writeStorage(storage, 'viewFilter', 'compare');
        renderAll();
      });

      els.filterAllBtn.addEventListener('click', function () {
        state.viewFilter = 'all';
        writeStorage(storage, 'viewFilter', 'all');
        renderAll();
      });

      els.legendStrip.addEventListener('click', function (e) {
        var cmpChip = e.target.closest('[data-compare-scale]');
        if (cmpChip) {
          var nextCmp = cmpChip.getAttribute('data-compare-scale');
          if (nextCmp && nextCmp !== state.myScale) {
            state.compareScale = nextCmp;
            writeStorage(storage, 'compareScale', nextCmp);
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
        if (state.activeView === 'year') {
          renderYearView();
        }
      });

      els.yearSelect.addEventListener('change', function () {
        var pickedYear = parseInt(els.yearSelect.value, 10);
        if (!isNaN(pickedYear)) {
          setYearAndMonth(pickedYear, state.currentMonth);
        }
      });

      els.yearHeaderCard.addEventListener('change', function (e) {
        if (e.target && e.target.id === 'yearViewSelect') {
          var pickedYear = parseInt(e.target.value, 10);
          if (!isNaN(pickedYear)) {
            setYearAndMonth(pickedYear, state.currentMonth, true);
          }
        }
      });

      doc.addEventListener('click', function (e) {
        if (e.target && e.target.id === 'toggleYearLettersBtn') {
          state.showYearLetters = !state.showYearLetters;
          writeStorage(storage, 'showYearLetters', String(state.showYearLetters));
          renderYearView();
          return;
        }

        var yearScaleBtn = e.target.closest('[data-year-scale]');
        if (yearScaleBtn) {
          var pickedScale = yearScaleBtn.getAttribute('data-year-scale');
          if (EMS.SCALE_ORDER.indexOf(pickedScale) !== -1) {
            state.yearPreviewScale = pickedScale;
            renderYearView();
          }
          return;
        }

        var yearDensityBtn = e.target.closest('[data-year-density]');
        if (yearDensityBtn) {
          var pickedDensity = yearDensityBtn.getAttribute('data-year-density');
          if (pickedDensity === 'compact' || pickedDensity === 'detailed') {
            state.yearDensity = pickedDensity;
            writeStorage(storage, 'yearDensity', pickedDensity);
            renderYearView();
          }
          return;
        }

        var yearStepBtn = e.target.closest('[data-year-step]');
        if (yearStepBtn) {
          var stepDelta = parseInt(yearStepBtn.getAttribute('data-year-step'), 10);
          if (!isNaN(stepDelta)) {
            var nextYear = Math.max(MIN_YEAR, Math.min(MAX_YEAR, state.currentYear + stepDelta));
            if (nextYear !== state.currentYear) {
              setYearAndMonth(nextYear, state.currentMonth, true);
            }
          }
          return;
        }

        if (e.target && e.target.id === 'exportIcsBtn') {
          downloadICS();
          return;
        }

        if (e.target && e.target.id === 'exportBackupBtn') {
          downloadBackup();
          return;
        }

        if (e.target && e.target.id === 'importBackupBtn') {
          var inputEl = doc.getElementById('importBackupInput');
          if (inputEl) inputEl.click();
          return;
        }

        var shareMonthBtn = e.target.closest('[data-share-month]');
        if (shareMonthBtn) {
          var monthText = EMS.formatMonthShareText(
            state.currentYear,
            state.currentMonth,
            state.myScale,
            getHolidayOptions()
          );
          copyTextToClipboard(monthText, 'Folgas do mês copiadas para WhatsApp!');
          return;
        }

        var shareDayBtn = e.target.closest('[data-share-day]');
        if (shareDayBtn) {
          var sy = parseInt(shareDayBtn.getAttribute('data-share-year'), 10);
          var sm = parseInt(shareDayBtn.getAttribute('data-share-month'), 10);
          var sd = parseInt(shareDayBtn.getAttribute('data-share-day-num'), 10);
          var sKey = EMS.formatDateKey(sy, sm, sd);
          var dayText = EMS.formatDayShareText(
            sy,
            sm,
            sd,
            state.myScale,
            getHolidayOptions(),
            state.personalNotes[sKey]
          );
          copyTextToClipboard(dayText, 'Resumo do dia copiado!');
          return;
        }

        var removeNoteBtn = e.target.closest('[data-remove-note-date]');
        if (removeNoteBtn) {
          var noteKey = removeNoteBtn.getAttribute('data-remove-note-date');
          if (noteKey && state.personalNotes[noteKey]) {
            var scrollBeforeNote = win.scrollY;
            delete state.personalNotes[noteKey];
            writeStorage(storage, 'personalNotes', JSON.stringify(state.personalNotes));
            renderCalendarGrid();
            renderInspectors(false);
            if (state.activeView === 'guide') renderGuideView();
            win.scrollTo(0, scrollBeforeNote);
            showToast('Anotação removida.');
          }
          return;
        }

        var removeCustomBtn = e.target.closest('[data-remove-custom-holiday]');
        if (removeCustomBtn) {
          var remId = removeCustomBtn.getAttribute('data-remove-custom-holiday');
          var scrollBeforeHoliday = win.scrollY;
          state.customHolidays = state.customHolidays.filter(function (item) {
            return item.id !== remId;
          });
          writeStorage(storage, 'customHolidays', JSON.stringify(state.customHolidays));
          renderAll();
          win.scrollTo(0, scrollBeforeHoliday);
          showToast('Feriado personalizado removido.');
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
          win.scrollTo({ top: 0, behavior: getScrollBehavior() });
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
            win.scrollTo({ top: 0, behavior: getScrollBehavior() });
          }
          return;
        }

        var cellBtn = e.target.closest('[data-cell-day]');
        if (cellBtn) {
          var cy = parseInt(cellBtn.getAttribute('data-cell-year'), 10);
          var cm = parseInt(cellBtn.getAttribute('data-cell-month'), 10);
          var cd = parseInt(cellBtn.getAttribute('data-cell-day'), 10);
          selectDay(cy, cm, cd, true, cellBtn);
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
        var realToday = getRealToday();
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

      // Delegate guide inputs, backup import & custom holiday form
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
          var scrollBeforeCheck = win.scrollY;
          state.includeSpHortolandia = Boolean(e.target.checked);
          writeStorage(storage, 'spHortolandia', String(state.includeSpHortolandia));
          renderAll();
          win.scrollTo(0, scrollBeforeCheck);
          showToast(state.includeSpHortolandia ? 'Feriados de SP / Hortolândia ativados.' : 'Feriados de SP / Hortolândia desativados.');
          return;
        }

        if (e.target && e.target.id === 'importBackupInput') {
          var file = e.target.files && e.target.files[0];
          if (!file) return;
          if (file.size > 1024 * 1024) {
            showToast('Arquivo de backup muito grande (máx. 1 MB).');
            e.target.value = '';
            return;
          }
          var reader = new win.FileReader();
          reader.onload = function () {
            try {
              var imported = parseBackupPayload(String(reader.result || ''));
              state.myScale = imported.myScale;
              state.yearPreviewScale = imported.myScale;
              state.compareScale = imported.compareScale;
              state.theme = imported.theme;
              state.showYearLetters = imported.showYearLetters;
              state.yearDensity = imported.yearDensity;
              state.includeSpHortolandia = imported.includeSpHortolandia;
              state.customHolidays = imported.customHolidays;
              state.personalNotes = imported.personalNotes;
              persistAllStateToStorage();
              renderAll();
              showToast('Backup importado com sucesso!');
            } catch (_err) {
              showToast('Arquivo de backup inválido.');
            }
          };
          reader.onerror = function () {
            showToast('Erro ao ler o arquivo de backup.');
          };
          reader.readAsText(file, 'utf-8');
          e.target.value = '';
        }
      });

      els.guideContent.addEventListener('submit', function (e) {
        if (e.target && e.target.id === 'customHolidayForm') {
          e.preventDefault();
          var dateEl = doc.getElementById('customHolidayDate');
          var nameEl = doc.getElementById('customHolidayName');
          var dateVal = dateEl ? dateEl.value : '';
          var nameVal = nameEl ? nameEl.value.trim() : '';
          if (!dateVal || !nameVal) return;

          var duplicate = state.customHolidays.some(function (item) {
            return item.dateKey === dateVal && item.name.toLowerCase() === nameVal.toLowerCase();
          });
          if (duplicate) {
            showToast('Esse feriado já está cadastrado nesta data.');
            return;
          }

          var parts = dateVal.split('-');
          var existingOnDate = parts.length === 3
            ? EMS.getHolidayInfo(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10), getHolidayOptions())
            : null;

          var scrollBeforeSubmit = win.scrollY;
          state.customHolidays.push({
            id: dateVal + '-' + Date.now(),
            dateKey: dateVal,
            name: nameVal
          });
          writeStorage(storage, 'customHolidays', JSON.stringify(state.customHolidays));
          renderAll();
          win.scrollTo(0, scrollBeforeSubmit);
          showToast(
            existingOnDate
              ? 'Feriado adicionado (combinado com a data já existente).'
              : 'Feriado personalizado adicionado!'
          );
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

      // Refresh "Hoje" highlight if app stays open past midnight
      doc.addEventListener('visibilitychange', function () {
        if (doc.visibilityState !== 'visible') return;
        var realToday = getRealToday();
        var currentTodayKey = EMS.formatDateKey(realToday.year, realToday.month, realToday.day);
        if (currentTodayKey !== lastKnownTodayKey) {
          renderCalendarGrid();
        }
      });

      // Keyboard shortcuts + Focus Trap
      doc.addEventListener('keydown', function (e) {
        if (e.key === 'Tab' && focusTrapState.container) {
          var focusables = getFocusableElements(focusTrapState.container);
          if (focusables.length > 0) {
            var first = focusables[0];
            var last = focusables[focusables.length - 1];
            if (e.shiftKey && doc.activeElement === first) {
              e.preventDefault();
              last.focus();
            } else if (!e.shiftKey && doc.activeElement === last) {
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
        !win.navigator ||
        !('serviceWorker' in win.navigator) ||
        (win.location.protocol !== 'https:' &&
          win.location.hostname !== 'localhost' &&
          win.location.hostname !== '127.0.0.1')
      ) {
        return;
      }

      var waitingWorker = null;
      var awaitingUpdateReload = false;
      var didReload = false;

      function showUpdatePrompt(worker) {
        if (!worker || !els.pwaUpdateBanner) return;
        waitingWorker = worker;
        els.pwaUpdateBanner.hidden = false;
      }

      if (els.pwaUpdateReloadBtn) {
        els.pwaUpdateReloadBtn.addEventListener('click', function () {
          if (waitingWorker) {
            awaitingUpdateReload = true;
            waitingWorker.postMessage({ type: 'SKIP_WAITING' });
          }
        });
      }

      if (els.pwaUpdateDismissBtn) {
        els.pwaUpdateDismissBtn.addEventListener('click', function () {
          if (els.pwaUpdateBanner) {
            els.pwaUpdateBanner.hidden = true;
          }
        });
      }

      win.navigator.serviceWorker.addEventListener('controllerchange', function () {
        if (!awaitingUpdateReload || didReload) return;
        didReload = true;
        win.location.reload();
      });

      win.addEventListener('load', function () {
        win.navigator.serviceWorker.register('./sw.js').then(function (reg) {
          if (reg.waiting) {
            showUpdatePrompt(reg.waiting);
          }
          reg.addEventListener('updatefound', function () {
            var newWorker = reg.installing;
            if (!newWorker) return;
            newWorker.addEventListener('statechange', function () {
              if (newWorker.state === 'installed' && win.navigator.serviceWorker.controller) {
                showUpdatePrompt(newWorker);
              }
            });
          });
        }).catch(function () {
          // Ignore registration issues in restricted environments
        });
      });
    }

    populateYearSelect();
    bindEvents();
    renderAll();
    registerServiceWorker();

    return {
      state: state,
      renderAll: renderAll
    };
  }

  return {
    MIN_YEAR: MIN_YEAR,
    MAX_YEAR: MAX_YEAR,
    STORAGE_KEYS: STORAGE_KEYS,
    LEGACY_STORAGE_KEYS: LEGACY_STORAGE_KEYS,
    NOTE_TAGS: NOTE_TAGS,
    readMigratedStorage: readMigratedStorage,
    resolveJumpTarget: resolveJumpTarget,
    createBackupPayload: createBackupPayload,
    parseBackupPayload: parseBackupPayload,
    initApp: initApp
  };
}));
