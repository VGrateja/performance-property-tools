/* ═══════════════════════════════════════════════════════════════════════
   present-scenes.js — "living scene" elements for the Presentation builder.

   A scene is a self-drawing slide element (overlay type 'scene'), the same
   idea as a chart overlay: the deck stores { kind, data } and this file draws
   it at a fixed design size that the builder scales to the box. In Present
   mode a scene builds itself in and answers to the mouse (hover, click); in
   the editor, the thumbnail rail and every export it is drawn finished and
   still, so a PDF or PowerPoint always shows the complete picture.

   Kinds: hubSpoke · pillars · strategy · ausMap · ring
   Public:  window.PresScenes = { kinds, mount(host, overlay, ctx), defaults(kind) }
     ctx = { animate: bool, interactive: bool, state: {} (kept for the visit) }

   No data is fetched here and nothing is saved: every word and number a scene
   shows comes from its own `data`, typed by the deck's author.
   Map outline: Natural Earth 1:50m admin-1 (public domain), simplified.
   ═══════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  /* Brand values already used by the decks and shared/os-theme.css. */
  var C = {
    ink: '#171b24', ink2: '#171b24', teal: '#00a0b4', tealHi: '#00c4f5', tealDeep: '#004152',
    line: '#d9d9d6', mute: '#63666a', soft: 'rgba(255,255,255,.68)', white: '#ffffff', edge: 'rgba(0,160,180,.4)',
    blue: '#54a6de', yellow: '#ffa91f', red: '#e72347', green: '#71b357'
  };
  var NS = 'http://www.w3.org/2000/svg';
  var FONT = "'Montserrat', Arial, sans-serif";

  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function h(tag, css, html) { var e = document.createElement(tag); if (css) e.style.cssText = css; if (html != null) e.innerHTML = html; return e; }
  function s(tag, attrs) { var e = document.createElementNS(NS, tag); for (var k in attrs) e.setAttribute(k, attrs[k]); return e; }
  function money(v) { return '$' + Math.round(v).toLocaleString('en-AU'); }
  function icon(inner, size, color, sw) {
    return '<svg xmlns="' + NS + '" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="' + color +
      '" stroke-width="' + (sw || 1.6) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (inner || '') + '</svg>';
  }
  /* A stored icon is the inner markup of a 24x24 outline icon. It is deck data,
     so anything that is not a plain drawing element is dropped before use. */
  function safeIcon(inner) {
    inner = String(inner || '');
    if (/<\s*(script|foreignObject|image|use|a|style)\b|on[a-z]+\s*=|href\s*=|javascript:/i.test(inner)) return '';
    return inner;
  }
  function later(list, ms, fn) { list.push(setTimeout(fn, ms)); }
  function clearAll(list) { while (list.length) clearTimeout(list.pop()); }
  function reduced() { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (_) { return false; } }

  /* ───────────────────────── hubSpoke ─────────────────────────
     One role in the middle, the people or services it looks after around it. */
  var hubSpoke = {
    label: 'Advisor hub',
    base: { w: 1120, h: 520 },
    defaults: function () {
      return { center: { title: 'Strategic Property Advisor', sub: '' },
               spokes: [{ label: 'Research' }, { label: 'Acquisition' }, { label: 'Sales' }, { label: 'Asset Management' }, { label: 'Property Management' }] };
    },
    create: function (host, data, ctx) {
      var W = 1120, H = 520, cx = W / 2, cy = H / 2, R = 96, timers = [];
      var spokes = (data.spokes || []).slice(0, 10), n = spokes.length || 1;
      var rx = n > 6 ? 410 : 390, ry = n > 6 ? 200 : 188, cw = 248, ch = 58;
      host.style.cssText += ';position:relative;font-family:' + FONT + ';';
      var svg = s('svg', { viewBox: '0 0 ' + W + ' ' + H, width: W, height: H }); svg.style.cssText = 'position:absolute;inset:0;overflow:visible';
      host.appendChild(svg);
      /* faint orbit, so the ring of people reads as one team */
      var orbit = s('ellipse', { cx: cx, cy: cy, rx: rx, ry: ry, fill: 'none', stroke: C.line, 'stroke-width': 1.5, 'stroke-dasharray': '2 7' });
      svg.appendChild(orbit);
      var nodes = [], lines = [];
      spokes.forEach(function (sp, i) {
        var a = (-90 + (360 / n) * i) * Math.PI / 180, px = cx + rx * Math.cos(a), py = cy + ry * Math.sin(a);
        var d = Math.hypot(px - cx, py - cy) || 1, ux = (px - cx) / d, uy = (py - cy) / d;
        var ln = s('line', { x1: cx + ux * (R + 6), y1: cy + uy * (R + 6), x2: px - ux * 4, y2: py - uy * 4, stroke: C.teal, 'stroke-width': 2, 'stroke-linecap': 'round' });
        var len = Math.hypot(px - cx, py - cy) - R;
        ln.style.cssText = 'stroke-dasharray:' + len + ';stroke-dashoffset:' + (ctx.animate ? len : 0) + ';transition:stroke-dashoffset .5s ease, stroke-width .2s, opacity .25s;';
        svg.appendChild(ln); lines.push(ln);
        var card = h('div', 'position:absolute;left:' + (px - cw / 2) + 'px;top:' + (py - ch / 2) + 'px;width:' + cw + 'px;min-height:' + ch + 'px;box-sizing:border-box;' +
          'display:flex;align-items:center;gap:12px;padding:10px 16px;background:' + C.white + ';border:1.5px solid ' + C.line + ';border-radius:14px;' +
          'box-shadow:0 6px 18px rgba(24,28,37,.07);color:' + C.ink + ';font-size:14.5px;font-weight:600;line-height:1.3;cursor:default;' +
          'transition:opacity .35s ease, transform .35s ease, border-color .2s, box-shadow .2s;' + (ctx.animate ? 'opacity:0;transform:translateY(10px) scale(.96);' : ''),
          '<span style="flex:0 0 auto;width:10px;height:10px;border-radius:50%;background:' + C.teal + '"></span><span>' + esc(sp.label) + '</span>');
        host.appendChild(card); nodes.push(card);
      });
      var hub = h('div', 'position:absolute;left:' + (cx - R) + 'px;top:' + (cy - R) + 'px;width:' + (2 * R) + 'px;height:' + (2 * R) + 'px;border-radius:50%;box-sizing:border-box;' +
        'background:' + C.ink + ';border:4px solid ' + C.teal + ';box-shadow:0 0 0 10px rgba(0,160,180,.12), 0 14px 34px rgba(24,28,37,.28);color:' + C.white + ';' +
        'display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:14px;' +
        'transition:transform .5s cubic-bezier(.2,1.3,.4,1), opacity .35s;' + (ctx.animate ? 'opacity:0;transform:scale(.6);' : ''),
        '<div style="font-size:16.5px;font-weight:700;line-height:1.25">' + esc((data.center || {}).title) + '</div>' +
        ((data.center || {}).sub ? '<div style="margin-top:5px;font-size:11px;font-weight:500;color:' + C.soft + ';line-height:1.3">' + esc(data.center.sub) + '</div>' : ''));
      host.appendChild(hub);
      function focus(i) {
        nodes.forEach(function (nd, k) {
          var on = i < 0 || k === i;
          nd.style.opacity = on ? '1' : '.32';
          nd.style.borderColor = (i === k) ? C.teal : C.line;
          nd.style.boxShadow = (i === k) ? '0 10px 26px rgba(0,160,180,.25)' : '0 6px 18px rgba(24,28,37,.07)';
          lines[k].style.opacity = on ? '1' : '.2';
          lines[k].setAttribute('stroke-width', i === k ? 3.5 : 2);
        });
      }
      if (ctx.interactive) nodes.forEach(function (nd, i) {
        nd.addEventListener('mouseenter', function () { focus(i); });
        nd.addEventListener('mouseleave', function () { focus(-1); });
      });
      if (ctx.animate) {
        later(timers, 60, function () { hub.style.opacity = '1'; hub.style.transform = 'scale(1)'; });
        nodes.forEach(function (nd, i) {
          later(timers, 420 + i * 170, function () { lines[i].style.strokeDashoffset = '0'; });
          later(timers, 560 + i * 170, function () { nd.style.opacity = '1'; nd.style.transform = 'none'; });
        });
      }
      return { dispose: function () { clearAll(timers); } };
    }
  };

  /* ───────────────────────── pillars ─────────────────────────
     Columns under one roof: the professions an investor's advice rests on. */
  var pillars = {
    label: 'Pillars',
    base: { w: 1120, h: 500 },
    defaults: function () {
      return { pillars: [{ label: 'Strategic Property Advisor', sub: '', lead: true }, { label: 'Accountant' }, { label: 'Financial Planner' }, { label: 'Financier' }, { label: 'Risk Insurance Advisor' }] };
    },
    create: function (host, data, ctx) {
      var W = 1120, H = 500, timers = [], list = (data.pillars || []).slice(0, 7), n = list.length || 1;
      host.style.cssText += ';position:relative;font-family:' + FONT + ';';
      var pad = 40, gap = 26, pw = (W - pad * 2 - gap * (n - 1)) / n, top = 46, shaftH = 392, baseY = top + shaftH + 30;
      /* roof beam and plinth */
      var beam = h('div', 'position:absolute;left:' + (pad - 18) + 'px;top:' + (top - 30) + 'px;width:' + (W - pad * 2 + 36) + 'px;height:18px;border-radius:5px;background:' + C.ink + ';' +
        'transition:transform .6s cubic-bezier(.2,.9,.3,1), opacity .4s;transform-origin:50% 50%;' + (ctx.animate ? 'opacity:0;transform:translateY(-22px);' : ''));
      var plinth = h('div', 'position:absolute;left:' + (pad - 18) + 'px;top:' + (baseY) + 'px;width:' + (W - pad * 2 + 36) + 'px;height:10px;border-radius:4px;background:' + C.ink + ';' +
        'transition:transform .6s ease;transform-origin:0 50%;' + (ctx.animate ? 'transform:scaleX(0);' : ''));
      host.appendChild(plinth);
      var cols = [];
      list.forEach(function (p, i) {
        var x = pad + i * (pw + gap), lead = !!p.lead;
        var bg = lead ? 'linear-gradient(180deg,' + C.teal + ' 0%,#0083a3 100%)' : 'linear-gradient(180deg,rgba(255,255,255,.08) 0%,rgba(255,255,255,0) 100%),' + C.ink;
        var flute = lead ? 'rgba(255,255,255,.16)' : 'rgba(255,255,255,.07)';
        var col = h('div', 'position:absolute;left:' + x + 'px;top:' + top + 'px;width:' + pw + 'px;height:' + (shaftH + 30) + 'px;cursor:default;' +
          'transform-origin:50% 100%;transition:transform .7s cubic-bezier(.2,.9,.25,1), opacity .3s, filter .25s;' + (ctx.animate ? 'transform:scaleY(0);' : ''));
        col.innerHTML =
          '<div style="position:absolute;left:0;top:0;width:100%;height:16px;border-radius:5px 5px 2px 2px;background:' + (lead ? C.teal : C.ink) + '"></div>' +
          '<div style="position:absolute;left:8%;top:16px;width:84%;height:' + (shaftH - 2) + 'px;background:' + bg + ';border-radius:2px;overflow:hidden">' +
            '<div style="position:absolute;inset:0;background:repeating-linear-gradient(90deg,transparent 0,transparent 13px,' + flute + ' 13px,' + flute + ' 15px)"></div>' +
            '<div style="position:absolute;left:50%;top:46px;transform:translateX(-50%);width:78px;height:78px;border-radius:50%;background:rgba(255,255,255,.12);border:1.5px solid rgba(255,255,255,.55);display:flex;align-items:center;justify-content:center">' +
              icon(safeIcon(p.icon), 36, C.white, 1.7) + '</div>' +
            '<div style="position:absolute;left:10px;right:10px;top:152px;text-align:center;color:' + C.white + ';font-size:' + (pw > 170 ? 19 : 15.5) + 'px;font-weight:700;line-height:1.3">' + esc(p.label) +
              (p.sub ? '<div style="margin-top:10px;font-size:13px;font-weight:500;line-height:1.4;color:rgba(255,255,255,.82)">' + esc(p.sub) + '</div>' : '') + '</div>' +
          '</div>' +
          '<div style="position:absolute;left:0;top:' + (shaftH + 14) + 'px;width:100%;height:16px;border-radius:2px 2px 5px 5px;background:' + (lead ? C.teal : C.ink) + '"></div>';
        host.appendChild(col); cols.push(col);
      });
      host.appendChild(beam);
      if (ctx.interactive) cols.forEach(function (c, i) {
        c.addEventListener('mouseenter', function () { cols.forEach(function (k, j) { k.style.opacity = j === i ? '1' : '.4'; k.style.transform = j === i ? 'translateY(-6px)' : 'none'; }); });
        c.addEventListener('mouseleave', function () { cols.forEach(function (k) { k.style.opacity = '1'; k.style.transform = 'none'; }); });
      });
      if (ctx.animate) {
        later(timers, 60, function () { plinth.style.transform = 'scaleX(1)'; });
        cols.forEach(function (c, i) { later(timers, 380 + i * 190, function () { c.style.transform = 'scaleY(1)'; }); });
        later(timers, 520 + n * 190, function () { beam.style.opacity = '1'; beam.style.transform = 'none'; });
      }
      return { dispose: function () { clearAll(timers); } };
    }
  };

  /* ───────────────────────── strategy ─────────────────────────
     Buy trading assets, hold, sell, and watch total debt rise then clear.
     Illustrative: every number comes from data (home, per, net, hold). */
  var strategy = {
    label: 'Strategy timeline',
    base: { w: 1140, h: 500 },
    defaults: function () {
      return { years: 30, assets: 3, maxAssets: 4, hold: 7, home: 1000000, per: 500000, net: 333334,
               phases: [{ label: 'Accumulation', to: 10, color: C.teal }, { label: 'Consolidation', to: 21, color: C.blue }, { label: 'Conversion', to: 24, color: C.yellow }, { label: 'Retirement', to: 30, color: C.red }],
               heads: [{ label: 'Growth Focus', at: 5 }, { label: 'Income Focus', at: 26 }],
               regions: ['QLD Regional - Trading', 'VIC Regional - Trading', 'NSW Regional - Trading', 'NT Regional - Trading'],
               words: { buy: 'Buy', sell: 'Sell', debt: 'Total debt', asset: 'Trading', yr: 'Yr' }, note: '' };
    },
    create: function (host, data, ctx) {
      var W = 1140, H = 500, timers = [], d = data || {}, wd = d.words || {};
      var YEARS = d.years || 30, MAXA = Math.max(1, Math.min(6, d.maxAssets || 4));
      var st = ctx.state; if (st.assets == null) st.assets = Math.max(1, Math.min(MAXA, d.assets || 3));
      host.style.cssText += ';position:relative;font-family:' + FONT + ';color:' + C.ink + ';';
      var L = 96, Rr = 34, bandY = 70, bandH = 26, laneBuy = 128, laneSell = 164, chTop = 206, chBot = 452;
      var X = function (yr) { return L + (W - L - Rr) * (yr / YEARS); };
      function model(nA) {
        var ev = [], i; for (i = 0; i < nA; i++) ev.push({ t: 1 + i, k: 'buy', i: i }, { t: 1 + i + (d.hold || 7), k: 'sell', i: i });
        ev.sort(function (a, b) { return a.t - b.t; });
        var debt = d.home || 0, pts = [{ t: 0, v: debt }], peak = debt;
        ev.forEach(function (e) {
          pts.push({ t: e.t, v: debt });
          debt = e.k === 'buy' ? debt + (d.per || 0) : Math.max(0, debt - (d.per || 0) - (d.net || 0));
          pts.push({ t: e.t, v: debt, e: e }); peak = Math.max(peak, debt);
        });
        pts.push({ t: YEARS, v: debt });
        return { ev: ev, pts: pts, peak: peak, end: debt };
      }
      var svg = s('svg', { viewBox: '0 0 ' + W + ' ' + H, width: W, height: H }); svg.style.cssText = 'position:absolute;inset:0;overflow:visible';
      host.appendChild(svg);
      var tip = h('div', 'position:absolute;z-index:3;pointer-events:none;opacity:0;transition:opacity .15s;background:' + C.ink + ';color:#fff;font-size:12.5px;font-weight:600;padding:7px 11px;border-radius:8px;white-space:nowrap;box-shadow:0 8px 20px rgba(0,0,0,.25)');
      host.appendChild(tip);
      /* text sits in an HTML layer over the drawing: a PDF capture draws SVG as a picture and would lose the deck font */
      var labels = h('div', 'position:absolute;inset:0;pointer-events:none'); host.appendChild(labels);
      function T(a, content) {
        var fs = a['font-size'] || 12, anchor = a['text-anchor'] || 'start';
        var e = h('div', 'position:absolute;left:' + a.x + 'px;top:' + (a.y - fs * 0.86) + 'px;white-space:nowrap;line-height:1;font-size:' + fs + 'px;font-weight:' + (a['font-weight'] || 500) + ';color:' + a.fill + ';' +
          (a['font-style'] ? 'font-style:' + a['font-style'] + ';' : '') + (a['letter-spacing'] ? 'letter-spacing:' + a['letter-spacing'] + 'px;' : '') +
          'transform:translateX(' + (anchor === 'middle' ? '-50%' : anchor === 'end' ? '-100%' : '0') + ')');
        e.textContent = content == null ? '' : String(content); labels.appendChild(e); return e;
      }
      /* asset count chips */
      var bar = h('div', 'position:absolute;right:' + Rr + 'px;top:0;display:flex;align-items:center;gap:8px;font-size:13px;font-weight:600;color:' + C.mute);
      bar.innerHTML = '<span style="display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:50%;background:' + C.ink + ';color:#fff;font-size:12px;font-weight:700">T</span><span style="margin-right:4px">' + esc(wd.asset || 'Trading') + '</span>';
      var chips = [];
      for (var c = 1; c <= MAXA; c++) (function (num) {
        var b = h('button', 'font:inherit;font-weight:700;width:34px;height:30px;border-radius:9px;border:1.5px solid ' + C.line + ';background:#fff;color:' + C.ink + ';cursor:pointer;transition:all .15s', String(num));
        b.type = 'button';
        b.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
        b.addEventListener('click', function (e) { e.stopPropagation(); if (!ctx.interactive) return; st.assets = num; draw(true); });
        chips.push(b); bar.appendChild(b);
      })(c);
      host.appendChild(bar);
      /* legend, left of the chips */
      var leg = h('div', 'position:absolute;left:' + L + 'px;top:4px;display:flex;align-items:center;gap:18px;font-size:12.5px;font-weight:600;color:' + C.mute,
        '<span style="display:inline-flex;align-items:center;gap:7px"><i style="width:22px;height:3px;border-radius:2px;background:' + C.teal + ';display:inline-block"></i>' + esc(wd.debt || 'Total debt') + '</span>' +
        '<span style="display:inline-flex;align-items:center;gap:7px"><i style="width:10px;height:10px;border-radius:50%;background:' + C.red + ';display:inline-block"></i>' + esc(wd.sell || 'Sell') + '</span>');
      host.appendChild(leg);

      function draw(animate) {
        clearAll(timers);
        while (svg.firstChild) svg.removeChild(svg.firstChild);
        labels.textContent = '';
        chips.forEach(function (b, i) { var on = (i + 1) === st.assets; b.style.background = on ? C.teal : '#fff'; b.style.color = on ? '#fff' : C.ink; b.style.borderColor = on ? C.teal : C.line; });
        var m = model(st.assets), top = Math.max(2000000, Math.ceil(m.peak / 1000000) * 1000000);
        var Y = function (v) { return chBot - (chBot - chTop) * (v / top); };
        var defs = s('defs', {}); defs.innerHTML = '<linearGradient id="pss-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + C.teal + '" stop-opacity=".22"/><stop offset="1" stop-color="' + C.teal + '" stop-opacity="0"/></linearGradient>' +
          '<clipPath id="pss-clip"><rect x="' + L + '" y="0" width="0" height="' + H + '"></rect></clipPath>';
        svg.appendChild(defs);
        var clipRect = defs.querySelector('rect');
        /* phase band */
        var from = 0;
        (d.phases || []).forEach(function (p) {
          var x0 = X(from), x1 = X(p.to);
          svg.appendChild(s('rect', { x: x0 + 1, y: bandY, width: Math.max(0, x1 - x0 - 2), height: bandH, rx: 5, fill: p.color || C.teal }));
          var t = T({ x: (x0 + x1) / 2, y: bandY + bandH / 2 + 4.5, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700, fill: '#fff', 'font-family': FONT }, (x1 - x0) > 92 ? (p.label || '') : ''); from = p.to;
        });
        (d.heads || []).forEach(function (hd) {
          var t = T({ x: X(hd.at), y: bandY - 9, 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 600, fill: C.mute, 'font-family': FONT, 'letter-spacing': '.6' }, String(hd.label || '').toUpperCase());
        });
        /* lanes */
        [[laneBuy, wd.buy || 'Buy'], [laneSell, wd.sell || 'Sell']].forEach(function (ln) {
          var t = T({ x: L - 14, y: ln[0] + 4, 'text-anchor': 'end', 'font-size': 12, 'font-weight': 600, fill: C.mute, 'font-family': FONT }, ln[1]);
        });
        svg.appendChild(s('line', { x1: L, y1: (laneBuy + laneSell) / 2, x2: W - Rr, y2: (laneBuy + laneSell) / 2, stroke: C.line, 'stroke-width': 1.5, 'stroke-dasharray': '4 6' }));
        /* grid + axes */
        for (var g = 0; g <= top; g += 1000000) {
          svg.appendChild(s('line', { x1: L, y1: Y(g), x2: W - Rr, y2: Y(g), stroke: g === 0 ? '#d9d9d6' : C.line, 'stroke-width': g === 0 ? 1.5 : 1 }));
          var gt = T({ x: L - 14, y: Y(g) + 4, 'text-anchor': 'end', 'font-size': 12, 'font-weight': 500, fill: C.mute, 'font-family': FONT }, money(g));
        }
        for (var yr = 0; yr <= YEARS; yr += 5) {
          var xt = T({ x: X(yr), y: chBot + 22, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 500, fill: C.mute, 'font-family': FONT }, (wd.yr || 'Yr') + ' ' + yr);
          if (yr > 0 && yr < YEARS) svg.appendChild(s('line', { x1: X(yr), y1: chBot, x2: X(yr), y2: chBot + 5, stroke: '#d9d9d6', 'stroke-width': 1 }));
        }
        /* debt line */
        var path = m.pts.map(function (p, i) { return (i ? 'L' : 'M') + X(p.t).toFixed(1) + ' ' + Y(p.v).toFixed(1); }).join('');
        var gLine = s('g', { 'clip-path': 'url(#pss-clip)' });
        gLine.appendChild(s('path', { d: path + 'L' + X(YEARS) + ' ' + chBot + 'L' + L + ' ' + chBot + 'Z', fill: 'url(#pss-fill)' }));
        gLine.appendChild(s('path', { d: path, fill: 'none', stroke: C.teal, 'stroke-width': 3.5, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
        svg.appendChild(gLine);
        var DUR = (animate && !reduced()) ? 2200 : 0;
        if (DUR) {
          clipRect.style.transition = 'none'; clipRect.setAttribute('width', 0);
          later(timers, 40, function () { clipRect.style.transition = 'width ' + DUR + 'ms linear'; clipRect.style.width = (W - L) + 'px'; clipRect.setAttribute('width', W - L); });
        } else clipRect.setAttribute('width', W - L);
        var at = function (t) { return DUR ? 40 + DUR * (t / YEARS) : 0; };
        function pop(el, t) {
          if (!DUR) return;
          el.style.opacity = '0'; el.style.transition = 'opacity .3s ease';
          later(timers, at(t), function () { el.style.opacity = '1'; });
        }
        /* value labels: start, peak, end */
        function vlabel(x, y, txt, anchor, strong) {
          var t = T({ x: x, y: y, 'text-anchor': anchor, 'font-size': strong ? 19 : 13, 'font-weight': 700, fill: strong ? C.teal : C.ink, 'font-family': FONT }, txt); return t;
        }
        pop(vlabel(X(0) + 8, Y(d.home || 0) - 10, money(d.home || 0), 'start'), 0.2);
        var lastBuy = st.assets, firstSell = 1 + (d.hold || 7);
        pop(vlabel((X(lastBuy) + X(firstSell)) / 2, Y(m.peak) - 10, money(m.peak), 'middle'), lastBuy + 0.4);
        var lastT = st.assets + (d.hold || 7);
        pop(vlabel(Math.min(X(lastT) + 14, W - Rr - 4), Y(m.end) - 12, money(m.end), 'start', true), lastT + 0.3);
        /* markers */
        m.ev.forEach(function (e) {
          var x = X(e.t), buy = e.k === 'buy', y = buy ? laneBuy : laneSell, g2 = s('g', {});
          g2.appendChild(s('line', { x1: x, y1: y + 12, x2: x, y2: Y(m.pts.filter(function (p) { return p.e === e; })[0].v), stroke: buy ? C.ink : C.red, 'stroke-width': 1, 'stroke-dasharray': '2 4', opacity: .5 }));
          if (buy) {
            g2.appendChild(s('circle', { cx: x, cy: y, r: 12, fill: C.ink }));
            var tt = T({ x: x, y: y + 4.5, 'text-anchor': 'middle', 'font-size': 12.5, 'font-weight': 700, fill: '#fff', 'font-family': FONT }, 'T'); pop(tt, e.t);
          } else {
            g2.appendChild(s('circle', { cx: x, cy: y, r: 9, fill: C.red }));
          }
          var hit = s('circle', { cx: x, cy: y, r: 16, fill: 'transparent' }); hit.style.cursor = 'default'; g2.appendChild(hit);
          if (ctx.interactive) {
            hit.addEventListener('mouseenter', function () {
              var reg = (d.regions || [])[e.i] || '';
              tip.textContent = reg + (reg ? ' · ' : '') + (buy ? (wd.buy || 'Buy') : (wd.sell || 'Sell')) + ' ' + (wd.yr || 'Yr') + ' ' + e.t;
              tip.style.left = (x + 16) + 'px'; tip.style.top = (y - 34) + 'px'; tip.style.opacity = '1';
            });
            hit.addEventListener('mouseleave', function () { tip.style.opacity = '0'; });
          }
          svg.appendChild(g2); pop(g2, e.t);
        });
        if (d.note) { var nt = T({ x: W - Rr, y: H - 6, 'text-anchor': 'end', 'font-size': 11, 'font-style': 'italic', fill: C.mute, 'font-family': FONT }, d.note); }
      }
      draw(!!ctx.animate);
      return { dispose: function () { clearAll(timers); } };
    }
  };

  /* ───────────────────────── ausMap ─────────────────────────
     Where we work: Australia, its markets as points, a few of them called out. */
  var MAP = /*MAP_DATA*/{"k":20,"lon0":112.8,"lat0":-9.9,"c":0.89101,"w":732,"h":679,"states":[{"id":"WA","d":"M5.9 321.0L6.8 323.1L6.3 323.9L2.9 317.7L1.9 313.4L3.3 312.4L5.9 321.0ZM288.7 322.0L288.7 435.9L272.1 443.3L258.7 447.3L249.1 448.2L237.7 447.1L233.8 447.9L227.5 452.1L222.2 454.3L213.1 459.7L203.9 462.3L201.8 464.6L197.2 473.9L193.4 478.7L190.8 480.3L188.3 480.1L185.5 481.8L183.0 480.0L177.8 479.8L166.6 481.8L165.0 479.5L153.3 478.5L142.8 479.4L135.8 481.3L132.0 480.7L125.7 481.5L121.8 484.0L118.5 489.4L114.9 491.1L108.6 491.6L95.1 501.7L90.2 503.1L85.2 504.0L66.2 501.8L56.8 497.9L52.1 492.5L49.3 490.5L44.2 488.1L41.5 488.8L39.4 487.1L38.7 483.0L39.1 472.3L42.4 474.9L45.6 474.8L48.4 472.6L51.4 465.9L50.2 455.3L51.8 453.4L52.1 450.0L52.4 439.8L51.6 435.9L42.4 418.2L40.6 413.2L38.7 402.8L38.5 390.7L36.7 384.9L32.6 379.4L31.0 372.9L24.3 363.6L23.1 352.9L21.9 348.9L16.2 339.0L6.9 325.6L9.3 326.9L9.9 323.6L13.9 333.2L16.6 333.9L18.5 332.0L18.8 328.6L14.1 324.0L10.6 316.3L11.6 314.0L13.2 314.5L16.3 318.6L15.7 323.0L16.5 324.6L17.2 325.2L18.8 322.3L21.2 328.4L23.0 329.9L25.2 327.8L25.2 319.0L15.5 301.5L11.0 290.7L11.1 284.6L12.3 279.4L17.1 270.4L17.7 260.3L15.7 254.8L17.7 248.6L20.6 240.8L23.6 238.6L23.0 245.6L24.3 248.5L23.9 251.7L26.8 250.5L34.0 238.5L47.3 231.8L57.2 222.6L69.6 215.1L77.3 214.8L82.1 216.4L87.0 214.9L96.2 209.5L106.1 207.2L112.3 201.9L120.9 202.8L124.2 201.2L136.0 198.8L146.1 194.1L152.1 188.4L161.0 171.5L164.1 169.9L170.1 164.2L170.4 162.7L168.2 161.4L166.6 153.0L166.8 148.3L168.6 144.7L176.8 137.8L180.3 130.7L181.2 130.7L184.3 139.3L191.8 152.4L192.3 142.6L193.6 142.5L196.6 144.4L197.3 140.4L197.0 139.3L195.6 139.4L190.5 131.8L192.9 130.3L192.6 126.5L193.3 125.6L194.8 125.8L197.1 129.6L200.4 127.3L204.9 129.8L213.3 130.1L211.5 128.8L207.7 128.7L206.8 128.0L207.0 124.7L209.9 124.3L211.1 119.4L211.1 118.1L210.4 118.5L208.6 121.5L206.4 117.2L207.4 111.9L209.6 111.9L211.9 109.2L211.9 107.5L216.9 110.1L217.7 111.3L218.5 110.8L218.7 108.1L215.8 108.2L214.5 105.2L217.8 103.4L218.1 102.1L223.7 104.4L224.2 102.3L221.7 100.9L220.6 96.3L222.5 93.7L227.7 91.7L228.6 87.1L230.0 87.8L229.2 92.6L230.6 90.9L232.0 91.4L233.3 94.4L234.3 92.4L235.6 91.9L235.5 89.4L237.2 84.3L236.2 81.5L237.3 81.2L238.5 82.0L239.8 85.3L242.4 82.4L245.4 85.2L249.1 81.1L249.0 77.8L251.3 76.9L261.2 82.6L265.0 85.9L268.9 91.7L274.4 97.0L272.3 103.8L272.1 108.6L273.6 106.5L275.4 108.0L274.0 102.9L279.4 97.8L282.2 97.6L288.7 99.4L288.7 322.0Z"},{"id":"NT","d":"M288.7 322.0L288.7 99.4L291.6 101.8L292.5 105.2L293.5 99.4L296.9 100.7L300.0 104.8L300.0 99.0L303.8 98.6L299.5 94.9L301.1 93.1L299.5 93.2L295.4 89.8L296.9 86.3L301.3 81.6L303.6 73.5L308.9 71.0L311.1 68.0L308.9 64.9L309.5 61.1L312.2 59.7L313.6 55.8L317.5 54.9L317.6 50.6L319.6 50.6L322.0 53.2L322.1 49.3L324.7 48.9L324.7 46.3L328.2 45.6L329.5 43.4L330.4 46.2L332.1 47.5L337.3 47.6L340.2 46.6L343.3 47.6L346.7 45.7L349.5 47.9L350.0 45.5L351.2 44.7L354.9 44.5L353.4 42.7L354.2 35.0L350.6 31.8L343.4 31.5L338.8 27.4L341.5 25.6L345.7 28.1L346.8 26.1L352.1 29.3L354.3 32.1L357.4 29.8L359.3 30.1L363.3 36.1L366.3 36.6L369.5 38.3L376.1 38.6L382.0 42.2L385.2 43.1L387.4 43.2L390.8 41.7L396.1 45.9L399.5 46.4L412.0 38.5L410.5 41.0L411.5 41.9L408.1 45.0L408.2 46.2L408.9 46.8L412.3 45.0L413.6 45.8L414.9 50.5L418.1 50.7L419.3 48.1L417.9 45.5L421.3 41.0L423.1 41.2L424.3 44.7L426.2 46.5L429.4 46.9L430.3 49.0L423.0 57.7L422.7 58.7L424.0 62.1L421.6 66.5L420.8 66.7L418.7 64.8L412.1 68.1L412.2 74.4L413.2 78.2L411.3 85.1L402.8 97.2L403.7 100.5L405.1 102.0L417.1 110.1L418.6 113.4L423.8 116.1L426.0 115.7L425.9 118.7L427.4 119.9L431.3 119.6L436.6 123.3L443.8 126.7L449.1 133.1L449.1 322.0L288.7 322.0ZM430.1 85.6L429.4 87.9L419.4 86.2L421.0 84.5L421.0 79.3L423.8 76.4L425.9 75.6L426.9 78.9L427.8 78.8L428.5 77.0L429.6 78.5L427.5 80.9L426.8 84.3L429.2 85.9L430.1 85.6ZM316.8 36.7L317.3 38.3L315.5 38.7L312.2 37.4L307.9 38.5L307.3 37.7L307.8 35.6L309.0 35.9L310.0 35.2L309.8 32.8L309.2 31.6L311.0 29.2L312.6 28.7L314.7 35.6L316.8 36.7ZM332.8 29.7L333.9 30.7L332.5 33.8L331.2 33.7L329.5 36.2L323.5 40.5L315.6 34.4L314.0 30.9L313.1 26.3L313.7 25.6L317.5 29.5L319.9 29.7L322.8 28.2L324.7 28.7L329.1 25.8L332.8 29.7Z"},{"id":"SA","d":"M288.7 435.9L288.7 322.0L502.6 322.0L503.0 482.9L502.0 482.1L501.9 563.4L495.9 562.6L491.7 559.9L488.5 554.8L480.9 546.9L480.0 543.2L482.2 535.2L479.9 529.4L476.7 523.9L467.6 515.8L466.3 513.6L468.1 514.0L470.1 512.5L472.0 514.2L472.7 510.5L471.9 509.5L470.3 508.9L464.7 512.7L462.8 512.8L458.4 514.8L452.4 514.3L456.2 508.5L458.2 502.5L457.8 497.3L450.7 485.4L447.6 491.1L446.8 496.5L443.6 504.9L439.4 504.6L433.8 506.7L429.2 506.8L431.5 500.3L438.2 500.3L440.0 494.0L439.4 489.6L440.0 485.2L442.8 479.2L447.9 473.6L446.4 466.0L447.7 465.3L448.9 463.9L447.5 457.4L445.2 453.6L445.3 458.5L439.1 465.9L435.5 474.6L424.8 479.9L421.1 482.6L411.5 495.2L413.4 500.9L412.9 501.6L409.7 499.3L407.1 500.8L401.4 494.9L399.7 493.6L397.8 493.7L399.5 491.7L402.4 494.0L403.6 493.6L399.5 481.2L393.6 474.5L392.9 470.9L390.6 467.1L388.6 465.8L383.2 465.3L380.9 461.6L379.6 457.0L381.8 456.6L382.0 453.0L376.5 450.2L371.8 446.1L363.7 445.7L355.6 441.1L346.0 442.1L337.2 435.9L331.3 433.0L326.9 431.9L320.5 434.1L308.8 433.6L288.7 435.9ZM447.8 516.5L449.9 517.1L451.3 519.0L450.3 520.0L446.1 519.4L443.2 520.0L441.8 522.5L439.2 523.5L435.0 521.6L433.9 522.8L429.7 522.9L426.9 522.7L423.1 519.8L424.8 517.0L437.2 513.9L441.7 514.4L442.6 515.1L441.9 516.8L446.1 517.2L447.8 516.5Z"},{"id":"QLD","d":"M449.1 322.0L449.1 133.1L453.4 136.4L458.1 137.8L460.2 137.6L467.1 140.0L468.9 142.3L471.3 148.6L474.7 149.6L485.3 156.1L488.4 156.1L493.8 154.5L499.5 150.3L501.9 142.3L506.4 134.9L507.7 131.3L509.9 123.4L509.5 120.1L510.6 114.1L513.7 103.1L511.8 91.4L513.1 85.1L511.1 80.5L510.9 77.9L514.0 67.2L513.5 60.9L516.5 57.6L518.9 58.1L519.1 56.8L517.7 53.6L514.6 51.8L514.8 49.0L518.0 41.5L519.7 43.1L519.5 39.9L522.8 27.5L523.3 20.9L526.2 19.7L528.5 16.1L531.1 17.0L530.2 19.5L533.2 22.2L534.2 24.3L535.3 28.1L535.9 38.4L538.0 40.4L541.4 41.1L540.0 45.4L540.1 48.1L542.7 50.0L545.3 54.8L548.6 70.9L547.9 76.8L551.6 89.0L555.3 91.3L559.7 88.0L564.4 86.6L567.5 91.9L578.9 100.9L578.3 104.0L578.6 111.5L582.0 123.1L581.4 130.1L587.3 139.6L590.1 140.2L589.9 143.4L593.9 154.7L592.2 167.5L595.6 172.2L597.6 173.1L596.9 178.8L600.2 183.6L606.4 186.7L609.5 187.1L611.9 189.9L614.4 190.3L616.9 189.6L622.7 197.4L624.7 197.9L625.8 199.4L628.7 200.0L633.8 203.8L638.0 204.9L640.8 207.8L643.0 211.6L640.3 211.4L639.5 213.6L641.3 216.7L648.7 224.5L651.0 231.5L653.2 233.6L654.4 242.5L657.6 250.8L659.7 249.8L662.5 253.0L663.0 252.4L661.9 248.2L663.3 245.4L664.3 245.3L667.1 249.5L672.6 253.2L673.2 253.1L673.0 249.7L674.0 249.3L676.5 253.5L676.9 265.5L677.9 271.2L683.5 277.7L689.7 282.2L693.0 282.8L695.5 284.5L700.9 293.9L706.7 298.0L707.5 301.3L710.2 306.0L712.6 307.5L714.8 310.6L715.0 315.8L716.1 318.3L719.3 321.3L717.9 328.1L719.3 341.7L718.5 345.9L725.6 364.9L723.2 366.7L719.8 367.2L718.5 369.0L713.6 368.5L712.0 369.1L709.4 367.9L708.7 368.5L707.3 367.2L705.9 368.9L697.9 372.7L699.8 376.1L699.0 379.5L696.0 380.4L695.4 381.4L693.7 379.7L690.6 381.1L690.1 382.7L687.7 384.8L684.8 380.0L682.8 379.0L680.4 376.2L675.6 374.8L671.3 375.0L669.0 373.3L665.6 373.2L657.2 374.2L655.7 373.3L654.2 373.6L646.5 379.5L644.6 382.0L502.6 382.0L502.6 322.0L449.1 322.0ZM721.4 296.8L722.6 303.3L717.3 317.6L716.0 313.0L717.3 309.1L717.0 305.9L719.7 303.4L720.7 300.5L718.9 298.3L721.4 296.8ZM684.8 273.9L686.0 276.4L685.0 277.5L681.3 272.6L681.8 271.2L685.0 272.6L684.8 273.9ZM477.4 129.9L479.3 132.3L476.9 132.6L474.6 135.2L471.9 136.4L469.5 136.3L471.0 132.6L472.1 131.3L477.4 129.9Z"},{"id":"TAS","d":"M633.3 644.2L633.2 647.2L632.4 647.1L632.2 644.7L630.5 643.3L631.6 642.4L631.1 641.4L627.7 647.2L627.4 650.7L625.7 655.2L626.9 665.1L623.5 666.4L621.0 662.4L621.7 661.6L623.2 662.1L623.7 660.6L619.7 658.9L619.0 661.9L617.5 662.7L616.7 659.9L614.8 657.8L615.6 660.5L614.1 663.4L613.8 666.3L612.5 667.1L609.4 665.1L609.2 666.4L610.8 667.5L607.2 674.2L604.1 674.0L601.4 672.2L592.4 672.9L591.5 669.5L595.7 669.1L595.3 668.3L589.4 667.8L583.9 661.4L582.5 660.5L578.6 652.9L577.4 646.6L580.5 648.8L582.2 651.9L583.0 649.1L580.2 646.6L579.7 644.9L578.0 645.9L578.1 642.4L572.3 634.9L569.6 629.8L567.5 621.6L568.8 615.4L574.6 617.7L578.9 617.4L588.4 622.5L597.3 625.3L601.9 624.8L604.5 623.6L606.7 625.4L606.9 623.2L609.3 621.8L615.2 621.1L617.6 622.0L620.5 618.9L625.0 619.5L626.7 617.6L627.9 617.6L631.1 619.1L632.5 620.9L632.4 638.3L633.3 644.2ZM634.8 609.3L635.7 610.6L634.5 611.7L633.6 611.9L633.0 610.7L629.1 611.0L627.6 610.1L628.3 609.1L633.1 608.1L634.8 609.3ZM631.7 604.0L632.9 605.5L629.2 607.2L625.3 602.3L625.1 600.1L623.1 599.4L626.1 596.5L627.3 597.2L630.4 600.8L632.6 601.7L631.7 604.0ZM558.1 597.7L558.5 601.1L556.6 603.6L554.2 604.4L553.1 600.1L553.5 596.8L555.1 593.7L557.6 594.8L558.1 597.7Z"},{"id":"VIC","d":"M501.9 563.4L502.0 482.1L510.9 485.7L513.0 485.8L516.1 484.2L523.2 485.5L527.0 488.7L527.9 493.9L530.5 497.5L531.4 497.7L534.1 493.7L535.6 495.1L544.0 497.8L545.4 505.4L547.8 506.7L548.6 508.5L550.9 510.2L558.9 514.7L567.9 523.8L570.2 524.5L572.3 524.1L573.2 523.5L572.8 521.6L574.0 519.7L581.5 518.7L588.3 521.5L595.5 523.1L600.0 521.9L610.3 524.1L612.3 522.7L615.2 523.4L617.6 521.1L619.0 521.7L623.0 521.1L626.0 522.4L630.8 534.5L629.6 537.5L631.1 538.1L661.9 552.0L661.7 552.6L659.5 553.0L653.7 557.4L631.9 558.6L625.1 560.7L616.5 566.4L606.9 575.3L595.5 576.5L595.5 577.7L597.6 579.9L599.2 578.4L599.9 578.8L600.2 583.3L598.8 584.9L597.7 584.5L594.5 579.3L592.9 578.7L590.5 580.0L587.9 575.3L584.6 575.1L580.9 572.7L582.1 570.3L583.5 569.9L582.3 566.9L579.0 566.8L577.2 569.7L573.1 572.0L568.8 568.8L572.2 568.9L575.0 566.1L575.9 563.8L571.9 560.0L563.0 564.7L566.5 565.2L567.8 566.2L557.8 571.2L552.6 576.0L547.8 578.4L542.2 576.9L528.5 569.7L523.7 570.0L519.0 567.7L515.4 567.4L513.1 569.8L510.1 569.3L506.3 565.4L501.9 563.4Z"},{"id":"ACT","d":"M652.3 508.6L648.4 509.7L647.6 510.8L646.6 514.2L647.0 518.6L646.0 520.3L644.2 519.7L643.3 518.4L643.1 516.9L641.4 516.2L641.1 514.7L642.0 508.2L647.0 504.9L652.3 508.6Z"},{"id":"NSW","d":"M503.0 482.9L502.6 382.0L644.6 382.0L646.5 379.5L654.2 373.6L655.7 373.3L657.2 374.2L665.6 373.2L669.0 373.3L671.3 375.0L675.6 374.8L680.4 376.2L682.8 379.0L684.8 380.0L687.7 384.8L690.1 382.7L690.6 381.1L693.7 379.7L695.4 381.4L696.0 380.4L699.0 379.5L699.8 376.1L697.9 372.7L705.9 368.9L707.3 367.2L708.7 368.5L709.4 367.9L712.0 369.1L713.6 368.5L718.5 369.0L719.8 367.2L723.2 366.7L725.6 364.9L726.6 366.8L727.1 379.1L722.6 387.8L721.2 399.8L716.9 413.3L717.2 420.1L715.4 430.7L712.6 437.7L708.5 442.9L706.9 450.8L702.4 455.6L701.0 455.6L701.9 456.4L701.5 457.1L695.2 460.0L689.3 469.0L688.4 472.4L685.9 473.6L686.5 476.0L685.7 480.5L685.1 481.7L684.3 481.3L683.0 482.1L684.9 482.6L680.0 487.9L676.8 499.8L677.2 502.3L675.3 502.8L675.5 504.4L673.0 506.3L666.4 518.7L664.0 533.0L662.2 538.9L662.7 547.2L661.9 552.0L629.6 537.5L630.8 534.5L626.0 522.4L623.0 521.1L619.0 521.7L617.6 521.1L615.2 523.4L612.3 522.7L610.3 524.1L600.0 521.9L595.5 523.1L588.3 521.5L581.5 518.7L574.0 519.7L572.8 521.6L573.2 523.5L570.2 524.5L565.3 521.9L558.9 514.7L550.9 510.2L548.6 508.5L547.8 506.7L545.4 505.4L544.0 497.8L535.6 495.1L534.1 493.7L531.4 497.7L530.5 497.5L527.9 493.9L527.0 488.7L523.2 485.5L516.1 484.2L513.0 485.8L510.9 485.7L503.0 482.9Z"}]}/*END_MAP_DATA*/;
  var ausMap = {
    label: 'Australia map',
    base: { w: 760, h: 700 },
    defaults: function () {
      return { markets: [{ name: 'Sydney', lat: -33.87, lon: 151.21 }, { name: 'Melbourne', lat: -37.81, lon: 144.96, hi: true }, { name: 'Brisbane', lat: -27.47, lon: 153.03 }, { name: 'Perth', lat: -31.95, lon: 115.86 },
        { name: 'Adelaide', lat: -34.93, lon: 138.6 }, { name: 'Hobart', lat: -42.88, lon: 147.33 }, { name: 'Darwin', lat: -12.46, lon: 130.84, hi: true }, { name: 'Canberra', lat: -35.28, lon: 149.13 }, { name: 'Townsville', lat: -19.26, lon: 146.82, hi: true }] };
    },
    create: function (host, data, ctx) {
      var W = 760, H = 700, timers = [];
      host.style.cssText += ';position:relative;font-family:' + FONT + ';';
      if (!MAP) { host.textContent = 'Map data missing.'; return { dispose: function () {} }; }
      var ox = (W - MAP.w) / 2, oy = (H - MAP.h) / 2;
      var P = function (lat, lon) { return [ox + (lon - MAP.lon0) * MAP.c * MAP.k, oy + (MAP.lat0 - lat) * MAP.k]; };
      var card = h('div', 'position:absolute;inset:0;border-radius:16px;background:radial-gradient(120% 90% at 30% 20%,rgba(255,255,255,.06) 0%,rgba(0,0,0,.22) 70%),' + C.ink2 + ';border:1px solid ' + C.edge + ';overflow:hidden');
      host.appendChild(card);
      var svg = s('svg', { viewBox: '0 0 ' + W + ' ' + H, width: W, height: H }); svg.style.cssText = 'position:absolute;inset:0';
      card.appendChild(svg);
      var gS = s('g', { transform: 'translate(' + ox + ' ' + oy + ')' }); svg.appendChild(gS);
      var order = { WA: 0, NT: 1, SA: 2, QLD: 3, NSW: 4, ACT: 5, VIC: 6, TAS: 7 };
      MAP.states.forEach(function (stt) {
        var p = s('path', { d: stt.d, fill: 'rgba(255,255,255,.07)', stroke: C.edge, 'stroke-width': 1.2, 'stroke-linejoin': 'round' });
        p.style.cssText = 'transition:opacity .6s ease, fill .25s;' + (ctx.animate ? 'opacity:0;' : '');
        gS.appendChild(p);
        if (ctx.animate) later(timers, 80 + (order[stt.id] || 0) * 90, function () { p.style.opacity = '1'; });
      });
      var tip = h('div', 'position:absolute;z-index:3;pointer-events:none;opacity:0;transition:opacity .15s;background:#fff;color:' + C.ink + ';font-size:12.5px;font-weight:700;padding:6px 10px;border-radius:8px;white-space:nowrap;box-shadow:0 8px 20px rgba(0,0,0,.35)');
      card.appendChild(tip);
      var mk = (data.markets || []).slice().sort(function (a, b) { return b.lat - a.lat; });   /* north first */
      mk.forEach(function (m, i) {
        var xy = P(m.lat, m.lon), g = s('g', {});
        g.style.cssText = 'transition:opacity .35s ease;' + (ctx.animate ? 'opacity:0;' : '');
        if (m.hi) {
          var ring = s('circle', { cx: xy[0], cy: xy[1], r: 9, fill: 'none', stroke: C.tealHi, 'stroke-width': 2 });
          if (ctx.interactive && !reduced()) ring.innerHTML = '<animate attributeName="r" values="8;20;8" dur="2.6s" repeatCount="indefinite"/><animate attributeName="opacity" values=".9;0;.9" dur="2.6s" repeatCount="indefinite"/>';
          g.appendChild(ring);
          g.appendChild(s('circle', { cx: xy[0], cy: xy[1], r: 7, fill: C.tealHi, stroke: '#fff', 'stroke-width': 2 }));
        } else {
          g.appendChild(s('circle', { cx: xy[0], cy: xy[1], r: 4, fill: 'rgba(255,255,255,.55)' }));
        }
        var hit = s('circle', { cx: xy[0], cy: xy[1], r: 11, fill: 'transparent' }); g.appendChild(hit);
        svg.appendChild(g);
        if (m.hi) {
          var left = m.side === 'left';
          var lab = h('div', 'position:absolute;top:' + (xy[1] - 15) + 'px;' + (left ? 'right:' + (W - xy[0] + 16) : 'left:' + (xy[0] + 16)) + 'px;background:' + C.teal + ';color:#fff;font-size:13px;font-weight:700;padding:6px 11px;border-radius:8px;white-space:nowrap;' +
            'transition:opacity .35s ease, transform .35s ease;' + (ctx.animate ? 'opacity:0;transform:translateY(6px);' : ''), esc(m.name));
          card.appendChild(lab);
          if (ctx.animate) later(timers, 1200 + i * 30, function () { lab.style.opacity = '1'; lab.style.transform = 'none'; });
        }
        if (ctx.interactive) {
          hit.addEventListener('mouseenter', function () { if (m.hi) return; tip.textContent = m.name; tip.style.left = (xy[0] + 12) + 'px'; tip.style.top = (xy[1] - 32) + 'px'; tip.style.opacity = '1'; });
          hit.addEventListener('mouseleave', function () { tip.style.opacity = '0'; });
        }
        if (ctx.animate) later(timers, 800 + i * 34, function () { g.style.opacity = '1'; });
      });
      return { dispose: function () { clearAll(timers); } };
    }
  };

  /* ───────────────────────── ring ─────────────────────────
     One share of a whole, counted up. */
  var ring = {
    label: 'Percent ring',
    base: { w: 380, h: 380 },
    defaults: function () { return { value: 45, suffix: '%', decimals: 0 }; },
    create: function (host, data, ctx) {
      var W = 380, R = 150, CIRC = 2 * Math.PI * R, v = Math.max(0, Math.min(100, +data.value || 0)), raf = 0, timers = [];
      host.style.cssText += ';position:relative;font-family:' + FONT + ';';
      var svg = s('svg', { viewBox: '0 0 ' + W + ' ' + W, width: W, height: W }); host.appendChild(svg);
      svg.appendChild(s('circle', { cx: W / 2, cy: W / 2, r: R, fill: 'none', stroke: C.line, 'stroke-width': 26 }));
      var arc = s('circle', { cx: W / 2, cy: W / 2, r: R, fill: 'none', stroke: C.teal, 'stroke-width': 26, 'stroke-linecap': 'round', transform: 'rotate(-90 ' + W / 2 + ' ' + W / 2 + ')' });
      arc.style.cssText = 'stroke-dasharray:' + CIRC + ';stroke-dashoffset:' + (ctx.animate ? CIRC : CIRC * (1 - v / 100)) + ';transition:stroke-dashoffset 1.6s cubic-bezier(.3,.8,.3,1);';
      svg.appendChild(arc);
      var num = h('div', 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:92px;font-weight:700;color:' + C.ink + ';letter-spacing:-2px');
      var dec = +data.decimals || 0, sfx = '<span style="font-size:46px;font-weight:700;color:' + C.teal + ';margin-left:4px;letter-spacing:0">' + esc(data.suffix == null ? '%' : data.suffix) + '</span>';
      num.innerHTML = (ctx.animate ? (0).toFixed(dec) : v.toFixed(dec)) + sfx;
      host.appendChild(num);
      if (ctx.animate) {
        later(timers, 120, function () {
          arc.style.strokeDashoffset = String(CIRC * (1 - v / 100));
          var t0 = performance.now();
          (function tick(now) {
            var k = Math.min(1, (now - t0) / 1500), e = 1 - Math.pow(1 - k, 3);
            num.innerHTML = (v * e).toFixed(dec) + sfx;
            if (k < 1) raf = requestAnimationFrame(tick);
          })(t0);
        });
      }
      return { dispose: function () { clearAll(timers); cancelAnimationFrame(raf); } };
    }
  };

  var KINDS = { hubSpoke: hubSpoke, pillars: pillars, strategy: strategy, ausMap: ausMap, ring: ring };

  function mount(host, o, ctx) {
    var kind = KINDS[o && o.kind];
    while (host.firstChild) host.removeChild(host.firstChild);
    if (!kind) { host.textContent = 'Unknown scene: ' + (o && o.kind); return { dispose: function () {} }; }
    ctx = ctx || {}; if (!ctx.state) ctx.state = {};
    if (ctx.animate && reduced()) ctx.animate = false;
    try { return kind.create(host, o.data || kind.defaults(), ctx) || { dispose: function () {} }; }
    catch (e) { host.textContent = 'Scene failed to draw.'; try { console.error('[present-scenes]', o.kind, e); } catch (_) {} return { dispose: function () {} }; }
  }

  window.PresScenes = {
    kinds: KINDS,
    mount: mount,
    base: function (kind) { return (KINDS[kind] || {}).base || { w: 800, h: 450 }; },
    defaults: function (kind) { return KINDS[kind] ? KINDS[kind].defaults() : {}; },
    icon: function (inner, size, color) { return icon(safeIcon(inner), size || 24, color || C.ink); }
  };
})();
