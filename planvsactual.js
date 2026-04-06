/* global window, document */
(function () {
  'use strict';

  var DAYS = 31;
  var prodChartInstance = null;
  var dtChartInstance = null;
  var currentShiftKey = 'A';

  var DEFAULT_ROWS = [
    { key: 'plan', label: 'PLAN', type: 'number' },
    { key: 'achieved', label: 'ACHIEVED', type: 'number' },
    { key: 'successRate', label: 'SUCCESS RATE %', type: 'percent' },
    { key: 'totalAvlHours', label: 'TOTAL AVL. HOURS', type: 'minutes' },
    { key: 'totalDownHours', label: 'TOTAL DOWN HOURS', type: 'computed_minutes_sum' },
    { key: 'breakDown', label: 'BREAK DOWN', type: 'minutes' },
    { key: 'changeOver', label: 'CHANGE OVER', type: 'minutes' },
    { key: 'setting', label: 'SETTING', type: 'minutes' },
    { key: 'minorStoppage', label: 'MINOR STOPPAGE', type: 'minutes' },
    { key: 'measureAdj', label: 'MEASURE & ADJ.', type: 'minutes' },
    { key: 'reworkQc', label: 'REWORK/QC analysis', type: 'minutes' },
    { key: 'noMaterial', label: 'NO MATERIAL', type: 'minutes' },
    { key: 'noAirPower', label: 'NO AIR/ POWER', type: 'minutes' },
    { key: 'noOperator', label: 'NO OPERATOR', type: 'minutes' },
    { key: 'cleaningTpm', label: 'CLEANING /TPM', type: 'minutes' },
    { key: 'noPlan', label: 'NO PLAN', type: 'minutes' },
    { key: 'tea', label: 'TEA', type: 'minutes' },
    { key: 'npTrail', label: 'NP - TRAIL', type: 'minutes' },
    { key: 'pokaYoke', label: 'POKA-YOKE', type: 'minutes' },
    { key: 'meeting', label: 'MEETING', type: 'minutes' }
  ];

  function safeStr(v) { return typeof v === 'string' ? v : ''; }
  function safeNum(v, fallback) {
    var n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  }

  function ensureArrayLen(arr, len, fillVal) {
    var out = Array.isArray(arr) ? arr.slice(0) : [];
    while (out.length < len) out.push(fillVal);
    return out.slice(0, len);
  }

  function minutesToHours(mins) {
    var m = safeNum(mins, 0);
    if (!Number.isFinite(m) || m <= 0) return 0;
    return m / 60;
  }

  function fmtHours(hours) {
    var h = safeNum(hours, 0);
    if (!Number.isFinite(h) || h === 0) return '-';
    var rounded = Math.round(h * 100) / 100;
    return String(rounded);
  }

  function fmtHoursNumber(hours) {
    var h = safeNum(hours, 0);
    if (!Number.isFinite(h) || h <= 0) return 0;
    return Math.round(h * 100) / 100;
  }

  function fmtHoursFixed(hours) {
    var h = safeNum(hours, 0);
    if (!Number.isFinite(h) || h === 0) return '-';
    var rounded = Math.round(h * 100) / 100;
    return rounded.toFixed(2);
  }

  function fmtNumberCell(n) {
    var v = safeNum(n, 0);
    if (!Number.isFinite(v) || v === 0) return '-';
    // Show integers without decimals; otherwise keep up to 2 decimals
    if (Math.abs(v - Math.round(v)) < 1e-9) return String(Math.round(v));
    return String(Math.round(v * 100) / 100);
  }

  function fmtPercentCell(n) {
    var v = safeNum(n, 0);
    if (!Number.isFinite(v) || v === 0) return '-';
    return String(Math.round(v));
  }

  function readConfigForShift(shiftKey) {
    var content = window.BIContent ? window.BIContent.load() : {};
    var key = (shiftKey === 'B') ? 'B' : 'A';

    var cfg = null;
    if (content && content.production && content.production.planVsActualShifts && typeof content.production.planVsActualShifts === 'object') {
      cfg = content.production.planVsActualShifts[key] || null;
    }
    if (!cfg && content && content.production && content.production.planVsActual) {
      cfg = content.production.planVsActual;
    }
    if (!cfg || typeof cfg !== 'object') cfg = {};

    cfg.meta = cfg.meta && typeof cfg.meta === 'object' ? cfg.meta : {};
    cfg.meta.month = safeStr(cfg.meta.month) || 'JAN-2026';
    cfg.meta.shift = safeStr(cfg.meta.shift) || 'DAY SHIFT';
    cfg.meta.unit = safeStr(cfg.meta.unit) || '18 / SCS';
    cfg.meta.cell = safeStr(cfg.meta.cell) || 'BAL';

    cfg.y = cfg.y && typeof cfg.y === 'object' ? cfg.y : {};
    cfg.y.productionMax = safeNum(cfg.y.productionMax, 1000);
    cfg.y.downtimeMaxHours = safeNum(cfg.y.downtimeMaxHours, 8);

    cfg.rows = Array.isArray(cfg.rows) ? cfg.rows.slice(0) : [];
    var byKey = {};
    cfg.rows.forEach(function (r) {
      if (!r || typeof r !== 'object') return;
      if (typeof r.key !== 'string' || !r.key) return;
      byKey[r.key] = r;
    });

    cfg.rows = DEFAULT_ROWS.map(function (def) {
      var existing = byKey[def.key] || {};
      var values = ensureArrayLen(existing.values, DAYS, 0).map(function (v) { return safeNum(v, 0); });
      return {
        key: def.key,
        label: def.label,
        type: def.type,
        values: values
      };
    });

    return cfg;
  }

  function computeSuccessRateRow(cfg) {
    var planRow = cfg.rows.find(function (r) { return r.key === 'plan'; });
    var achievedRow = cfg.rows.find(function (r) { return r.key === 'achieved'; });
    var successRow = cfg.rows.find(function (r) { return r.key === 'successRate'; });
    if (!planRow || !achievedRow || !successRow) return;

    var out = [];
    for (var d = 0; d < DAYS; d++) {
      var plan = safeNum(planRow.values[d], 0);
      var ach = safeNum(achievedRow.values[d], 0);
      if (!Number.isFinite(plan) || plan <= 0) {
        out.push(0);
      } else {
        out.push((ach / plan) * 100);
      }
    }
    successRow.values = out;
  }

  function computeTotalDownRow(cfg) {
    var totalRow = cfg.rows.find(function (r) { return r.key === 'totalDownHours'; });
    if (!totalRow) return;

    var startIdx = cfg.rows.findIndex(function (r) { return r.key === 'breakDown'; });
    if (startIdx < 0) startIdx = 0;
    var downRows = cfg.rows.slice(startIdx).filter(function (r) { return r.type === 'minutes'; });

    var vals = [];
    for (var d = 0; d < DAYS; d++) {
      var sum = 0;
      downRows.forEach(function (r) { sum += safeNum(r.values[d], 0); });
      vals.push(sum);
    }
    totalRow.values = vals;
  }

  function setText(root, id, text) {
    if (!root) return;
    var el = null;
    if (root.querySelector) {
      el = root.querySelector('#' + id);
    } else if (id && typeof root.getElementById === 'function') {
      el = root.getElementById(id);
    }
    if (el) el.textContent = text;
  }

  function renderTable(root, cfg) {
    var thead = root && root.querySelector ? root.querySelector('#pvaThead') : null;
    var tbody = root && root.querySelector ? root.querySelector('#pvaTbody') : null;
    if (!thead || !tbody) return;

    thead.innerHTML = '';
    tbody.innerHTML = '';

    var tr0 = document.createElement('tr');
    var th0 = document.createElement('th');
    th0.className = 'pva-sticky-left';
    th0.textContent = 'DATE';
    tr0.appendChild(th0);
    for (var d = 1; d <= DAYS; d++) {
      var th = document.createElement('th');
      th.textContent = String(d);
      tr0.appendChild(th);
    }
    var thT = document.createElement('th');
    thT.className = 'pva-total-col';
    thT.textContent = 'TOTAL';
    tr0.appendChild(thT);
    thead.appendChild(tr0);

    cfg.rows.forEach(function (row) {
      var tr = document.createElement('tr');
      tr.dataset.key = row.key;

      var tdLabel = document.createElement('td');
      tdLabel.className = 'pva-sticky-left pva-row-label';
      tdLabel.textContent = row.label;
      tr.appendChild(tdLabel);

      var rowTotalMinutes = 0;
      var rowTotalNumber = 0;
      var rowTotalPercent = null;

      for (var i = 0; i < DAYS; i++) {
        var td = document.createElement('td');
        var raw = safeNum(row.values[i], 0);
        if (row.type === 'minutes' || row.type === 'computed_minutes_sum') {
          rowTotalMinutes += raw;
          td.textContent = fmtHoursFixed(minutesToHours(raw));
          td.className = 'pva-time-cell';
        } else if (row.type === 'percent') {
          td.textContent = fmtPercentCell(raw);
        } else {
          rowTotalNumber += raw;
          td.textContent = fmtNumberCell(raw);
        }
        tr.appendChild(td);
      }

      var tdTotal = document.createElement('td');
      tdTotal.className = 'pva-total-col pva-total-cell';
      if (row.type === 'minutes' || row.type === 'computed_minutes_sum') {
        // totals: keep numbers (show '-' if total is 0)
        tdTotal.textContent = fmtHoursFixed(minutesToHours(rowTotalMinutes));
      } else if (row.type === 'percent') {
        var planRow = cfg.rows.find(function (r) { return r.key === 'plan'; });
        var achievedRow = cfg.rows.find(function (r) { return r.key === 'achieved'; });
        if (planRow && achievedRow) {
          var sumPlan = 0;
          var sumAch = 0;
          for (var d = 0; d < DAYS; d++) {
            sumPlan += safeNum(planRow.values[d], 0);
            sumAch += safeNum(achievedRow.values[d], 0);
          }
          rowTotalPercent = sumPlan > 0 ? (sumAch / sumPlan) * 100 : 0;
        } else {
          rowTotalPercent = 0;
        }
        tdTotal.textContent = fmtPercentCell(rowTotalPercent);
      } else {
        tdTotal.textContent = fmtNumberCell(rowTotalNumber);
      }
      tr.appendChild(tdTotal);

      if (row.key === 'totalDownHours') tr.classList.add('pva-total-down-row');
      tbody.appendChild(tr);
    });
  }

  function buildCharts(root, cfg) {
    var prodCanvas = root && root.querySelector ? root.querySelector('#pvaProductionChart') : null;
    var dtCanvas = root && root.querySelector ? root.querySelector('#pvaDowntimeChart') : null;
    if (!prodCanvas || !dtCanvas || !window.Chart) return;

    // Avoid memory leaks / lag when switching shifts
    try {
      if (prodChartInstance) {
        prodChartInstance.destroy();
        prodChartInstance = null;
      }
      if (dtChartInstance) {
        dtChartInstance.destroy();
        dtChartInstance = null;
      }
    } catch (_) {}

    var labels = [];
    for (var i = 1; i <= DAYS; i++) labels.push(String(i));

    function rowVals(key) {
      var row = cfg.rows.find(function (r) { return r.key === key; });
      return row ? row.values.map(function (v) { return safeNum(v, 0); }) : ensureArrayLen([], DAYS, 0);
    }

    var plan = rowVals('plan');
    var achieved = rowVals('achieved');

    var totalDownMinutes = rowVals('totalDownHours');
    var totalDownHours = totalDownMinutes.map(function (m) {
      // numeric data rounded to 2 decimals for chart scale
      return fmtHoursNumber(minutesToHours(m));
    });

    var prodYMax = safeNum(cfg.y.productionMax, 1000);
    if (!Number.isFinite(prodYMax) || prodYMax <= 0) prodYMax = undefined;

    var dtYMax = safeNum(cfg.y.downtimeMaxHours, 8);
    if (!Number.isFinite(dtYMax) || dtYMax <= 0) dtYMax = undefined;

    function pointValueLabelPlugin(opts) {
      var options = opts || {};
      var color = typeof options.color === 'string' ? options.color : '#111';
      var fontSize = safeNum(options.fontSize, 10);
      var yOffset = safeNum(options.yOffset, 6);
      var hideZeros = options.hideZeros !== false;
      var formatter = typeof options.formatter === 'function' ? options.formatter : function (v) { return String(v); };

      return {
        id: 'pointValueLabels',
        afterDatasetsDraw: function (chart) {
          var ctx = chart.ctx;
          if (!ctx) return;
          ctx.save();
          ctx.fillStyle = color;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          ctx.font = '700 ' + fontSize + 'px Inter, system-ui, -apple-system, Segoe UI, Arial, sans-serif';

          chart.data.datasets.forEach(function (ds, dsIndex) {
            var meta = chart.getDatasetMeta(dsIndex);
            if (!meta || meta.hidden) return;
            meta.data.forEach(function (pt, i) {
              var raw = Array.isArray(ds.data) ? ds.data[i] : null;
              var v = safeNum(raw, 0);
              if (hideZeros && (!Number.isFinite(v) || v === 0)) return;
              if (!pt || typeof pt.x !== 'number' || typeof pt.y !== 'number') return;
              ctx.fillText(formatter(v), pt.x, pt.y - yOffset);
            });
          });
          ctx.restore();
        }
      };
    }

    prodChartInstance = new window.Chart(prodCanvas, {
      type: 'line',
      data: {
        labels: labels,
        datasets: [
          {
            label: 'PLAN',
            data: plan,
            borderColor: '#00b050',
            backgroundColor: '#00b050',
            borderWidth: 2,
            pointRadius: 3.5,
            pointBackgroundColor: '#00b050',
            tension: 0.25
          },
          {
            label: 'ACTUAL',
            data: achieved,
            borderColor: '#ff3040',
            backgroundColor: '#ff3040',
            borderWidth: 2,
            pointRadius: 3.5,
            pointBackgroundColor: '#ff3040',
            tension: 0.25
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            display: false
          },
          pointValueLabels: {}
        },
        scales: {
          x: { grid: { color: '#d7d7d7' }, ticks: { font: { size: 10 } } },
          y: {
            beginAtZero: true,
            max: prodYMax,
            suggestedMax: prodYMax,
            ticks: { stepSize: prodYMax ? Math.max(1, Math.ceil(prodYMax / 5)) : undefined, font: { size: 10 } },
            grid: { color: '#d7d7d7' }
          }
        }
      },
      plugins: [
        pointValueLabelPlugin({
          color: '#111',
          fontSize: 10,
          yOffset: 6,
          hideZeros: false,
          formatter: function (v) { return String(Math.round(v)); }
        })
      ]
    });

    dtChartInstance = new window.Chart(dtCanvas, {
      type: 'line',
      data: {
        labels: labels,
        datasets: [
          {
            label: 'DOWN HOURS (Hrs)',
            data: totalDownHours,
            borderColor: '#1f5fd6',
            backgroundColor: '#1f5fd6',
            borderWidth: 2,
            pointRadius: 3.5,
            pointBackgroundColor: '#1f5fd6',
            tension: 0.25
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false }, pointValueLabels: {} },
        scales: {
          x: { grid: { color: '#d7d7d7' }, ticks: { font: { size: 10 } } },
          y: {
            beginAtZero: true,
            max: dtYMax,
            suggestedMax: dtYMax,
            ticks: { stepSize: dtYMax ? Math.max(0.5, Math.ceil(dtYMax / 8 * 2) / 2) : undefined, font: { size: 10 } },
            grid: { color: '#d7d7d7' }
          }
        }
      },
      plugins: [
        pointValueLabelPlugin({
          color: '#111',
          fontSize: 10,
          yOffset: 6,
          hideZeros: false,
          formatter: function (v) {
            var n = safeNum(v, 0);
            if (!Number.isFinite(n) || n === 0) return '0.00';
            var rounded = Math.round(n * 100) / 100;
            return rounded.toFixed(2);
          }
        })
      ]
    });
  }

  function renderInto(root, shiftKey) {
    var cfg = readConfigForShift(shiftKey);
    computeTotalDownRow(cfg);
    computeSuccessRateRow(cfg);

    setText(root, 'pvaMonth', cfg.meta.month);
    setText(root, 'pvaShift', cfg.meta.shift);
    setText(root, 'pvaUnit', cfg.meta.unit);
    setText(root, 'pvaCell', cfg.meta.cell);

    renderTable(root, cfg);
    buildCharts(root, cfg);
  }

  // Public API for slide rendering
  window.BIPlanVsActual = {
    renderInto: renderInto
  };

  // Default render on page load (Shift from URL)
  (function boot() {
    var params = new URLSearchParams(window.location.search || '');
    var shiftParam = (params.get('shift') || '').toUpperCase();
    var shiftKey = (shiftParam === 'B' || shiftParam === '2') ? 'B' : 'A';
    currentShiftKey = shiftKey;
    renderInto(document, currentShiftKey);

    // Simple "slide" using keyboard: switch A/B on same page (safe for file:///)
    document.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        currentShiftKey = 'B';
        renderInto(document, currentShiftKey);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        currentShiftKey = 'A';
        renderInto(document, currentShiftKey);
      }
    });
  })();
})();

