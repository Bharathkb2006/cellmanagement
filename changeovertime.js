/* global window, document */
(function () {
  'use strict';

  var DAYS = 31;
  var COS = 6;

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
  function setText(id, text) {
    var el = document.getElementById(id);
    if (el) el.textContent = text;
  }
  function fmtCell(n) {
    var v = safeNum(n, 0);
    if (!Number.isFinite(v) || v === 0) return '-';
    if (Math.abs(v - Math.round(v)) < 1e-9) return String(Math.round(v));
    return String(Math.round(v * 100) / 100);
  }

  function readCfg() {
    var content = window.BIContent ? window.BIContent.load() : {};
    var cfg = content && content.production && content.production.changeOverTime ? content.production.changeOverTime : null;
    if (!cfg || typeof cfg !== 'object') cfg = {};

    cfg.meta = cfg.meta && typeof cfg.meta === 'object' ? cfg.meta : {};
    cfg.meta.month = safeStr(cfg.meta.month) || 'Jan-26';
    cfg.meta.shift = safeStr(cfg.meta.shift) || 'D/S';
    cfg.meta.unit = safeStr(cfg.meta.unit) || '18/SCS';
    cfg.meta.cell = safeStr(cfg.meta.cell) || 'BAL';

    cfg.yMax = safeNum(cfg.yMax, 75);

    cfg.rows = Array.isArray(cfg.rows) ? cfg.rows.slice(0) : [];
    while (cfg.rows.length < COS) cfg.rows.push(null);
    cfg.rows = cfg.rows.slice(0, COS).map(function (r, idx) {
      if (!r || typeof r !== 'object') r = {};
      var t = ensureArrayLen(r.t, DAYS, 0).map(function (v) { return safeNum(v, 0); });
      var a = ensureArrayLen(r.a, DAYS, 0).map(function (v) { return safeNum(v, 0); });
      return { label: 'C/O ' + (idx + 1), t: t, a: a };
    });

    return cfg;
  }

  function computeTotals(cfg) {
    var totalT = [];
    var totalA = [];
    for (var d = 0; d < DAYS; d++) {
      var sT = 0;
      var sA = 0;
      for (var i = 0; i < COS; i++) {
        sT += safeNum(cfg.rows[i].t[d], 0);
        sA += safeNum(cfg.rows[i].a[d], 0);
      }
      totalT.push(sT);
      totalA.push(sA);
    }
    return { totalT: totalT, totalA: totalA };
  }

  function renderTable(cfg) {
    var thead = document.getElementById('cotThead');
    var tbody = document.getElementById('cotTbody');
    if (!thead || !tbody) return;

    thead.innerHTML = '';
    tbody.innerHTML = '';

    var trH = document.createElement('tr');
    trH.innerHTML = '<th rowspan="2">DATE</th><th rowspan="2"></th>' +
      (function () {
        var s = '';
        for (var d = 1; d <= DAYS; d++) s += '<th>' + d + '</th>';
        return s;
      })();
    thead.appendChild(trH);

    // second header row just for spacing (like reference grid)
    var trH2 = document.createElement('tr');
    for (var k = 0; k < DAYS; k++) {
      var th = document.createElement('th');
      th.textContent = '';
      trH2.appendChild(th);
    }
    thead.appendChild(trH2);

    cfg.rows.forEach(function (row, idx) {
      // T row
      var trT = document.createElement('tr');
      trT.className = 'cot-row cot-row--t';
      trT.innerHTML = '<td class="cot-co-label" rowspan="2">' + row.label + '</td>' +
        '<td class="cot-ta-label">T</td>' +
        row.t.map(function (v) { return '<td>' + fmtCell(v) + '</td>'; }).join('');
      tbody.appendChild(trT);

      // A row
      var trA = document.createElement('tr');
      trA.className = 'cot-row cot-row--a';
      trA.innerHTML = '<td class="cot-ta-label">A</td>' +
        row.a.map(function (v) { return '<td>' + fmtCell(v) + '</td>'; }).join('');
      tbody.appendChild(trA);
    });

    var totals = computeTotals(cfg);
    var trTotT = document.createElement('tr');
    trTotT.className = 'cot-total-row';
    trTotT.innerHTML = '<td class="cot-co-label" colspan="2">TOTAL (T)</td>' +
      totals.totalT.map(function (v) { return '<td>' + fmtCell(v) + '</td>'; }).join('');
    tbody.appendChild(trTotT);

    var trTotA = document.createElement('tr');
    trTotA.className = 'cot-total-row';
    trTotA.innerHTML = '<td class="cot-co-label" colspan="2">TOTAL (A)</td>' +
      totals.totalA.map(function (v, idx) {
        var t = safeNum(totals.totalT[idx], 0);
        var a = safeNum(v, 0);
        var isOver = Number.isFinite(a) && Number.isFinite(t) && a > t && a !== 0;
        return '<td class="cot-total-a-cell' + (isOver ? ' cot-total-a-over' : '') + '">' + fmtCell(v) + '</td>';
      }).join('');
    tbody.appendChild(trTotA);
  }

  function stackTotalLabels(opts) {
    var options = opts || {};
    var color = typeof options.color === 'string' ? options.color : '#0f172a';
    var fontSize = safeNum(options.fontSize, 11);
    var yOffset = safeNum(options.yOffset, 6);
    return {
      id: 'barStackTotals',
      afterDatasetsDraw: function (chart) {
        var ctx = chart.ctx;
        if (!ctx) return;
        ctx.save();
        ctx.fillStyle = color;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.font = '800 ' + fontSize + 'px Inter, system-ui, -apple-system, Segoe UI, Arial, sans-serif';

        var totalDatasetIndex = chart.data.datasets.length - 1;
        var metaTop = chart.getDatasetMeta(totalDatasetIndex);
        if (!metaTop || metaTop.hidden) {
          metaTop = chart.getDatasetMeta(0);
        }
        var totals = options.totals || [];
        (metaTop && metaTop.data ? metaTop.data : []).forEach(function (bar, i) {
          var v = safeNum(totals[i], 0);
          if (!Number.isFinite(v) || v === 0) return;
          if (!bar || typeof bar.x !== 'number' || typeof bar.y !== 'number') return;
          ctx.fillText(String(v), bar.x, bar.y - yOffset);
        });
        ctx.restore();
      }
    };
  }

  function renderChart(cfg) {
    var canvas = document.getElementById('cotChart');
    if (!canvas || !window.Chart) return;

    var totals = computeTotals(cfg);
    var targetTotals = totals.totalT.map(function (v) { return safeNum(v, 0); });
    var actualTotals = totals.totalA.map(function (v) { return safeNum(v, 0); });
    var greenPart = actualTotals.map(function (a, i) {
      var t = safeNum(targetTotals[i], 0);
      return Math.max(0, Math.min(a, t));
    });
    var redPart = actualTotals.map(function (a, i) {
      var t = safeNum(targetTotals[i], 0);
      return Math.max(0, a - t);
    });
    var labels = [];
    for (var i = 1; i <= DAYS; i++) labels.push(String(i));

    var yMax = safeNum(cfg.yMax, 75);
    if (!Number.isFinite(yMax) || yMax <= 0) yMax = undefined;

    new window.Chart(canvas, {
      type: 'bar',
      data: {
        labels: labels,
        datasets: [
          {
            label: 'Actual (<= Target)',
            data: greenPart,
            backgroundColor: '#16a34a',
            borderColor: '#0b6b2c',
            borderWidth: 1.5,
            borderRadius: 4,
            barPercentage: 0.75,
            categoryPercentage: 0.85
          },
          {
            label: 'Actual (Over Target)',
            data: redPart,
            backgroundColor: '#dc2626',
            borderColor: '#991b1b',
            borderWidth: 1.5,
            borderRadius: 4,
            barPercentage: 0.75,
            categoryPercentage: 0.85
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false }
        },
        scales: {
          x: {
            stacked: true,
            grid: { color: 'rgba(2, 6, 23, 0.08)' },
            ticks: { font: { size: 10 } }
          },
          y: {
            beginAtZero: true,
            suggestedMax: yMax,
            max: yMax,
            ticks: { stepSize: yMax ? Math.max(5, Math.ceil(yMax / 5)) : undefined, font: { size: 10 } },
            grid: { color: 'rgba(2, 6, 23, 0.08)' },
            stacked: true
          }
        }
      },
      plugins: [stackTotalLabels({ fontSize: 11, yOffset: 6, totals: actualTotals })]
    });
  }

  function boot() {
    var cfg = readCfg();
    setText('cotMonth', cfg.meta.month);
    setText('cotShift', cfg.meta.shift);
    setText('cotUnit', cfg.meta.unit);
    setText('cotCell', cfg.meta.cell);
    renderChart(cfg);
    renderTable(cfg);
  }

  boot();
})();

