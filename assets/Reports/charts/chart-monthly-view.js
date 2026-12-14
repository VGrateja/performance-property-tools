/* ─────────────────────────────────────────────────────────────────────
   "Last 12 months" — a monthly view for three yearly report charts
   (2026-12-14). A pill at the top-right of the chart panel swaps the
   chart to the most recent 12 months the hub holds; "All years" puts
   the page's own yearly chart back. No hooks in the page's renderers:
     p3  Median Price    #chart-median-price
     p5  Stock vs DoM    #chart-stock-dom
     p10 Vacancy v Rent  [data-chart="vacancy-vs-rent"]

   Data (read on the first click, cached per region):
     forge_cl_suburbs  capital / lga rows → med3 (median price, 3-month),
                       listings1 (stock), dom (days on market). Same
                       columns and the same name → slug mapping
                       (slug + ALIAS) as scripts/sync-cotality-medians-
                       to-rdp.mjs, which writes the yearly charts'
                       current-year point, so the last month agrees.
     forge_cotality    'cot_rentvacancy_history' → rent + vacancy by month.
     rdp_raw_series    rba cash_rate, monthly (the Median Price rate line).

   Never shown or active with exportMode=1 / embed=1 (the PDF renderer and
   presentation embeds), in print, or in the report editor (body.edit-mode):
   those keep the yearly charts with their options untouched. Loaded only
   by tools/online-reports.html.
   ───────────────────────────────────────────────────────────────────── */
(function () {
  'use strict';
  var q = null;
  try { q = new URLSearchParams(location.search); } catch (e) { /* no location */ }
  var OFF = !!(q && (q.get('exportMode') === '1' || q.get('embed') === '1'));

  /* Copied from scripts/sync-cotality-medians-to-rdp.mjs — keep in step. */
  var ALIAS = { 'greater-hobart': 'hobart', 'greater-bendigo': 'bendigo', 'greater-geelong': 'geelong', 'central-coast-nsw': 'central-coast', 'port-macquarie-hastings': 'port-macquarie', 'greater-sydney': 'sydney', 'greater-perth': 'perth', 'central-coast': 'central-coast', 'tamworth-regional': 'tamworth' };
  var slugOf = function (s) { return String(s).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); };

  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var short = function (m) { return MON[+m.slice(5, 7) - 1] + ' ' + m.slice(2, 4); };   /* 'Oct 25' */
  var long = function (m) { return MON[+m.slice(5, 7) - 1] + ' ' + m.slice(0, 4); };    /* 'Oct 2025' */
  /* the 12 calendar months ending at `last` ('YYYY-MM') */
  function months12(last) {
    var y = +last.slice(0, 4), mo = +last.slice(5, 7), out = [];
    for (var i = 11; i >= 0; i--) { var d = new Date(Date.UTC(y, mo - 1 - i, 1)); out.push(d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0')); }
    return out;
  }
  var num = function (v) { return v == null || v === '' || isNaN(Number(v)) ? null : Number(v); };
  var MIN_MONTHS = 6;

  /* ── data, cached per region slug ─────────────────────────────────── */
  var cl = {}, rv = {}, cash = null;
  /* { months, H: { 'YYYY-MM': { med3, listings1, dom } }, U: {…} } or null */
  function loadCl(slug) {
    if (cl[slug]) return cl[slug];
    var m = (typeof REGION_MANIFEST !== 'undefined' && REGION_MANIFEST[slug]) || null;
    var p = (async function () {
      if (!m || !m.state) return null;
      var level = m.cluster === 'capital' ? 'capital' : 'lga';
      var r1 = await window.sb.from('forge_cl_suburbs').select('month,name,name_key')
        .eq('level', level).eq('state', m.state).eq('ptype', 'H').order('month', { ascending: false }).limit(400);
      if (r1.error) throw r1.error;
      var rows = r1.data || [];
      if (!rows.length) return null;
      var newest = rows[0].month;
      var hit = rows.filter(function (r) { return r.month === newest && (ALIAS[slugOf(r.name)] || slugOf(r.name)) === slug; })[0];
      if (!hit) return null;
      var ms = months12(newest);
      var r2 = await window.sb.from('forge_cl_suburbs').select('month,ptype,med3:metrics->med3,listings1:metrics->listings1,dom:metrics->dom')
        .eq('level', level).eq('state', m.state).eq('name_key', hit.name_key).in('ptype', ['H', 'U'])
        .gte('month', ms[0]).lte('month', newest);
      if (r2.error) throw r2.error;
      var out = { months: ms, H: {}, U: {} };
      (r2.data || []).forEach(function (r) { if (out[r.ptype]) out[r.ptype][r.month] = { med3: num(r.med3), listings1: num(r.listings1), dom: num(r.dom) }; });
      return out;
    })();
    cl[slug] = p;
    p.catch(function () { if (cl[slug] === p) delete cl[slug]; });   /* a failed read may be retried */
    return p;
  }
  /* { months, h: { 'YYYY-MM': { vr, rent } }, u: {…} } or null */
  function loadRv(slug) {
    if (rv[slug]) return rv[slug];
    var p = (async function () {
      var r = await window.sb.from('forge_cotality').select('r:data->regions->"' + slug + '"').eq('id', 'cot_rentvacancy_history').maybeSingle();
      if (r.error) throw r.error;
      var reg = r.data && r.data.r;
      if (!reg || typeof reg !== 'object') return null;
      var keys = Object.keys(reg).filter(function (k) { return /^\d{4}-\d{2}$/.test(k); }).sort();
      if (!keys.length) return null;
      var ms = months12(keys[keys.length - 1]), out = { months: ms, h: {}, u: {} };
      ms.forEach(function (k) { var e = reg[k] || {}; out.h[k] = e.h || {}; out.u[k] = e.u || {}; });
      return out;
    })();
    rv[slug] = p;
    p.catch(function () { if (rv[slug] === p) delete rv[slug]; });
    return p;
  }
  /* { 'YYYY-MM': cash rate % } — one small read, shared by every region */
  function loadCash(from) {
    if (cash) return cash;
    var p = (async function () {
      var r = await window.sb.from('rdp_raw_series').select('period,value')
        .eq('metric', 'cash_rate').eq('source', 'rba').eq('region_slug', 'australia').eq('freq', 'M')
        .gte('period', from + '-01').order('period').limit(100);
      if (r.error) throw r.error;
      var out = {};
      (r.data || []).forEach(function (row) { var v = num(row.value); if (v != null) out[String(row.period).slice(0, 7)] = +(v * 100).toFixed(2); });
      return out;
    })();
    cash = p;
    p.catch(function () { if (cash === p) cash = null; });
    return p;
  }

  /* ── shared option pieces (functions: the page's CHART_FONT / AXIS_FONT /
     LEGEND_FONT / baseGrid / cashRate* are declared after this file loads) ── */
  var tip = function () { return { backgroundColor: 'rgba(15,25,34,0.95)', borderColor: '#2a3a48', textStyle: { color: '#fff', fontFamily: CHART_FONT, fontSize: 12 } }; };
  var dot = function (c) { return '<span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:' + c + ';margin-right:6px"></span>'; };
  var nameStyle = function () { return { fontFamily: CHART_FONT, fontStyle: 'italic', fontSize: 10, color: '#2f3d4a', fontWeight: 500 }; };
  function monthAxis(ms, boundaryGap) {
    return {
      type: 'category', data: ms, boundaryGap: boundaryGap,
      axisLabel: Object.assign({}, AXIS_FONT, { interval: 0, formatter: short }),
      axisLine: { lineStyle: { color: '#6a7a88' } },
      axisTick: { alignWithLabel: true, lineStyle: { color: '#6a7a88' } },
    };
  }
  function caption(ms, second) {
    return { text: 'Monthly, ' + long(ms[0]) + ' to ' + long(ms[ms.length - 1]) + '. ' + second, left: 60, bottom: 2,
      textStyle: { fontFamily: CHART_FONT, fontSize: 11, fontStyle: 'italic', fontWeight: 500, color: '#2f3d4a' } };
  }
  var count = function (arr) { return arr.filter(function (v) { return v != null; }).length; };
  function lineSeries(name, color, data, extra) {
    return Object.assign({ name: name, type: 'line', symbol: 'circle', symbolSize: 8, showSymbol: false, emphasis: { scale: false }, connectNulls: false,
      lineStyle: { color: color, width: 2 }, itemStyle: { color: color }, data: data }, extra || {});
  }

  /* ── monthly options, one per chart (null = not enough data) ──────── */
  var BUILD = {
    'median-price': async function (slug) {
      var d = await loadCl(slug);
      if (!d) return null;
      var ms = d.months;
      var house = ms.map(function (k) { return d.H[k] ? d.H[k].med3 : null; });
      var unit = ms.map(function (k) { return d.U[k] ? d.U[k].med3 : null; });
      if (Math.max(count(house), count(unit)) < MIN_MONTHS) return null;
      var c = null;
      try { var cm = await loadCash(ms[0]); c = ms.map(function (k) { return cm[k] != null ? cm[k] : null; }); if (!count(c)) c = null; }
      catch (e) { console.warn('[monthly] cash rate', (e && e.message) || e); c = null; }   /* the price lines still draw */
      var money = function (v) { return v >= 1e6 ? '$' + (v / 1e6).toFixed(2) + 'M' : '$' + Math.round(v / 1000) + 'K'; };
      var legend = [{ name: 'Median House Price' }, { name: 'Median Unit Price' }];
      if (c) legend.push({ name: CASH_RATE_NAME });
      var yAxis = [{
        type: 'value', scale: true,
        axisLabel: Object.assign({}, AXIS_FONT, { formatter: function (v) { return v >= 1e6 ? (v / 1e6).toFixed(2).replace(/0$/, '') + 'm' : Math.round(v / 1000) + 'k'; } }),
        splitLine: { lineStyle: { color: 'rgba(0,0,0,0.06)' } },
        name: 'Median House Price | Median Unit Price', nameLocation: 'middle', nameGap: 45, nameRotate: 90, nameTextStyle: nameStyle(),
      }];
      var series = [lineSeries('Median House Price', '#0b1a24', house), lineSeries('Median Unit Price', '#d99759', unit)];
      if (c) {
        yAxis.push(Object.assign(cashRateAxis(c), { min: null, max: null, interval: null, scale: true }));
        series.push(cashRateSeries(c));
      }
      return {
        ppZoom: false, animation: false,
        grid: baseGrid({ top: 30, right: 25, bottom: 55, left: 60 }),
        title: caption(ms, 'Median price is the 3-month median.'),
        tooltip: Object.assign({ trigger: 'axis', axisPointer: { type: 'line', lineStyle: { color: '#6a7a88', type: 'dashed' } },
          formatter: function (params) {
            var lines = params.filter(function (p) { return (p.seriesName === 'Median House Price' || p.seriesName === 'Median Unit Price') && p.value != null; })
              .map(function (p) { return dot(p.color) + p.seriesName + ': <strong>' + money(Number(p.value)) + '</strong>'; });
            return '<div style="font-weight:700;margin-bottom:4px">' + long(params[0].axisValue) + '</div>' + lines.join('<br/>') + cashRateTooltipLine(params);
          } }, tip()),
        legend: { top: 4, left: 60, orient: 'horizontal', itemGap: 28, itemWidth: 22, itemHeight: 12, textStyle: LEGEND_FONT, data: legend },
        xAxis: monthAxis(ms, false),
        yAxis: yAxis,
        series: series,
      };
    },
    'stock-dom': async function (slug) {
      var d = await loadCl(slug);
      if (!d) return null;
      var ms = d.months, rnd = function (v) { return v == null ? null : Math.round(v); };
      var house = ms.map(function (k) { return d.H[k] ? rnd(d.H[k].listings1) : null; });
      var unit = ms.map(function (k) { return d.U[k] ? rnd(d.U[k].listings1) : null; });
      /* the yearly "Days on Market" line is the HOUSE series (R().stockDom ← adomHouse) */
      var dom = ms.map(function (k) { return d.H[k] ? rnd(d.H[k].dom) : null; });
      if (Math.max(count(house), count(unit), count(dom)) < MIN_MONTHS) return null;
      return {
        ppZoom: false, animation: false,
        grid: baseGrid({ top: 50, right: 50, bottom: 50, left: 60 }),
        title: caption(ms, 'Stock is listings in the month; days on market is the house median over 12 months.'),
        tooltip: Object.assign({ trigger: 'axis', axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(92,200,224,0.1)' } },
          formatter: function (params) {
            var lines = params.filter(function (p) { return p.value != null; }).map(function (p) {
              var v = Number(p.value);
              return dot(p.color) + p.seriesName + ': <strong>' + (p.seriesName === 'Days on Market' ? v + ' days' : v.toLocaleString()) + '</strong>';
            });
            return '<div style="font-weight:700;margin-bottom:4px">' + long(params[0].axisValue) + '</div>' + lines.join('<br/>');
          } }, tip()),
        legend: { top: 4, left: 60, orient: 'horizontal', itemGap: 28, itemWidth: 22, itemHeight: 12, textStyle: LEGEND_FONT,
          data: [{ name: 'House', icon: 'rect' }, { name: 'Unit', icon: 'rect' }, { name: 'Days on Market' }] },
        xAxis: monthAxis(ms, true),
        yAxis: [
          { type: 'value', min: 0, axisLabel: Object.assign({}, AXIS_FONT, { formatter: function (v) { return v >= 1000 ? (v / 1000) + 'k' : v; } }),
            splitLine: { lineStyle: { color: 'rgba(0,0,0,0.05)' } }, name: 'House | Unit', nameLocation: 'middle', nameGap: 50, nameRotate: 90, nameTextStyle: nameStyle() },
          { type: 'value', scale: true, axisLabel: AXIS_FONT, splitLine: { show: false },
            name: 'Days on Market', nameLocation: 'middle', nameGap: 40, nameRotate: 90, nameTextStyle: nameStyle() },
        ],
        series: [
          { name: 'House', type: 'bar', data: house, itemStyle: { color: '#5cc8e0' }, barGap: '10%', barCategoryGap: '35%' },
          { name: 'Unit', type: 'bar', data: unit, itemStyle: { color: '#bcc3c8' } },
          lineSeries('Days on Market', '#0b1a24', dom, { yAxisIndex: 1 }),
        ],
      };
    },
    'vacancy-vs-rent': async function (slug) {
      var d = await loadRv(slug);
      if (!d) return null;
      var T = window.PpaCharts.theme, ms = d.months;
      var rentH = ms.map(function (k) { var v = num(d.h[k].rent); return v == null ? null : Math.round(v); });
      var rentU = ms.map(function (k) { var v = num(d.u[k].rent); return v == null ? null : Math.round(v); });
      /* the yearly line is the house vacancy rate (sync: vacancy_rate ← vacHouse); stored as a percent */
      var vac = ms.map(function (k) { var v = num(d.h[k].vr); return v == null ? null : +v.toFixed(2); });
      if (Math.max(count(rentH), count(rentU), count(vac)) < MIN_MONTHS) return null;
      return {
        ppZoom: false, animation: false,
        grid: { top: 50, right: 60, bottom: 50, left: 65 },
        title: caption(ms, 'Rents are median asking rents; the vacancy rate is for houses.'),
        tooltip: window.PpaCharts.tooltipBase({ trigger: 'axis', axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(92,200,224,0.1)' } },
          formatter: function (params) {
            var lines = params.filter(function (p) { return p.value != null; }).map(function (p) {
              var v = Number(p.value);
              return dot(p.color) + p.seriesName + ': <strong>' + (p.seriesName === 'Vacancy Rate' ? v.toFixed(1) + '%' : '$' + v.toLocaleString()) + '</strong>';
            });
            return '<div style="font-weight:700;margin-bottom:4px">' + long(params[0].axisValue) + '</div>' + lines.join('<br/>');
          } }),
        legend: window.PpaCharts.standardLegend([{ name: 'Rent House', icon: 'rect' }, { name: 'Rent Unit', icon: 'rect' }, { name: 'Vacancy Rate' }]),
        xAxis: monthAxis(ms, true),
        yAxis: [
          { type: 'value', min: 0, axisLabel: Object.assign({}, T.axis, { formatter: function (v) { return '$' + v; } }),
            splitLine: { lineStyle: { color: T.colors.grid } }, name: 'Rent House | Rent Unit', nameLocation: 'middle', nameGap: 50, nameRotate: 90, nameTextStyle: T.axisName },
          { type: 'value', scale: true, axisLabel: Object.assign({}, T.axis, { formatter: function (v) { return v + '%'; } }),
            splitLine: { show: false }, name: 'Vacancy Rate', nameLocation: 'middle', nameGap: 35, nameRotate: 90, nameTextStyle: T.axisName },
        ],
        series: [
          { name: 'Rent House', type: 'bar', data: rentH, itemStyle: { color: T.colors.houseBar }, barGap: '10%', barCategoryGap: '35%' },
          { name: 'Rent Unit', type: 'bar', data: rentU, itemStyle: { color: T.colors.unitBar } },
          lineSeries('Vacancy Rate', T.colors.house, vac, { yAxisIndex: 1 }),
        ],
      };
    },
  };
  /* button's right edge: the plot's right edge (panel padding 18 + grid.right); Median Price
     sits left of its "Interest rate" axis name */
  var RIGHT = { 'median-price': 110, 'stock-dom': 68, 'vacancy-vs-rent': 78 };

  var SEL = { 'median-price': '#chart-median-price', 'stock-dom': '#chart-stock-dom', 'vacancy-vs-rent': '[data-chart="vacancy-vs-rent"]' };

  /* ── the button + the monthly layer ───────────────────────────────────
     The monthly chart is its own ECharts instance in a layer laid over the
     yearly chart, which is only hidden (visibility), never re-set or disposed.
     "All years" removes the layer, so the yearly chart comes back exactly as
     it was; a page re-render while the monthly layer is up still updates the
     yearly chart underneath. */
  var NODATA = 'No monthly data for this market';
  var noData = {};    /* key → true (a tab shows one region for its whole life) */
  function css() {
    if (document.getElementById('pp-monthly-css')) return;
    var st = document.createElement('style');
    st.id = 'pp-monthly-css';
    st.textContent =
      '.pp-monthly-btn{position:absolute;top:12px;z-index:6;font:700 11px/1.2 "Montserrat",system-ui,sans-serif;letter-spacing:.04em;padding:5px 11px;border-radius:999px;border:0;background:rgba(23,27,36,.88);color:#fff;cursor:pointer;box-shadow:0 1px 4px rgba(0,0,0,.2)}' +
      '.pp-monthly-btn:hover:not(:disabled){background:#00A0B4}' +
      '.pp-monthly-btn:disabled{opacity:.45;cursor:default}' +
      '.pp-monthly-chart{position:absolute;z-index:1}' +
      '.pp-monthly-under{visibility:hidden}' +
      'body.edit-mode .pp-monthly-btn,body.edit-mode .pp-monthly-chart{display:none!important}body.edit-mode .pp-monthly-under{visibility:visible!important}' +
      '@media print{.pp-monthly-btn,.pp-monthly-chart{display:none!important}.pp-monthly-under{visibility:visible!important}}';
    (document.head || document.documentElement).appendChild(st);
  }
  function label(b, on, key) {
    var none = !!noData[key];
    b.textContent = on ? 'All years' : 'Last 12 months';
    b.disabled = none;
    b.title = none ? NODATA : (on ? 'Back to the yearly chart' : 'Show the most recent 12 months');
  }
  function addButtons() {
    css();
    Object.keys(SEL).forEach(function (key) {
      var el = document.querySelector(SEL[key]), panel = el && el.parentNode;
      if (!panel || panel.querySelector('.pp-monthly-btn')) return;
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'pp-monthly-btn';
      b.setAttribute('data-key', key);
      b.style.right = RIGHT[key] + 'px';
      label(b, false, key);
      panel.appendChild(b);
    });
  }
  var busy = function () { return !!(document.body && document.body.classList.contains('edit-mode')); };
  var layerOf = function (panel) { return panel.querySelector('.pp-monthly-chart'); };

  function toYearly(b) {
    var panel = b.parentNode, layer = layerOf(panel), el = panel.querySelector(SEL[b.getAttribute('data-key')]);
    if (layer) { var inst = echarts.getInstanceByDom(layer); if (inst) inst.dispose(); layer.remove(); }
    if (el) el.classList.remove('pp-monthly-under');
    label(b, false, b.getAttribute('data-key'));
  }
  async function toMonthly(b) {
    var key = b.getAttribute('data-key'), panel = b.parentNode, slug = typeof ACTIVE_REGION !== 'undefined' ? ACTIVE_REGION : '';
    if (busy() || noData[key] || !window.sb || b.getAttribute('data-loading')) return;
    b.setAttribute('data-loading', '1'); b.disabled = true; b.textContent = 'Loading\u2026';
    var opt = null, failed = false;
    try { opt = await BUILD[key](slug); }
    catch (e) { failed = true; console.warn('[monthly]', key, (e && e.message) || e); }   /* a failed read leaves the yearly chart as it is */
    b.removeAttribute('data-loading');
    var el = panel.querySelector(SEL[key]);
    if (!opt || !el || !b.isConnected || busy()) { if (!opt && !failed) noData[key] = true; label(b, false, key); return; }
    /* the yearly chart comes back unzoomed */
    var yr = echarts.getInstanceByDom(el);
    try { if (yr) yr.dispatchAction({ type: 'dataZoom', dataZoomId: 'pp-zoom', start: 0, end: 100 }); } catch (e) { /* not zoomable */ }
    var layer = document.createElement('div');
    layer.className = 'pp-monthly-chart';
    layer.style.cssText = 'left:' + el.offsetLeft + 'px;top:' + el.offsetTop + 'px;width:' + el.offsetWidth + 'px;height:' + el.offsetHeight + 'px';
    panel.insertBefore(layer, b);
    try { echarts.init(layer, null, { renderer: 'svg' }).setOption(opt); }
    catch (e) { console.warn('[monthly] draw', e); toYearly(b); return; }
    el.classList.add('pp-monthly-under');
    label(b, true, key);
  }

  if (!OFF) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addButtons); else addButtons();
    document.addEventListener('click', function (e) {
      var b = e.target && e.target.closest && e.target.closest('.pp-monthly-btn');
      if (!b) return;
      e.preventDefault(); e.stopPropagation();
      if (b.disabled) return;
      if (layerOf(b.parentNode)) toYearly(b); else toMonthly(b);
    });
    /* the editor and print always see the yearly charts */
    var allYearly = function () { document.querySelectorAll('.pp-monthly-btn').forEach(function (b) { if (layerOf(b.parentNode)) toYearly(b); }); };
    window.addEventListener('beforeprint', allYearly);
    var watch = function () {
      new MutationObserver(function () { if (busy()) allYearly(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    };
    if (document.body) watch(); else document.addEventListener('DOMContentLoaded', watch);
  }
})();
