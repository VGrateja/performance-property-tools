/* ──────────────────────────────────────────────────────────────────────
   Compare markets (2026-12-28): the deck-look median house price chart for
   presentation slides, with chips that add, remove or replace the markets
   it compares.

   A National "median price" chart overlay (source national p3 or p4) opts
   in with ONE extra field, kept beside its normal report source, so a
   builder that does not know the field still draws the report chart:

     o.compare = { markets:[slug, …],            the markets, in chip order
                   slot:{ slug:n },              each market's colour slot
                   data:{ slug:{years,values} } }   history for markets the
                                                 National snapshot lacks

   The eight capitals and four regions the National report carries are read
   straight from the chart's own stored snapshot (o.spec.data), which the
   builder already refreshes on open. Any other market comes from its own
   regional report snapshot through api.priceHistory(); the two sources hold
   the same series for the twelve they share (checked 2026-12-28).

   Look: Montserrat, the brand palette in a colour-blind checked order, and
   the RBA cash rate on the same plot as a soft grey stepped band behind the
   price lines. Its scale reads in % just inside the left edge, on the
   price gridlines, so the band is never mistaken for another market.

   Edit mode saves a change with the deck. Present and view mode keep it for
   the session only. PresStage owns the hooks (specFor, afterRender, keys).
   ────────────────────────────────────────────────────────────────────── */
(function () {
  'use strict';

  var MODULE = 'compare-markets', CASH = 'RBA cash rate', MAX = 7;
  /* brand primary + tone-ramp steps: teal, yellow 700, purple 600, green 600,
     cobalt 500, red 500, celestial 600. This order passes the palette check on
     white (adjacent pairs, all three colour-blind simulations); yellow's low
     contrast is covered by the name at the end of every line. */
  var PALETTE = ['#00A0B4', '#E08A00', '#AB36AB', '#5E9B46', '#233AE7', '#E72347', '#318DD8'];
  var INK = '#171B24', MUTE = '#63666A', RATE = 'rgba(23,27,36,0.5)', GRID = 'rgba(26,40,56,0.18)', FONT = 'Montserrat, Arial, sans-serif';
  /* same events, same words, as the National report chart */
  var EVENTS = [[1982, 'Severe Recession'], [1991, 'Major Recession'], [2001, 'Dot Com Crash'], [2008, 'GFC'], [2020, 'Covid-19']];
  /* market slug → the National snapshot's column prefix */
  var NAT = { sydney: 'nsw', melbourne: 'vic', brisbane: 'qld', adelaide: 'sa', perth: 'wa', hobart: 'tas', canberra: 'act', darwin: 'nt',
              'sunshine-coast': 'sunshineCoast', 'gold-coast': 'goldCoast', 'central-coast': 'centralCoast', geelong: 'geelong' };
  var DEFAULTS = { p3: ['sydney', 'perth', 'melbourne', 'brisbane', 'adelaide'],
                   p4: ['darwin', 'canberra', 'hobart', 'sunshine-coast', 'gold-coast', 'central-coast', 'geelong'] };

  var api = null, temp = {}, hist = null, histP = null, pop = null, refreshed = false;

  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function isEdit() { return !!(api && api.isEdit()) && !document.body.classList.contains('pres-exporting'); }
  function eligible(o) { return !!(o && o.type === 'chart' && o.spec && o.source && o.source.slug === 'national' && DEFAULTS[o.source.pageId]); }
  function cfg(o) { return (o && eligible(o) && ((!isEdit() && temp[o.id]) || o.compare)) || null; }   /* Edit mode always shows what is saved */
  function regions() { return ((api && api.regions()) || []).filter(function (r) { return r && r.cluster !== 'Research Reports'; }); }
  function nameOf(slug) {
    var all = regions(); for (var i = 0; i < all.length; i++) if (all[i].slug === slug) return all[i].name;
    return (hist && hist[slug] && hist[slug].name) || String(slug).replace(/-/g, ' ').replace(/\b[a-z]/g, function (c) { return c.toUpperCase(); });
  }
  function slotOf(c, slug) { return (c.slot && c.slot[slug] != null) ? c.slot[slug] : Math.max(0, c.markets.indexOf(slug)); }
  function money(v) {
    var a = Math.abs(v);
    if (a >= 1e6) return '$' + (v / 1e6).toFixed(2).replace(/0$/, '') + 'm';
    if (a >= 1e3) return '$' + Math.round(v / 1e3) + 'k';
    return '$' + Math.round(v);
  }

  /* ───────────── data ───────────── */
  function seriesFor(o, c, slug) {
    if (hist && hist[slug]) return hist[slug];
    if (c.data && c.data[slug]) return c.data[slug];
    var d = o.spec.data || {}, col = NAT[slug] && d[NAT[slug] + 'MedianHousePrice'];
    if (!Array.isArray(col) || !Array.isArray(d.year)) return null;
    var years = [], values = [];
    d.year.forEach(function (y, i) {
      var raw = col[i], v = Number(raw), yr = parseInt(y, 10);
      if (!isFinite(yr) || raw == null || raw === '' || !isFinite(v)) return;
      years.push(yr); values.push(v);
    });
    return years.length ? { years: years, values: values } : null;
  }
  function specFor(o) {
    var c = cfg(o); if (!c || !Array.isArray(c.markets)) return null;
    var NS = window.PpaCharts; if (!NS || !NS.registry) return null;
    if (!NS.registry[MODULE]) NS.registry[MODULE] = render;
    var list = [];
    c.markets.forEach(function (slug) {
      var s = seriesFor(o, c, slug);
      if (s) list.push({ slug: slug, name: nameOf(slug), color: PALETTE[slotOf(c, slug) % PALETTE.length], years: s.years, values: s.values });
    });
    if (!list.length) return null;                       /* nothing to draw: the report chart stands */
    return { module: MODULE, data: { markets: list, cash: (o.spec.data || {}).rbaCashRate || null, rows: chipRows(c, o) } };
  }
  /* how many lines the chips need, so the plot starts below them */
  function chipRows(c, o) {
    var room = (o.baseW || o.w || 880) - 74, w = 122, rows = 1;      /* 122 ≈ the "+ Add market" chip */
    c.markets.forEach(function (slug) { var cw = nameOf(slug).length * 7.4 + 52; if (w + cw > room) { rows++; w = 0; } w += cw; });
    return rows;
  }
  function ensureHistory() {
    if (!histP) histP = Promise.resolve(api && api.priceHistory ? api.priceHistory() : null).then(function (h) { hist = h || {}; return hist; }, function () { hist = {}; return hist; });
    return histP;
  }

  /* ───────────── the chart ───────────── */
  function option(d, W, H) {
    var maps = [], lo = Infinity, hi = -Infinity;
    d.markets.forEach(function (m) {
      var by = {};
      m.years.forEach(function (y, i) { var v = m.values[i]; if (+y >= 1980 && v != null && isFinite(v)) { by[+y] = +v; lo = Math.min(lo, +y); hi = Math.max(hi, +y); } });
      maps.push(by);
    });
    if (!isFinite(lo)) return null;
    var years = []; for (var y = lo; y <= hi; y++) years.push(String(y));
    var cashBy = {}, hasCash = false;
    if (d.cash && Array.isArray(d.cash.years)) d.cash.years.forEach(function (yr, i) {
      var raw = d.cash.values[i], v = Number(raw);
      if (raw != null && raw !== '' && isFinite(v) && +yr >= lo && +yr <= hi) { cashBy[+yr] = Math.round(v * 1e6) / 1e4; hasCash = true; }   /* fraction → % */
    });
    var top = 18 + (d.rows || 1) * 32 + 28;                 /* chips, then the event labels */
    var grid = [{ left: 62, right: 118, top: top, bottom: 30 }];
    var events = EVENTS.filter(function (e) { return e[0] >= lo && e[0] <= hi; });
    var lineOf = { color: 'rgba(23,27,36,0.34)', type: [3, 4], width: 1 };
    var xLab = { color: MUTE, fontFamily: FONT, fontSize: 12, fontWeight: 500, margin: 10, interval: function (i, v) { return (+v) % 5 === 0; } };
    var xBase = { type: 'category', data: years, boundaryGap: false, axisTick: { show: false }, splitLine: { show: false },
                  axisLine: { lineStyle: { color: 'rgba(23,27,36,0.22)' } }, axisPointer: { lineStyle: { color: 'rgba(23,27,36,0.45)', width: 1 }, label: { show: false } } };
    var xAxis = [Object.assign({}, xBase, { gridIndex: 0, axisLabel: xLab })];
    var yLab = { color: MUTE, fontFamily: FONT, fontSize: 12, fontWeight: 500 };
    var yAxis = [{ type: 'value', gridIndex: 0, min: 0, splitNumber: 5, axisLine: { show: false }, axisTick: { show: false },
                   axisLabel: Object.assign({ formatter: function (v) { return v === 0 ? '$0' : (v >= 1e6 ? '$' + (v / 1e6).toFixed(1) + 'm' : '$' + Math.round(v / 1e3) + 'k'); } }, yLab),
                   splitLine: { lineStyle: { color: GRID, type: [2, 4] } } }];
    var series = d.markets.map(function (m, i) {
      return {
        name: m.name, type: 'line', xAxisIndex: 0, yAxisIndex: 0, data: years.map(function (yr) { var v = maps[i][+yr]; return v == null ? null : v; }),
        showSymbol: false, symbol: 'circle', symbolSize: 8, smooth: 0.22, smoothMonotone: 'x', connectNulls: false,
        lineStyle: { width: 2.6, color: m.color, cap: 'round', join: 'round' }, itemStyle: { color: m.color, borderColor: '#fff', borderWidth: 2 },
        emphasis: { focus: 'series', lineStyle: { width: 3.4 } }, blur: { lineStyle: { opacity: 0.2 } },
        endLabel: { show: true, formatter: '{a}', color: INK, fontFamily: FONT, fontSize: 11.5, fontWeight: 600, distance: 8 },
        labelLayout: { moveOverlap: 'shiftY' }
      };
    });
    /* the event lines sit on a data-less series of their own, so they are there from the first build step and stay when any market is hidden */
    series.push({ type: 'line', xAxisIndex: 0, yAxisIndex: 0, data: [], silent: true, z: 1,
      markLine: { silent: true, symbol: 'none', animation: false, lineStyle: lineOf,
        label: { position: 'end', distance: 5, align: 'center', lineHeight: 12, formatter: function (p) { return '{y|' + p.name.slice(0, 4) + '}\n{n|' + p.name.slice(5) + '}'; },
                 rich: { y: { color: MUTE, fontFamily: FONT, fontSize: 10, fontWeight: 700 }, n: { color: MUTE, fontFamily: FONT, fontSize: 9.5, fontWeight: 500 } } },
        data: events.map(function (e) { return { name: e[0] + ' ' + e[1], xAxis: String(e[0]) }; }) } });
    if (hasCash) {
      /* the cash rate rides behind the price lines on its own % scale, ticks on the price gridlines */
      var cashYears = Object.keys(cashBy).map(Number).sort(function (a, b) { return a - b; }), first = cashYears[0], peak = 0;
      cashYears.forEach(function (k) { peak = Math.max(peak, cashBy[k]); });
      yAxis.push({ type: 'value', gridIndex: 0, position: 'left', min: 0, boundaryGap: [0, '15%'], alignTicks: true, axisLine: { show: false }, axisTick: { show: false }, splitLine: { show: false },
                   axisLabel: { inside: true, margin: 6, verticalAlign: 'bottom', padding: [0, 0, 3, 0], showMaxLabel: false, color: MUTE, fontFamily: FONT, fontSize: 11, fontWeight: 500,
                                formatter: function (v) { return v ? (Math.round(v * 100) / 100) + '%' : ''; } } });
      series.push({
        name: CASH, type: 'line', xAxisIndex: 0, yAxisIndex: 1, z: 1, cursor: 'default', data: years.map(function (yr) { var v = cashBy[+yr]; return v == null ? null : v; }),
        showSymbol: false, symbol: 'circle', symbolSize: 7, step: 'middle',
        lineStyle: { width: 1.6, color: RATE }, itemStyle: { color: MUTE, borderColor: '#fff', borderWidth: 2 },
        areaStyle: { color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: 'rgba(23,27,36,0.13)' }, { offset: 1, color: 'rgba(23,27,36,0.02)' }] } },
        endLabel: { show: true, formatter: function (p) { return p.value == null ? '' : Number(p.value).toFixed(2) + '%'; }, color: MUTE, fontFamily: FONT, fontSize: 11.5, fontWeight: 600, distance: 16 },
        labelLayout: { moveOverlap: 'shiftY' },
        /* its name sits at the start of the band, in the open space before 1990 (the tag follows the peak, which is the first year) */
        markPoint: first - lo >= 5 ? { silent: true, animation: false, symbol: 'circle', symbolSize: 1, itemStyle: { color: 'transparent' },
          label: { show: true, position: 'left', distance: 9, offset: [0, -9], formatter: CASH, color: MUTE, fontFamily: FONT, fontSize: 11, fontWeight: 700 },
          data: [cashBy[first] >= peak ? { type: 'max' } : { coord: [String(first), cashBy[first]] }] } : undefined
      });
    }
    return {
      backgroundColor: 'transparent', animation: false, textStyle: { fontFamily: FONT, color: INK },
      grid: grid, xAxis: xAxis, yAxis: yAxis, series: series,
      legend: { show: false, data: series.filter(function (s) { return s.name; }).map(function (s) { return s.name; }) },      /* hidden: the chips are the legend, and switch a line on or off through it */
      tooltip: {
        trigger: 'axis', confine: true, backgroundColor: '#fff', borderColor: 'rgba(23,27,36,0.12)', borderWidth: 1, padding: [10, 12],
        extraCssText: 'border-radius:10px;box-shadow:0 10px 30px rgba(23,27,36,.16);',
        textStyle: { color: INK, fontFamily: FONT, fontSize: 12 },
        formatter: function (params) {
          var arr = Array.isArray(params) ? params : [params]; if (!arr.length) return '';
          var row = function (c, n, v) { return '<div style="display:flex;align-items:center;gap:8px;margin-top:4px"><span style="width:9px;height:9px;border-radius:50%;background:' + c + ';flex:0 0 auto"></span><span style="flex:1 1 auto">' + esc(n) + '</span><b style="margin-left:18px">' + v + '</b></div>'; };
          var mk = arr.filter(function (p) { return p.seriesName !== CASH && p.value != null; }).sort(function (a, b) { return b.value - a.value; });
          var cr = arr.filter(function (p) { return p.seriesName === CASH && p.value != null; })[0];
          var out = '<div style="font-weight:700;font-size:13px">' + esc(arr[0].axisValue) + '</div>';
          mk.forEach(function (p) { out += row(p.color, p.seriesName, money(p.value)); });
          if (cr) out += '<div style="border-top:1px solid rgba(23,27,36,0.12);margin-top:7px;padding-top:3px">' + row(MUTE, CASH, Number(cr.value).toFixed(2) + '%') + '</div>';
          return out;
        }
      }
    };
  }
  function render(host, d) {
    var chart = window.echarts.init(host, null, { renderer: 'canvas', devicePixelRatio: Math.max(2, window.devicePixelRatio || 1) });
    var opt = option(d, host.clientWidth || 880, host.clientHeight || 520);
    if (opt) chart.setOption(opt);
    return chart;
  }

  /* ───────────── chips on the chart ───────────── */
  function css() {
    if (document.getElementById('pc-style')) return;
    var st = el('style'); st.id = 'pc-style';
    st.textContent = [
      '.pc-bar{position:absolute;left:0;top:0;z-index:2;transform-origin:0 0;display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:8px 12px 0 62px;box-sizing:border-box;pointer-events:none;cursor:default}',
      '.pc-bar>*{pointer-events:auto}',
      '.pc-chip{display:inline-flex;align-items:center;height:26px;border:1px solid rgba(23,27,36,.18);border-radius:999px;background:#fff;overflow:hidden;transition:border-color .15s ease}',
      '.pc-chip:hover{border-color:#00a0b4}',
      '.pc-chip button{font:600 12px Montserrat,Arial,sans-serif;color:#171b24;background:transparent;border:0;margin:0;cursor:pointer;height:100%;display:inline-flex;align-items:center}',
      '.pc-name{padding:0 5px 0 9px;gap:7px}.pc-name i{width:10px;height:10px;border-radius:50%;flex:0 0 auto;box-sizing:border-box}',
      '.pc-more{padding:0 9px 0 4px}.pc-more svg{width:9px;height:9px;display:block;opacity:.6}.pc-more:hover svg{opacity:1}',
      '.pc-chip.off .pc-name span{opacity:.45}.pc-chip.off .pc-name i{background:transparent!important;border:2px solid #63666a}',
      '.pc-add,.pc-reset{height:26px;padding:0 12px;border-radius:999px;font:600 12px Montserrat,Arial,sans-serif;color:#171b24;cursor:pointer;background:#fff;margin:0}',
      '.pc-add{border:1px dashed #00a0b4}.pc-add:hover:not([disabled]){background:#00a0b4;color:#fff;border-style:solid}.pc-add[disabled]{opacity:.4;cursor:default}',
      '.pc-reset{border:1px solid rgba(23,27,36,.18);color:#63666a}.pc-reset:hover{border-color:#00a0b4;color:#171b24}',
      'body.pres-exporting .pc-ctl{display:none!important}',
      '.pc-pop{width:560px;max-width:calc(100vw - 16px);max-height:calc(100vh - 16px);box-sizing:border-box;overflow:auto;padding:14px 16px 16px}',
      '.pc-pop .hd{display:flex;align-items:center;justify-content:space-between;gap:12px}',
      '.pc-pop h4{margin:0 0 2px;font-size:15px;font-weight:700}.pc-pop h5{margin:12px 0 6px;font-size:10.5px;font-weight:700;letter-spacing:1.1px;text-transform:uppercase;color:#00c4f5}',
      '.pc-pop .g{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px}.pc-pop .g .ps-btn{text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.pc-pop .ps-btn[disabled]{opacity:.35;cursor:default;background:rgba(255,255,255,.08);border-color:rgba(0,160,180,.4)}',
      '.pc-pop .rm{white-space:nowrap;flex:0 0 auto}'
    ].join('\n');
    document.head.appendChild(st);
  }
  function ovEl(slot, id) { try { return slot.querySelector('.pres-overlay[data-id="' + CSS.escape(String(id)) + '"]'); } catch (_) { return null; } }
  function instOf(box) { var dom = box && box.querySelector('.pres-chart-host [_echarts_instance_]'); return dom && window.echarts ? window.echarts.getInstanceByDom(dom) : null; }
  var CARET = '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M1.5 3.2 5 6.8l3.5-3.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  function paintBar(o, box) {
    var c = cfg(o), old = box.querySelector('.pc-bar'); if (old) old.remove();
    if (!c || !specFor(o)) return;
    var bw = o.baseW || o.w, bar = el('div', 'pc-bar');
    bar.style.width = bw + 'px'; bar.style.transform = 'scale(' + (o.w / bw) + ')';
    ['pointerdown', 'mousedown', 'click', 'dblclick'].forEach(function (t) { bar.addEventListener(t, function (ev) { ev.stopPropagation(); }); });   /* never a drag, a select or a page turn */
    c.markets.forEach(function (slug) {
      if (!seriesFor(o, c, slug)) return;
      var name = nameOf(slug), chip = el('span', 'pc-chip');
      var nb = el('button', 'pc-name', '<i style="background:' + PALETTE[slotOf(c, slug) % PALETTE.length] + '"></i><span>' + esc(name) + '</span>'); nb.type = 'button'; nb.title = 'Show or hide ' + name;
      nb.addEventListener('click', function () { var inst = instOf(box); if (!inst) return; inst.dispatchAction({ type: 'legendToggleSelect', name: name }); chip.classList.toggle('off'); });
      var mb = el('button', 'pc-more pc-ctl', CARET); mb.type = 'button'; mb.title = 'Replace or remove ' + name;
      mb.addEventListener('click', function () { openPicker(o, chip, slug); });
      chip.appendChild(nb); chip.appendChild(mb); bar.appendChild(chip);
    });
    var add = el('button', 'pc-add pc-ctl', '+ Add market'); add.type = 'button';
    if (c.markets.length >= MAX) { add.disabled = true; add.title = 'Seven markets is the most this chart can show clearly'; }
    add.addEventListener('click', function () { openPicker(o, add, null); });
    bar.appendChild(add);
    if (temp[o.id]) {
      var rs = el('button', 'pc-reset pc-ctl', 'Back to the deck'); rs.type = 'button'; rs.title = 'Show the markets saved with this slide';
      rs.addEventListener('click', function () { delete temp[o.id]; redraw(o); });
      bar.appendChild(rs);
    }
    box.appendChild(bar);
  }
  function afterRender(slot, arr) {
    if (!api || !slot) return;
    var any = false;
    (arr || []).forEach(function (o) {
      if (!o || o.type !== 'chart' || !cfg(o)) return;
      var box = ovEl(slot, o.id); if (!box) return;
      css(); paintBar(o, box); any = true;
    });
    if (any) refresh();
  }
  /* once a session: bring stored history for the markets the National snapshot lacks up to date */
  function refresh() {
    if (refreshed) return; refreshed = true;
    var all = api.allOverlays ? api.allOverlays() : {}, need = [];
    Object.keys(all || {}).forEach(function (k) { (all[k] || []).forEach(function (o) { if (o && o.compare && Array.isArray(o.compare.markets) && o.compare.markets.some(function (s) { return !NAT[s]; })) need.push(o); }); });
    if (!need.length) return;
    ensureHistory().then(function (h) {
      var changed = false;
      need.forEach(function (o) {
        o.compare.markets.forEach(function (s) {
          if (NAT[s] || !h[s]) return;
          var next = { years: h[s].years, values: h[s].values }, was = o.compare.data && o.compare.data[s];
          if (JSON.stringify(was || null) !== JSON.stringify(next)) { o.compare.data = o.compare.data || {}; o.compare.data[s] = next; changed = true; }
        });
      });
      if (changed) try { api.rerender(); } catch (_) {}
    });
  }

  /* ───────────── add / replace / remove ───────────── */
  function closePicker() { if (pop) { document.removeEventListener('pointerdown', pop.out, true); pop.el.remove(); pop = null; } }
  function openPicker(o, anchor, swap) {
    closePicker(); css();
    var c = cfg(o); if (!c) return;
    var card = el('div', 'ps-card ps-ui pc-pop'), hh = '<div class="hd"><h4>' + (swap ? 'Replace ' + esc(nameOf(swap)) : 'Add a market') + '</h4>' +
      (swap && c.markets.length > 1 ? '<button class="ps-btn rm" type="button" data-rm="1">Remove from the chart</button>' : '') + '</div>';
    var groups = {}, order = [];
    regions().forEach(function (r) { if (!groups[r.cluster]) { groups[r.cluster] = []; order.push(r.cluster); } groups[r.cluster].push(r); });
    order.forEach(function (g) {
      hh += '<h5>' + esc(g) + '</h5><div class="g">';
      groups[g].forEach(function (r) { hh += '<button class="ps-btn" type="button" data-slug="' + esc(r.slug) + '"' + (c.markets.indexOf(r.slug) >= 0 ? ' disabled' : '') + '>' + esc(r.name) + '</button>'; });
      hh += '</div>';
    });
    card.innerHTML = hh;
    ['pointerdown', 'mousedown', 'click'].forEach(function (t) { card.addEventListener(t, function (ev) { ev.stopPropagation(); }); });
    card.addEventListener('click', function (ev) {
      var b = ev.target.closest && ev.target.closest('button'); if (!b || b.disabled) return;
      var pick = b.dataset.slug, rm = !!b.dataset.rm; closePicker();
      change(o, function (n) {
        if (rm) { n.markets = n.markets.filter(function (s) { return s !== swap; }); delete n.slot[swap]; return; }
        if (swap) { n.markets[n.markets.indexOf(swap)] = pick; n.slot[pick] = n.slot[swap]; delete n.slot[swap]; return; }   /* keeps the place and the colour */
        var used = {}, free = 0; n.markets.forEach(function (s) { used[n.slot[s]] = 1; }); while (used[free]) free++;
        n.markets.push(pick); n.slot[pick] = free;
      }, pick);
    });
    document.body.appendChild(card);
    var r = anchor.getBoundingClientRect(), w = card.offsetWidth, h = card.offsetHeight;
    card.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left)) + 'px';
    card.style.top = Math.max(8, Math.min(window.innerHeight - h - 8, r.bottom + 6)) + 'px';
    pop = { el: card, out: function (ev) { if (!card.contains(ev.target)) closePicker(); } };
    document.addEventListener('pointerdown', pop.out, true);
  }
  /* one change: saved with the deck in Edit mode, kept for the session otherwise */
  function change(o, mutate, added) {
    var c = cfg(o); if (!c) return;
    var n = { markets: c.markets.slice(), slot: {} };
    n.markets.forEach(function (s) { n.slot[s] = slotOf(c, s); });       /* pin today's colours before anything moves */
    mutate(n);
    var done = function (h) {
      var data = {};
      n.markets.forEach(function (s) { if (NAT[s]) return; var d = (h && h[s]) || (c.data && c.data[s]); if (d) data[s] = { years: d.years, values: d.values }; });
      if (added && !NAT[added] && !data[added]) { api.toast('No stored price history for ' + nameOf(added) + ' yet.'); return; }
      if (Object.keys(data).length) n.data = data;
      if (isEdit()) { o.compare = n; delete temp[o.id]; api.commit(); }
      else { temp[o.id] = n; redraw(o); }
    };
    if (n.markets.some(function (s) { return !NAT[s]; })) ensureHistory().then(done); else done(hist);
  }
  /* Present / view mode: redraw this one chart in place, fully built, so a change shows at once */
  function redraw(o) {
    var slot = api.slot(), box = slot && ovEl(slot, o.id), inst = instOf(box), spec = specFor(o);
    if (window.PresStage && window.PresStage.quiet) window.PresStage.quiet();
    if (!inst || !spec || isEdit()) { try { api.rerender(); } catch (_) {} return; }
    var ctrl = (api.controllers() || {})[o.id];
    try { var guard = 0; while (ctrl && !ctrl.isComplete() && guard++ < 60) ctrl.next(); } catch (_) {}
    var opt = option(spec.data, inst.getWidth(), inst.getHeight());
    if (!opt) { try { api.rerender(); } catch (_) {} return; }
    opt.animation = true; opt.animationDuration = 650; opt.animationDurationUpdate = 450; opt.animationEasing = 'cubicOut';
    inst.setOption(opt, { notMerge: true });
    paintBar(o, box);
  }

  window.PresCompare = {
    attach: function (a) { api = a; },
    specFor: specFor, afterRender: afterRender, eligible: eligible,
    isOn: function (o) { return !!(o && o.compare); },
    /* the Live panel's switch: turn the deck look on (the report's own markets) or off */
    enable: function (o, on) {
      if (!eligible(o)) return;
      if (on) o.compare = { markets: DEFAULTS[o.source.pageId].slice() }; else delete o.compare;
      delete temp[o.id];
    },
    /* true while the picker is open: the key was used here */
    key: function (ev) { if (!pop) return false; if (ev.key === 'Escape') { closePicker(); ev.preventDefault(); } return true; },
    /* leaving Present mode: session-only choices end; returns true when a redraw is needed */
    reset: function () { closePicker(); var had = Object.keys(temp).length > 0; temp = {}; return had; }
  };
})();
