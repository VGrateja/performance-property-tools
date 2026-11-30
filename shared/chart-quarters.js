/* ═══════════════════════════════════════════════════════════════════════════
   Chart quarters — quarter points inside a yearly chart (Van, 2026-11-30:
   "some charts only have yearly data … how about we add quarters inside? Since
   we have an option to zoom a graph now"). Drag-zoom (shared/chart-zoom.js)
   opens a few years up; the quarters give those years their detail.

   A chart opts in by putting `ppQuarters` on the option it passes to setOption:

     ppQuarters: {
       series:  { '<series name>': { '2021-Q1': v, '2021-Q2': v, … } },
       yearEnd: 4      // the quarter each year point stands for: 4 = Dec (calendar
     }                 // year, the default), 2 = Jun (financial year to June)

   The values must be the SAME measure as the year points at a finer step
   (year-ended growth at each quarter end, quarter-end levels, rolling
   four-quarter totals or averages), so a year point and its own quarter agree.

   What changes, and what does not:
     · The x axis keeps its year categories ('2021') and gains three quarter
       categories between each pair of years ('Mar qtr 2021' …). Only the year
       categories are labelled, with the page's own interval and formatter
       (staircases included), so the un-zoomed axis reads exactly as before.
       Year marklines / bands keep working ('2008' is still a category).
     · Year points sit at the same pixel x as before. A band axis
       (boundaryGap true, the category default) becomes a line axis padded
       with two blank categories each end, which lands every year on the
       centre of its old band.
     · Lines named in `series` gain the quarter points; other lines keep their
       year points only and stay joined across the quarters.
     · Bars stay yearly (four times the bars reads as clutter). They move to a
       hidden value axis that spans the category index range, so they keep
       their width and position, and zoom with the lines.
     · The page's tooltip formatter still gets one param per series with its
       original value/data; at a quarter it gets only the series that have a
       value there, and axisValue names the quarter ('Jun qtr 2021').
     · The axis says where the quarters are (Van, 2026-11-30: "add a indicator,
       there's none so it's not obvious that there's quarter data"): a tall
       tick at every year and a short one at every quarter, the short ones on a
       second, line-less category axis drawn over the first. Zoomed in to 8
       years or fewer (FINE_YEARS), the quarters are labelled (Mar, Jun, Sep)
       and every point of a quarter series gets a dot; zoomed out, both go.
     · No quarter is added outside a series' own first and last year point
       (so before the first year or after the last one), and a
       chart whose quarter series carry no value inside its range is left
       exactly as authored.

   Installs by wrapping echarts.init (load it after chart-zoom.js so the zoom
   sees the expanded axis). Off for the PDF renderers (exportMode=1 / embed=1):
   a printed chart cannot zoom, so it stays yearly.
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.PPQuarters) return;

  var q0 = null;
  try { q0 = new URLSearchParams(location.search); } catch (e) { /* no location */ }
  var OFF = !!(q0 && (q0.get('exportMode') === '1' || q0.get('embed') === '1'));
  var QN = ['Mar', 'Jun', 'Sep', 'Dec'];
  var QTICK_ID = 'pp-q-ticks', ZOOM_ID = 'pp-zoom';
  /* zoomed in to this many years or fewer, the quarters get labels and dots */
  var FINE_YEARS = 8;

  function arr(v) { return v == null ? [] : (Array.isArray(v) ? v : [v]); }
  function num(v) { return v != null && v !== '' && v !== '-' && typeof v !== 'object' && isFinite(+v); }
  function qKey(y, q) { return y + '-Q' + q; }
  function qLabel(y, q) { return QN[q - 1] + ' qtr ' + y; }
  function itemVal(it) { return (it && typeof it === 'object' && !Array.isArray(it)) ? it.value : it; }

  /* the three quarters between year y-1's point and year y's point, oldest first */
  function between(y, e) {
    var out = [];
    for (var k = 3; k >= 1; k--) {
      var q = e - k, yy = y;
      while (q < 1) { q += 4; yy -= 1; }
      out.push([yy, q]);
    }
    return out;
  }

  function expand(opt, ch) {
    var spec = opt.ppQuarters;
    delete opt.ppQuarters;
    if (OFF || !spec || !spec.series) return opt;
    var xi = spec.xAxisIndex || 0, e = spec.yearEnd || 4;
    var xs = arr(opt.xAxis), ax = xs[xi];
    if (!ax || (ax.type && ax.type !== 'category') || !Array.isArray(ax.data) || ax.data.length < 2) return opt;
    var years = [];
    for (var i = 0; i < ax.data.length; i++) {
      var c = ax.data[i];
      if (c && typeof c === 'object') return opt;
      c = String(c);
      if (!/^\d{4}$/.test(c) || (i && +c !== +years[i - 1] + 1)) return opt;
      years.push(c);
    }
    var N = years.length;

    /* the series this axis carries — every one must be a plain per-year array */
    var sers = arr(opt.series), mine = [];
    for (var s = 0; s < sers.length; s++) {
      var S = sers[s]; if (!S) continue;
      if ((S.xAxisIndex || 0) !== xi) continue;
      if (Array.isArray(S.data) && !S.data.length) continue;   /* legend-only stand-ins */
      var t = S.type || 'line';
      if (S.encode || S.datasetIndex != null || !Array.isArray(S.data) || S.data.length !== N) return opt;
      if (t !== 'line' && t !== 'bar' && t !== 'scatter') return opt;
      if (S.data.some(function (it) { return Array.isArray(it) || (it && typeof it === 'object' && Array.isArray(it.value)); })) return opt;
      mine.push(s);
    }
    if (!mine.length) return opt;

    /* any quarter value inside the range? if not, leave the chart as authored */
    var any = false;
    for (var y = 1; y < N && !any; y++) {
      between(+years[y], e).forEach(function (yq) {
        mine.forEach(function (si) {
          var m = spec.series[sers[si].name];
          if (m && num(m[qKey(yq[0], yq[1])])) any = true;
        });
      });
    }
    if (!any) return opt;

    /* the new category list */
    var onBand = ax.boundaryGap !== false;
    var pad = onBand ? 2 : 0;
    var cats = [], yearOrd = {}, yearPos = [], qAt = {};
    function padCat() { cats.push(new Array(cats.length + 2).join('​')); }
    for (i = 0; i < pad; i++) padCat();
    for (i = 0; i < N; i++) {
      if (i) between(+years[i], e).forEach(function (yq) { qAt[cats.length] = yq; cats.push(qLabel(yq[0], yq[1])); });
      yearOrd[cats.length] = i; yearPos.push(cats.length); cats.push(years[i]);
    }
    for (i = 0; i < pad; i++) padCat();
    var M = cats.length;
    var catIndex = {}; cats.forEach(function (c2, k) { catIndex[c2] = k; });

    /* x axis: label and tick only the years, with the page's own rules */
    var al = Object.assign({}, ax.axisLabel || {}), iv = al.interval, fmt = al.formatter;
    function showYear(yi) {
      if (typeof iv === 'number') return yi % (iv + 1) === 0;
      if (typeof iv === 'function') return !!iv(yi, years[yi]);
      return yi % ((spec.autoInterval || 0) + 1) === 0;
    }
    /* ECharts hands these callbacks a window-relative index once zoomed, so
       every lookup goes by the category value (all categories are unique). */
    function ordOf(val) { var k = catIndex[val]; return k == null ? null : yearOrd[k]; }
    al.interval = function (idx, val) { var yi = ordOf(val); return yi != null && showYear(yi); };
    al.formatter = function (val) {
      var yi = ordOf(val);
      if (yi == null) return '';
      if (typeof fmt === 'function') return fmt(val, yi);
      if (typeof fmt === 'string') return fmt.replace(/\{value\}/g, val);
      return val;
    };
    /* ticks: a tall one at every year (a page's numeric tick interval kept),
       shown even where the page hid its ticks -- with the short quarter ticks
       below they are the sign that the axis has quarters */
    var tk = Object.assign({}, ax.axisTick || {}), tiv = tk.interval;
    var yearTick = tk.length || 6;
    tk.show = true;
    tk.length = yearTick;
    tk.interval = function (idx0, val) {
      var yi = ordOf(val);
      if (yi == null) return false;
      return typeof tiv === 'number' ? yi % (tiv + 1) === 0 : true;
    };
    var nax = Object.assign({}, ax, { data: cats, boundaryGap: false, axisLabel: al, axisTick: tk });
    if (ax.splitLine && ax.splitLine.show) {
      nax.splitLine = Object.assign({}, ax.splitLine, { interval: function (idx, val) { var yi = ordOf(val); return yi != null && showYear(yi); } });
    }

    /* bars → a hidden value axis over the same index range */
    var hasBar = mine.some(function (si) { return sers[si].type === 'bar'; });
    var vxi = null;
    var newXs = xs.map(function (a, k) { return k === xi ? nax : a; });
    if (hasBar) {
      vxi = newXs.length;
      newXs.push({ type: 'value', min: 0, max: M - 1, show: false, gridIndex: ax.gridIndex || 0,
        axisPointer: { type: 'none' }, splitLine: { show: false } });
    }

    /* the short quarter ticks, and (zoomed in) the quarter labels: a second
       category axis over the same categories, at the same place, with no line
       of its own. chart-zoom's dataZoom covers every x axis, so it zooms with
       the first. Its ticks take the year ticks' colour (ECharts draws a tick
       in the axis line's colour unless told otherwise). */
    function isQ(val) { var k = catIndex[val]; return k != null && qAt[k] != null; }
    var line = (ax.axisLine && ax.axisLine.lineStyle) || {};
    var tickStyle = Object.assign({}, line.color ? { color: line.color } : {}, tk.lineStyle || {});
    var qti = newXs.length;
    newXs.push({
      id: QTICK_ID, type: 'category', data: cats, boundaryGap: false, gridIndex: ax.gridIndex || 0,
      /* ECharts puts a second x axis in a grid at the top unless told otherwise */
      position: ax.position || 'bottom', offset: ax.offset, inverse: ax.inverse, silent: true, triggerEvent: false,
      axisLine: { show: false }, splitLine: { show: false }, splitArea: { show: false }, axisPointer: { show: false },
      axisTick: { show: true, inside: !!tk.inside, length: Math.max(2, Math.round(yearTick / 2)), lineStyle: tickStyle,
        interval: function (i, val) { return isQ(val); } },
      axisLabel: {
        show: false, hideOverlap: false, interval: function (i, val) { return isQ(val); },
        formatter: function (val) { var k = catIndex[val], yq = k == null ? null : qAt[k]; return yq ? QN[yq[1] - 1] : ''; },
        rotate: al.rotate, margin: al.margin, fontFamily: al.fontFamily,
        fontSize: Math.max(8, (al.fontSize || 12) - 1), color: typeof al.color === 'string' ? al.color : '#6E7079', opacity: 0.75
      }
    });

    function remapX(x) {
      if (typeof x === 'number') return yearPos[x] != null ? yearPos[x] : x;
      if (typeof x === 'string' && /^\d{4}$/.test(x)) { var k2 = years.indexOf(x); return k2 >= 0 ? yearPos[k2] : x; }
      return x;
    }
    function remapMark(mk, isVal) {
      if (!mk || !Array.isArray(mk.data)) return mk;
      var fix = function (d) {
        if (Array.isArray(d)) return d.map(fix);
        if (!d || typeof d !== 'object') return d;
        var o = Object.assign({}, d);
        if (o.xAxis != null) {
          var was = o.xAxis;
          o.xAxis = isVal ? remapX(was) : (typeof was === 'number' ? remapX(was) : was);
          /* a value axis would label the line with its position — keep the year */
          if (isVal && o.xAxis !== was && !(mk.label && mk.label.formatter) && !(o.label && o.label.formatter)) {
            o.label = Object.assign({}, o.label || {}, { formatter: typeof was === 'number' ? years[was] : String(was) });
          }
        }
        if (Array.isArray(o.coord)) { o.coord = o.coord.slice(); o.coord[0] = remapX(o.coord[0]); }
        return o;
      };
      return Object.assign({}, mk, { data: mk.data.map(fix) });
    }

    /* per-series position → original item, for the tooltip */
    var meta = {};
    /* the zoom state the quarter dots and labels follow (syncFine) */
    var st = { fine: false, qti: qti, M: M, qsers: [] };
    if (ch) ch.__ppQ = st;
    var newSers = sers.map(function (S, si) {
      if (mine.indexOf(si) < 0) return S;
      var t = S.type || 'line', isBar = t === 'bar';
      var qm = isBar ? null : spec.series[S.name];
      var items = [], data = [];
      var labels = S.label && S.label.show;
      function push(pos, it, yi) {
        var v = itemVal(it);
        var val = num(v) ? +v : null;
        var d = (it && typeof it === 'object') ? Object.assign({}, it, { value: [pos, val] }) : [pos, val];
        items.push({ pos: pos, item: it, yi: yi, v: val });
        data.push(d);
      }
      /* quarters only inside the series' own span: a line that starts in 1990
         gains no quarters before its 1990 point (a gap stays a gap) */
      var first = -1, last = -1;
      for (var k0 = 0; k0 < N; k0++) if (num(itemVal(S.data[k0]))) { if (first < 0) first = k0; last = k0; }
      for (var k = 0; k < N; k++) {
        if (k > first && k <= last && qm) {
          between(+years[k], e).forEach(function (yq, j) {
            var qv = qm[qKey(yq[0], yq[1])];
            if (!num(qv)) return;
            var pos = yearPos[k] - 3 + j;
            var d = { value: [pos, +qv] };
            if (labels) d.label = { show: false };
            items.push({ pos: pos, item: +qv, yi: null, q: yq, v: +qv });
            data.push(d);
          });
        }
        push(yearPos[k], S.data[k], k);
      }
      meta[si] = items;
      var o = Object.assign({}, S, { data: data });
      if (qm) {
        /* a quarter point has no dot until the chart is zoomed in (syncFine),
           so the default view keeps the page's own symbols at the years */
        var size0 = S.symbolSize;
        o.symbolSize = function (val, params) {
          var pos = Array.isArray(val) ? val[0] : null;
          if (pos != null && qAt[pos] != null && !st.fine) return 0;
          if (typeof size0 === 'function') return size0(Array.isArray(val) ? val[1] : val, params);
          return size0 != null ? size0 : 4;
        };
        st.qsers.push({ si: si, show: S.showSymbol !== false, all: S.showAllSymbol, none: S.symbol === 'none' });
      }
      if (isBar) {
        o.xAxisIndex = vxi;
        o.clip = true;
        if (S.markLine) o.markLine = remapMark(S.markLine, true);
        if (S.markArea) o.markArea = remapMark(S.markArea, true);
        if (S.markPoint) o.markPoint = remapMark(S.markPoint, true);
      } else {
        if (S.markLine) o.markLine = remapMark(S.markLine, false);
        if (S.markArea) o.markArea = remapMark(S.markArea, false);
        if (S.markPoint) o.markPoint = remapMark(S.markPoint, false);
      }
      return o;
    });

    /* tooltip: hand the page's formatter what it had before */
    var tt = opt.tooltip;
    var tts = arr(tt).map(function (T) {
      if (!T || T.trigger !== 'axis') return T;
      var f = T.formatter;
      var o = Object.assign({}, T);
      o.formatter = function (params, ticket, cb) {
        var ps = arr(params), at = null;
        ps.forEach(function (p) { if (at == null && p && p.axisDim === 'x' && p.axisIndex === xi && catIndex[p.axisValue] != null) at = catIndex[p.axisValue]; });
        var out = [];
        ps.forEach(function (p) {
          var m = meta[p.seriesIndex];
          if (!m) { out.push(p); return; }
          var it = m[p.dataIndex];
          if (!it) return;
          if (at != null && it.pos !== at) return;          /* a bar or year-only line snapped from a neighbour */
          if (it.yi == null && !num(it.v)) return;
          var c2 = Object.assign({}, p);
          c2.value = itemVal(it.item); c2.data = it.item;
          c2.dataIndex = it.yi != null ? it.yi : null;   /* a quarter has no index in the page's yearly arrays */
          c2.axisValue = c2.axisValueLabel = cats[it.pos];
          c2.name = cats[it.pos];
          out.push(c2);
        });
        if (!out.length) return '';
        /* keep the page's series order */
        out.sort(function (a, b) { return a.seriesIndex - b.seriesIndex; });
        if (typeof f === 'function') return f(out, ticket, cb);
        /* no formatter of its own: ECharts' default look, with each series'
           valueFormatter (series-level first, as ECharts does) */
        var head = out[0].axisValue;
        return '<div style="font-weight:700;margin-bottom:4px">' + head + '</div>' + out.map(function (p) {
          var S0 = sers[p.seriesIndex] || {}, vf = (S0.tooltip && S0.tooltip.valueFormatter) || T.valueFormatter, v = p.value;
          var txt = typeof vf === 'function' ? vf(num(v) ? +v : null, p.dataIndex) : (num(v) ? (+v).toLocaleString() : '-');
          return p.marker + p.seriesName + '<span style="float:right;margin-left:20px;font-weight:700">' + txt + '</span>';
        }).join('<br/>');
      };
      return o;
    });

    /* chart-zoom snaps a drag on a padded axis to whole-year bands (positions
       0, 4, 8 … are the old band edges), so the edge bars keep their half-band
       of room the way the yearly axis gave it */
    if (ch) ch.__ppQBand = onBand;
    opt.xAxis = Array.isArray(opt.xAxis) || newXs.length > 1 ? newXs : newXs[0];
    opt.series = newSers;
    if (tt != null) opt.tooltip = Array.isArray(tt) ? tts : tts[0];
    return opt;
  }

  /* ── building the quarter maps ─────────────────────────────────────────── */
  /* rows: [[period, value], …] with period 'YYYY-MM' or 'YYYY-MM-DD' (a month)
     or a Date. Returns { 'YYYY-Qn': v } with the measure the year point uses:
       end   value in the quarter's last month (a quarter-end level)
       mean  mean of the 12 months to the quarter end (a calendar-year average)
       sum   sum of the 12 months to the quarter end (a calendar-year total)
       yoy   year-ended growth at the quarter end: v(t) / v(t − 12m) − 1
     A quarter is skipped when a month it needs is missing. opts.scale multiplies. */
  function monthKey(p) {
    if (p instanceof Date) return p.getFullYear() * 12 + p.getMonth();
    var m = String(p).match(/^(\d{4})-(\d{2})/);
    return m ? (+m[1]) * 12 + (+m[2] - 1) : null;
  }
  function fromMonthly(rows, how, opts) {
    var by = {}, keys = [];
    arr(rows).forEach(function (r) {
      var k = monthKey(r[0]); if (k == null || !num(r[1])) return;
      if (by[k] == null) keys.push(k);
      by[k] = +r[1];
    });
    var sc = (opts && opts.scale) || 1, out = {};
    keys.forEach(function (k) {
      if (k % 3 !== 2) return;                         /* quarter-end months only */
      var y = Math.floor(k / 12), q = (k % 12 + 1) / 3, v = null, j;
      if (how === 'end') v = by[k];
      else if (how === 'yoy') v = (by[k - 12] ? by[k] / by[k - 12] - 1 : null);
      else if (how === 'mean' || how === 'sum') {
        var sum = 0;
        for (j = 0; j < 12; j++) { if (by[k - j] == null) { sum = null; break; } sum += by[k - j]; }
        v = sum == null ? null : (how === 'mean' ? sum / 12 : sum);
      }
      if (num(v)) out[qKey(y, q)] = v * sc;
    });
    return out;
  }
  /* rows: [[period, value], …] one per quarter, period = any date inside the
     quarter. how: end (the quarter's own value) · mean / sum over the four
     quarters to that one · yoy against the same quarter a year earlier. */
  function fromQuarterly(rows, how, opts) {
    var by = {}, keys = [];
    arr(rows).forEach(function (r) {
      var k = monthKey(r[0]); if (k == null || !num(r[1])) return;
      k = Math.floor(k / 3);                           /* quarter ordinal */
      if (by[k] == null) keys.push(k);
      by[k] = +r[1];
    });
    var sc = (opts && opts.scale) || 1, out = {};
    keys.forEach(function (k) {
      var y = Math.floor(k / 4), q = k % 4 + 1, v = null, j;
      if (how === 'end' || !how) v = by[k];
      else if (how === 'yoy') v = (by[k - 4] ? by[k] / by[k - 4] - 1 : null);
      else if (how === 'mean' || how === 'sum') {
        var sum = 0;
        for (j = 0; j < 4; j++) { if (by[k - j] == null) { sum = null; break; } sum += by[k - j]; }
        v = sum == null ? null : (how === 'mean' ? sum / 4 : sum);
      }
      if (num(v)) out[qKey(y, q)] = v * sc;
    });
    return out;
  }

  /* ── zoomed in: quarter labels and dots ─────────────────────────────────── */
  /* After a zoom, and after every quartered setOption (a page can redraw a
     zoomed chart): FINE_YEARS or fewer on screen → the quarter axis shows its
     labels and the quarter series a dot at every point; otherwise both go back
     to how the page drew them. A partial setOption, matched by the quarter
     axis's id and by series index, so nothing else moves. */
  function syncFine(ch) {
    var st = ch && ch.__ppQ;
    if (!st) return;
    var fine = false;
    try {
      var dz = arr(ch.getOption().dataZoom).filter(function (d) { return d && d.id === ZOOM_ID; })[0];
      if (dz) {
        var span = ((dz.end == null ? 100 : +dz.end) - (dz.start == null ? 0 : +dz.start)) / 100 * (st.M - 1);
        fine = span / 4 <= FINE_YEARS;
      }
    } catch (e) { return; }
    if (fine === st.fine) return;
    st.fine = fine;
    var sers = [];
    st.qsers.forEach(function (q) {
      while (sers.length < q.si) sers.push({});
      var o = fine ? { showSymbol: true, showAllSymbol: true } : { showSymbol: q.show, showAllSymbol: q.all == null ? 'auto' : q.all };
      if (q.none) o.symbol = fine ? 'circle' : 'none';
      sers.push(o);
    });
    try { ch.setOption({ xAxis: [{ id: QTICK_ID, axisLabel: { show: fine } }], series: sers }); } catch (e) { /* disposed */ }
  }

  /* ── the init wrapper ───────────────────────────────────────────────────── */
  function install() {
    if (!window.echarts || window.echarts.__ppQuartersWrapped) return !!(window.echarts && window.echarts.__ppQuartersWrapped);
    var orig = window.echarts.init;
    if (typeof orig !== 'function') return false;
    window.echarts.init = function () {
      var ch = orig.apply(this, arguments);
      try {
        var so = ch.setOption;
        ch.setOption = function (opt, a1) {
          if (opt && typeof opt === 'object' && (a1 === true || (a1 && a1.notMerge))) ch.__ppQBand = false;
          var quartered = false;
          if (opt && typeof opt === 'object' && 'ppQuarters' in opt) {
            if (!opt.ppQuarters) delete opt.ppQuarters;
            else try { ch.__ppQ = null; expand(opt, ch); quartered = !!ch.__ppQ; } catch (err) { delete opt.ppQuarters; if (window.console) console.warn('[chart-quarters]', err); }
          }
          var r = so.apply(this, arguments);
          if (quartered) {
            if (!ch.__ppQOn) { ch.__ppQOn = true; ch.on('datazoom', function () { syncFine(ch); }); }
            syncFine(ch);
          }
          return r;
        };
      } catch (e) { /* leave the instance untouched */ }
      return ch;
    };
    window.echarts.__ppQuartersWrapped = true;
    return true;
  }
  var tries = 0;
  (function tick() { if (install() || ++tries > 200) return; setTimeout(tick, 50); })();
  document.addEventListener('DOMContentLoaded', install);
  window.addEventListener('load', install);

  window.PPQuarters = { expand: expand, fromMonthly: fromMonthly, fromQuarterly: fromQuarterly, off: OFF, install: install };
})();
