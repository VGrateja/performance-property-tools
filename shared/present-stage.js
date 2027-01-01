/* ═══════════════════════════════════════════════════════════════════════
   present-stage.js — "Live stage" for the Presentation builder.

   Everything here is optional per element and stored on the overlay, so a deck
   that uses none of it draws exactly as before:

     o.anim = { fx, step, gap, rows, stagger, from }   entrance, Present mode only
        fx: fade · rise · left · right · pop · wipe · grow · sweep
        Elements build in by themselves, one step after another (no clicks).
     o.fx   = { spot, reveal:[ids], hide, showStatic, zoom (true on a picture, or a picture's id) }
        spot   hovering one dims the other spot-marked elements on the slide
        reveal hovering (or clicking, to pin) shows the listed hidden elements
        hide   this element waits for a reveal; showStatic = it is the one shown
               by default and in thumbnails / PDF / PowerPoint
        zoom   click a picture to open it large and scrollable
     type 'scene'  → drawn by present-scenes.js

   Present-mode tools (session only, nothing is saved, the deck is not changed):
     /  Ask the deck     a market's live numbers and price chart, mid-talk
     T  Time machine     wind the charts on this slide back to a year
     G  Guess first      hide a chart, mark the room's guess, then reveal
     P  Proof            show where each live element's data comes from
   Builder tools: the Live panel (insert scenes, set effects) and Pre-flight.

   The builder calls in through PresStage.attach(api) and a handful of hooks.
   No network calls are made from this file; data comes from the builder's own
   read paths. No AI.
   ═══════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var api = null;
  var visitId = 0, visitT0 = 0, timers = [], sceneCtrls = [], sceneState = {}, sceneSeen = {};
  var askOverride = {};                 /* overlay id → { slug, name, spec } (session only) */
  var guess = null, tm = null, proofOn = false, previewing = false;
  var record = null, lastRecord = '';
  var FX = ['fade', 'rise', 'left', 'right', 'pop', 'wipe', 'grow', 'sweep'];
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  function $(sel, root) { return (root || document).querySelector(sel); }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function txt(html) { var d = document.createElement('div'); d.innerHTML = String(html || ''); return (d.textContent || '').replace(/\s+/g, ' ').trim(); }
  function reduced() { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (_) { return false; } }
  function isPresent() { return document.body.classList.contains('pres-fullscreen'); }
  function isEdit() { return !!(api && api.isEdit()); }
  function live() { return isPresent() || previewing; }
  function byId(arr, id) { for (var i = 0; i < arr.length; i++) if (arr[i] && arr[i].id === id) return arr[i]; return null; }
  function ovEl(slot, id) { try { return slot.querySelector('.pres-overlay[data-id="' + CSS.escape(String(id)) + '"]'); } catch (_) { return null; } }

  /* ───────────── styles (one tag, added once) ───────────── */
  function css() {
    if ($('#ps-style')) return;
    try { if (window.CSS && CSS.registerProperty) CSS.registerProperty({ name: '--ps-a', syntax: '<angle>', inherits: false, initialValue: '0deg' }); } catch (_) {}
    var st = el('style'); st.id = 'ps-style';
    st.textContent = [
      '.ps-anim{transition:opacity .55s ease,transform .6s cubic-bezier(.2,.8,.3,1),clip-path .7s cubic-bezier(.3,.7,.3,1)}',
      '.ps-pre{opacity:0!important}',
      '.ps-pre.ps-fx-rise{transform:translateY(20px)}.ps-pre.ps-fx-left{transform:translateX(-30px)}.ps-pre.ps-fx-right{transform:translateX(30px)}',
      '.ps-pre.ps-fx-pop{transform:scale(.84)}',
      '.ps-fx-wipe{clip-path:inset(0 0 0 0)}.ps-pre.ps-fx-wipe{opacity:1!important;clip-path:inset(0 100% 0 0)}',
      '.ps-fx-grow{transform-origin:0 50%}.ps-pre.ps-fx-grow{opacity:1!important;transform:scaleX(0)}',
      '.ps-fx-sweep.ps-pre,.ps-fx-sweep.ps-go{-webkit-mask-image:conic-gradient(from var(--ps-from,180deg),#000 var(--ps-a),transparent var(--ps-a));mask-image:conic-gradient(from var(--ps-from,180deg),#000 var(--ps-a),transparent var(--ps-a))}',
      '.ps-pre.ps-fx-sweep{opacity:1!important;--ps-a:0deg}',
      '@keyframes ps-sweep{0%{--ps-a:0deg}21%{--ps-a:90deg}27%{--ps-a:90deg}46%{--ps-a:180deg}52%{--ps-a:180deg}71%{--ps-a:270deg}77%{--ps-a:270deg}100%{--ps-a:360deg}}',
      '.ps-fx-sweep.ps-go{animation:ps-sweep 3.6s ease-in-out forwards}',
      'tr.ps-row{transition:opacity .4s ease,transform .45s ease}tr.ps-row.ps-pre{transform:translateY(8px)}',
      '.ps-spot{transition:opacity .25s ease,filter .25s ease}.ps-dim{opacity:.34!important}',
      '.ps-hidden{opacity:0!important;pointer-events:none!important;transform:scale(.97)}.ps-rev{transition:opacity .3s ease,transform .3s ease}',
      '.ps-src{cursor:pointer}.ps-zoom{cursor:zoom-in}',
      'body.pres-edit-mode .ps-edit-hide{outline:1.5px dashed #00a0b4;outline-offset:2px}',
      '.pres-overlay-scene .ps-scene-host{position:absolute;left:0;top:0;transform-origin:0 0}',
      /* lightbox */
      '.ps-lightbox{position:fixed;inset:0;z-index:100000;background:rgba(15,18,24,.9);display:flex;overflow:auto;padding:36px 24px 84px;cursor:zoom-out}',
      '.ps-lightbox img{margin:auto;flex:0 0 auto;max-width:none;height:auto;border-radius:8px;box-shadow:0 24px 70px rgba(0,0,0,.6);background:#fff;cursor:zoom-in;user-select:none;-webkit-user-drag:none;touch-action:none}',
      '.ps-lightbox img.max{cursor:grab}.ps-lightbox img.drag{cursor:grabbing}',
      '.ps-lb-bar{position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:100001;display:flex;align-items:center;gap:4px;padding:6px 8px;border-radius:13px;background:rgba(23,27,36,.95);border:1px solid rgba(0,160,180,.4);box-shadow:0 12px 34px rgba(0,0,0,.45);cursor:default;white-space:nowrap}',
      '.ps-lb-bar button{font:700 15px Montserrat,Arial,sans-serif;color:#fff;background:transparent;border:0;border-radius:8px;min-width:34px;height:32px;padding:0 10px;cursor:pointer}.ps-lb-bar button:hover{background:#00a0b4}',
      '.ps-lb-bar b{font-size:13px;font-weight:700;min-width:52px;text-align:center}.ps-lb-bar em{font-style:normal;font-size:11.5px;font-weight:500;color:rgba(255,255,255,.68);padding:0 8px 0 10px}',
      /* dock + panels: dark teal ground, teal accent, Montserrat (brand) */
      '.ps-ui{font-family:Montserrat,Arial,sans-serif;color:#fff;box-sizing:border-box}.ps-ui *{box-sizing:border-box}',
      '.ps-dock{position:fixed;left:50%;bottom:18px;transform:translate(-50%,14px);z-index:99990;display:none;gap:6px;padding:7px;border-radius:14px;background:rgba(23,27,36,.92);border:1px solid rgba(0,160,180,.4);box-shadow:0 12px 34px rgba(0,0,0,.45);opacity:0;transition:opacity .25s ease,transform .25s ease}',
      'body.pres-fullscreen .ps-dock{display:flex}.ps-dock.on{opacity:1;transform:translate(-50%,0)}',
      '.ps-dock button{font:600 12.5px Montserrat,Arial,sans-serif;color:#fff;background:transparent;border:0;border-radius:9px;padding:8px 12px;cursor:pointer;display:flex;align-items:center;gap:8px;white-space:nowrap}',
      '.ps-dock button:hover,.ps-dock button.on{background:#00a0b4}.ps-dock kbd{font:600 11px Montserrat,Arial,sans-serif;background:rgba(255,255,255,.14);border-radius:5px;padding:2px 6px}',
      '.ps-card{position:fixed;z-index:99991;background:#171b24;border:1px solid rgba(0,160,180,.4);border-radius:16px;box-shadow:0 24px 70px rgba(0,0,0,.55);padding:18px 20px}',
      '.ps-ask{left:50%;top:9vh;transform:translateX(-50%);width:min(880px,92vw)}',
      '.ps-ask input,.ps-panel input,.ps-panel select,.ps-panel textarea{font:500 14px Montserrat,Arial,sans-serif;color:#fff;background:rgba(0,0,0,.3);border:1px solid rgba(0,160,180,.4);border-radius:9px;padding:9px 12px;outline:none;width:100%}',
      '.ps-ask input{font-size:20px;font-weight:600;padding:13px 16px}.ps-ask input:focus,.ps-panel input:focus,.ps-panel select:focus,.ps-panel textarea:focus{border-color:#00a0b4}',
      '.ps-sugg{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}.ps-sugg button,.ps-btn{font:600 12.5px Montserrat,Arial,sans-serif;color:#fff;background:rgba(255,255,255,.08);border:1px solid rgba(0,160,180,.4);border-radius:8px;padding:7px 11px;cursor:pointer}',
      '.ps-sugg button:hover,.ps-btn:hover,.ps-sugg button.on{background:#00a0b4;border-color:#00a0b4}',
      '.ps-ask h3{margin:16px 0 4px;font-size:30px;font-weight:700}.ps-ask h3 em{font-style:italic;color:#00a0b4}',
      '.ps-stats{display:grid;grid-template-columns:repeat(5,1fr);gap:10px;margin:10px 0 12px}.ps-stat{background:rgba(0,0,0,.3);border:1px solid rgba(0,160,180,.4);border-radius:12px;padding:11px 12px}',
      '.ps-stat b{display:block;font-size:22px;font-weight:700;color:#00c4f5}.ps-stat span{display:block;margin-top:3px;font-size:11px;font-weight:500;color:rgba(255,255,255,.68)}',
      '.ps-askchart{height:330px;background:#fff;border-radius:12px;overflow:hidden;position:relative}',
      '.ps-hint{margin-top:10px;font-size:11.5px;color:rgba(255,255,255,.68)}',
      '.ps-chip{position:fixed;z-index:99989;left:50%;top:14px;transform:translateX(-50%);background:#00a0b4;color:#fff;font:700 13px Montserrat,Arial,sans-serif;border-radius:999px;padding:7px 16px;box-shadow:0 8px 24px rgba(0,0,0,.35);display:flex;gap:12px;align-items:center}',
      '.ps-chip button{font:600 12px Montserrat,Arial,sans-serif;background:rgba(255,255,255,.2);color:#fff;border:0;border-radius:999px;padding:4px 10px;cursor:pointer}',
      /* Time machine: one slim row at the top, where Guess first's question stands, so it never lies over a tall chart's year labels; below the chip while one shows */
      '.ps-tm{left:50%;top:14px;transform:translateX(-50%);width:min(720px,90vw);padding:8px 16px;border-radius:14px;display:flex;align-items:center;gap:12px;font-size:12px;color:rgba(255,255,255,.68)}.ps-tm.below{top:58px}',
      '.ps-tm input[type=range]{flex:1;min-width:0;accent-color:#00a0b4}.ps-tm .at{white-space:nowrap}.ps-tm .at b{font-size:15px;color:#fff;font-variant-numeric:tabular-nums}',
      '.ps-proof{position:absolute;left:6px;top:6px;z-index:5;background:#171b24;color:#fff;font:600 11.5px Montserrat,Arial,sans-serif;border:1px solid #00a0b4;border-radius:999px;padding:5px 11px;pointer-events:none;white-space:nowrap}',
      '.ps-proof i{display:inline-block;width:7px;height:7px;border-radius:50%;background:#71b357;margin-right:7px}.ps-proof.fixed i{background:#ffa91f}',
      '.ps-curtain{position:absolute;z-index:3;border-radius:6px;cursor:crosshair;background:rgba(140,150,160,.12);-webkit-backdrop-filter:blur(40px);backdrop-filter:blur(40px);clip-path:inset(0 0 0 0);transition:clip-path 1.8s cubic-bezier(.3,.7,.3,1)}',
      '.ps-guess-line{position:absolute;height:0;border-top:2px dashed #e72347;pointer-events:none;z-index:4}.ps-guess-dot{position:absolute;width:14px;height:14px;margin:-7px 0 0 -7px;border-radius:50%;background:#e72347;border:2px solid #fff;pointer-events:none;z-index:4}',
      '.ps-guess-lab{position:absolute;transform:translate(10px,-130%);background:#e72347;color:#fff;font:700 13px Montserrat,Arial,sans-serif;border-radius:7px;padding:4px 9px;pointer-events:none;z-index:4;white-space:nowrap}',
      /* builder panel */
      '.ps-panel{right:16px;top:118px;width:340px;max-height:calc(100vh - 150px);overflow:auto;padding:14px 16px 16px}',
      '.ps-panel h4{margin:14px 0 7px;font-size:11px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#00c4f5}.ps-panel h4:first-child{margin-top:0}',
      '.ps-panel label{display:block;font-size:12px;font-weight:500;color:rgba(255,255,255,.68);margin:8px 0 4px}.ps-panel .grid{display:grid;grid-template-columns:1fr 1fr;gap:6px}',
      '.ps-panel .row{display:flex;gap:8px;align-items:center}.ps-panel .row input[type=checkbox]{width:auto}.ps-panel .row span{font-size:12.5px}',
      '.ps-panel .x{position:absolute;right:10px;top:8px;background:transparent;border:0;color:rgba(255,255,255,.68);font-size:20px;cursor:pointer}',
      '.ps-panel .muted{font-size:12px;color:rgba(255,255,255,.68);line-height:1.5}',
      '.ps-pf{left:50%;top:8vh;transform:translateX(-50%);width:min(760px,92vw);max-height:80vh;overflow:auto}.ps-pf h3{margin:0 0 4px;font-size:22px}',
      '.ps-pf li{list-style:none;margin:0;padding:9px 12px;border-radius:9px;display:flex;gap:12px;align-items:flex-start;font-size:13px;cursor:pointer}.ps-pf li:hover{background:rgba(255,255,255,.08)}',
      '.ps-pf ul{margin:8px 0 0;padding:0}.ps-pf .tag{flex:0 0 auto;font-size:10.5px;font-weight:700;border-radius:6px;padding:3px 7px;min-width:62px;text-align:center}',
      '.ps-pf .fix{background:#e72347}.ps-pf .chk{background:#ffa91f;color:#171b24}.ps-pf .inf{background:rgba(0,160,180,.4)}.ps-pf .pg{flex:0 0 auto;color:rgba(255,255,255,.68);min-width:56px}'
    ].join('\n');
    document.head.appendChild(st);
  }

  /* ───────────── date tokens ─────────────
     {last_month} → "November 2026" (the month before today), {this_month},
     {this_year}. Resolved from the clock, so a date line never goes stale. */
  function dateTokens(html) {
    if (typeof html !== 'string' || html.indexOf('{') < 0) return html;
    var now = new Date();
    return html.replace(/\{(last_month|this_month|this_year)\}/gi, function (_, k) {
      k = k.toLowerCase();
      if (k === 'this_year') return String(now.getFullYear());
      var d = new Date(now.getFullYear(), now.getMonth() - (k === 'last_month' ? 1 : 0), 1);
      return MONTHS[d.getMonth()] + ' ' + d.getFullYear();
    });
  }

  /* ───────────── visits + entrance ───────────── */
  function visit() {
    visitId++; visitT0 = Date.now(); sceneSeen = {};
    clearGuess(); closeTm(true); closeLightbox();
    if (record && api) record.slides.push({ i: api.slideIdx(), t: Date.now() });
  }
  function clearTimers() { while (timers.length) clearTimeout(timers.pop()); }

  function beforeRender() {
    clearTimers();
    sceneCtrls.forEach(function (c) { try { c.dispose(); } catch (_) {} });
    sceneCtrls = [];
  }

  function afterRender(slot, arr) {
    if (!api || !slot) return;
    css(); bindSlot(slot);
    arr = arr || [];
    if (window.PresCompare) window.PresCompare.afterRender(slot, arr);   /* market chips on a compare chart */
    var edit = isEdit() && !document.body.classList.contains('pres-exporting');   /* a PDF made from Edit mode draws the slide as an audience sees it */
    /* static state: hidden reveal targets, cursors, spot marks */
    arr.forEach(function (o) {
      if (!o || !o.fx) return;
      var e = ovEl(slot, o.id); if (!e) return;
      if (o.fx.hide) {
        if (edit) e.classList.add('ps-edit-hide');
        else { e.classList.add('ps-rev'); if (!o.fx.showStatic) e.classList.add('ps-hidden'); }
      }
      if (!edit) {
        if (o.fx.reveal && o.fx.reveal.length) e.classList.add('ps-src');
        if (o.fx.zoom && (o.type === 'image' || typeof o.fx.zoom === 'string')) e.classList.add('ps-zoom');
        if (o.fx.spot) e.classList.add('ps-spot');
      }
    });
    if (proofOn && !edit) paintProof(slot, arr);
    if (edit || !live() || reduced()) return;
    /* entrance cascade */
    var seq = [];
    arr.forEach(function (o, i) { if (o && o.anim && o.anim.fx && o.type !== 'connector') seq.push({ o: o, k: (o.anim.step != null ? +o.anim.step : 1000 + i), i: i }); });
    if (!seq.length) return;
    seq.sort(function (a, b) { return a.k - b.k || a.i - b.i; });
    var elapsed = Date.now() - visitT0, cursor = 260, lastK = null, groupStart = 260, endAll = 260;
    seq.forEach(function (it) {
      var o = it.o, e = ovEl(slot, o.id); if (!e) return;
      if (it.k !== lastK) { groupStart = cursor; lastK = it.k; }
      var start = groupStart + (+o.anim.delay || 0), fx = FX.indexOf(o.anim.fx) >= 0 ? o.anim.fx : 'fade';
      var gap = (o.anim.gap != null ? +o.anim.gap : 140), span = 0;
      if (o.type === 'table' && o.anim.rows) {
        var rows = e.querySelectorAll('tr'), stg = +o.anim.stagger || 85;
        Array.prototype.forEach.call(rows, function (tr, r) {
          var at = start + r * stg; tr.classList.add('ps-row');
          if (at > elapsed) { tr.classList.add('ps-pre'); timers.push(setTimeout(function () { tr.classList.remove('ps-pre'); }, at - elapsed)); }
        });
        span = rows.length * stg;
      } else {
        e.classList.add('ps-fx-' + fx);
        if (fx === 'sweep' && o.anim.from != null) e.style.setProperty('--ps-from', (+o.anim.from) + 'deg');
        if (start > elapsed) {
          e.classList.add('ps-pre');
          timers.push(setTimeout(function () {
            if (fx === 'sweep') { e.classList.add('ps-go'); e.classList.remove('ps-pre'); timers.push(setTimeout(function () { e.classList.remove('ps-go', 'ps-fx-sweep'); }, 3700)); }
            else { e.classList.add('ps-anim'); e.classList.remove('ps-pre'); timers.push(setTimeout(function () { e.classList.remove('ps-anim', 'ps-fx-' + fx); }, 900)); }
          }, start - elapsed));
        } else e.classList.remove('ps-fx-' + fx);
        span = (fx === 'sweep') ? 3600 : 0;
      }
      cursor = Math.max(cursor, start + gap + span); endAll = Math.max(endAll, start + span);
    });
    /* connector lines arrive with the middle of the cascade */
    var layer = slot.querySelector('.pres-connector-layer');
    if (layer) {
      var at = 260 + (endAll - 260) * 0.45;
      if (at > elapsed) { layer.style.transition = 'opacity .6s ease'; layer.style.opacity = '0'; timers.push(setTimeout(function () { layer.style.opacity = '1'; }, at - elapsed)); }
    }
  }

  /* ───────────── hover: spotlight + reveal, click: pin + zoom ───────────── */
  var pinned = null;
  function bindSlot(slot) {
    if (slot._psBound) return; slot._psBound = true;
    slot.addEventListener('mouseover', function (ev) { if (isEdit()) return; hover(slot, ev.target); });
    slot.addEventListener('mouseleave', function () { if (isEdit()) return; hover(slot, null); });
    slot.addEventListener('click', function (ev) {
      if (isEdit()) return;
      var e = ev.target.closest && ev.target.closest('.pres-overlay'); if (!e) return;
      var o = byId(api.overlays(), e.dataset.id); if (!o || !o.fx) return;
      if (o.fx.zoom) { var ze = typeof o.fx.zoom === 'string' ? ovEl(slot, o.fx.zoom) : (o.type === 'image' ? e : null), im = ze && ze.querySelector('img'); if (im && im.src) { openLightbox(im.src); return; } }
      if (o.fx.reveal && o.fx.reveal.length) { pinned = (pinned === o.id) ? null : o.id; showReveal(slot, pinned ? o : null); }
    });
  }
  function hover(slot, target) {
    var arr = api.overlays(), e = target && target.closest ? target.closest('.pres-overlay') : null;
    var o = e ? byId(arr, e.dataset.id) : null;
    /* spotlight */
    var key = o && o.fx && o.fx.spot;
    arr.forEach(function (x) {
      if (!x || !x.fx || !x.fx.spot) return;
      var xe = ovEl(slot, x.id); if (xe) xe.classList.toggle('ps-dim', !!key && x.fx.spot !== key);
    });
    /* reveal (hover), unless something is pinned */
    if (pinned) return;
    if (o && o.fx && o.fx.reveal && o.fx.reveal.length) showReveal(slot, o);
    else if (!o || !(o.fx && o.fx.hide)) showReveal(slot, null);
  }
  function showReveal(slot, src) {
    var arr = api.overlays(), want = {};
    if (src) (src.fx.reveal || []).forEach(function (id) { want[id] = 1; });
    arr.forEach(function (x) {
      if (!x || !x.fx || !x.fx.hide) return;
      var xe = ovEl(slot, x.id); if (!xe) return;
      var show = src ? !!want[x.id] : !!x.fx.showStatic;
      xe.classList.toggle('ps-hidden', !show);
    });
  }
  /* A picture opened large can be zoomed further (to 6x): click or scroll to
     zoom at the pointer, drag to move, + / - / 0 on the keyboard, or the bar.
     A click on the dark surround closes it. */
  var lightbox = null, lb = null, LB_MAX = 6;
  function openLightbox(src) {
    closeLightbox();
    lightbox = el('div', 'ps-lightbox'); var im = el('img'); im.alt = ''; im.draggable = false; lightbox.appendChild(im);
    var bar = el('div', 'ps-lb-bar ps-ui', '<button type="button" data-z="out" title="Zoom out (-)">&minus;</button><b>100%</b><button type="button" data-z="in" title="Zoom in (+)">+</button><button type="button" data-z="fit" title="Back to fit (0)">Fit</button><em>Click or scroll to zoom, drag to move</em><button type="button" data-z="x" title="Close (Esc)">&times;</button>');
    lightbox.appendChild(bar);
    lb = { im: im, z: 1, base: 0, lab: $('b', bar), moved: false };
    im.addEventListener('load', function () { if (!lb || lb.im !== im) return; lb.base = Math.max(120, Math.min(im.naturalWidth || 1500, 1500, window.innerWidth * 0.96 - 48)); lbZoom(1); });
    im.src = src;
    bar.addEventListener('click', function (ev) {
      ev.stopPropagation();
      var k = ev.target.dataset && ev.target.dataset.z; if (!k) return;
      if (k === 'x') closeLightbox(); else if (k === 'fit') lbZoom(1); else lbZoom(lb.z * (k === 'in' ? 1.5 : 1 / 1.5));
    });
    lightbox.addEventListener('click', function (ev) {
      if (ev.target !== im) { closeLightbox(); return; }
      if (lb.moved) { lb.moved = false; return; }                     /* the end of a drag is not a click */
      lbZoom(lb.z >= LB_MAX - 0.01 ? 1 : lb.z * 1.6, ev.clientX, ev.clientY);
    });
    lightbox.addEventListener('wheel', function (ev) { ev.preventDefault(); lbZoom(lb.z * (ev.deltaY < 0 ? 1.2 : 1 / 1.2), ev.clientX, ev.clientY); }, { passive: false });
    var drag = null;
    im.addEventListener('pointerdown', function (ev) { if (ev.button) return; drag = { x: ev.clientX, y: ev.clientY, l: lightbox.scrollLeft, t: lightbox.scrollTop }; lb.moved = false; try { im.setPointerCapture(ev.pointerId); } catch (_) {} });
    im.addEventListener('pointermove', function (ev) {
      if (!drag) return;
      var dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
      if (!lb.moved && Math.abs(dx) + Math.abs(dy) < 5) return;
      lb.moved = true; im.classList.add('drag'); lightbox.scrollLeft = drag.l - dx; lightbox.scrollTop = drag.t - dy;
    });
    ['pointerup', 'pointercancel'].forEach(function (t) { im.addEventListener(t, function () { drag = null; im.classList.remove('drag'); }); });
    document.body.appendChild(lightbox);
  }
  /* zoom to z, keeping the point under (cx, cy) where it is; no point given = the middle of the window */
  function lbZoom(z, cx, cy) {
    if (!lb || !lb.base) return;
    var im = lb.im; z = Math.max(1, Math.min(LB_MAX, z));
    if (cx == null) { cx = window.innerWidth / 2; cy = window.innerHeight / 2; }
    var r = im.getBoundingClientRect(), fx = r.width ? Math.max(0, Math.min(1, (cx - r.left) / r.width)) : 0.5, fy = r.height ? Math.max(0, Math.min(1, (cy - r.top) / r.height)) : 0.5;
    lb.z = z; im.style.width = Math.round(lb.base * z) + 'px';
    var r2 = im.getBoundingClientRect();
    lightbox.scrollLeft += (r2.left + fx * r2.width) - cx; lightbox.scrollTop += (r2.top + fy * r2.height) - cy;
    lb.lab.textContent = Math.round(z * 100) + '%'; im.classList.toggle('max', z >= LB_MAX - 0.01);
  }
  function closeLightbox() { if (lightbox) { lightbox.remove(); lightbox = null; lb = null; } }

  /* ───────────── scenes ───────────── */
  function mountScene(box, o, opts) {
    opts = opts || {};
    var S = window.PresScenes; if (!S) { box.textContent = 'Scenes not loaded.'; return; }
    var base = S.base(o.kind), bw = o.baseW || base.w, bh = o.baseH || base.h;
    var host = el('div', 'ps-scene-host');
    var sc = Math.min(o.w / bw, o.h / bh);
    host.style.width = bw + 'px'; host.style.height = bh + 'px';
    host.style.transform = 'translate(' + ((o.w - bw * sc) / 2) + 'px,' + ((o.h - bh * sc) / 2) + 'px) scale(' + sc + ')';
    var still = !!opts.thumb || isEdit();
    host.style.pointerEvents = still ? 'none' : 'auto';
    box.appendChild(host);
    var first = !still && live() && sceneSeen[o.id] !== visitId && (Date.now() - visitT0) < 1500;
    if (!still) sceneSeen[o.id] = visitId;
    var key = o.id + '@' + (opts.thumb ? 't' : visitId);
    var st = opts.thumb ? {} : (sceneState[key] || (sceneState[key] = {}));
    var ctrl = S.mount(host, o, { animate: first, interactive: !still, state: st });
    if (!opts.thumb) sceneCtrls.push(ctrl);
    if (document.body.classList.contains('pres-exporting')) Array.prototype.forEach.call(host.querySelectorAll('*'), function (n) { if (n.style) n.style.boxShadow = 'none'; });   /* the PDF capture misplaces shadows under a scaled parent */
  }
  function addScene(kind) {
    if (!api || !window.PresScenes || !api.deck()) return;
    var base = window.PresScenes.base(kind), w = Math.min(1120, base.w), h = Math.round(w * base.h / base.w);
    if (h > 520) { h = 520; w = Math.round(h * base.w / base.h); }
    var o = { id: 'sc' + Date.now(), type: 'scene', kind: kind, data: window.PresScenes.defaults(kind),
              x: Math.round((1280 - w) / 2), y: Math.round((720 - h) / 2 + 20), w: w, h: h, baseW: base.w, baseH: base.h };
    api.overlays().push(o); api.select(o.id); api.commit();
  }

  /* ───────────── Present mode: dock, keys, session record ───────────── */
  var dock = null, dockTimer = 0;
  function buildDock() {
    if (dock) return; css();
    dock = el('div', 'ps-dock ps-ui');
    [['ask', '/', 'Ask the deck'], ['tm', 'T', 'Time machine'], ['guess', 'G', 'Guess first'], ['proof', 'P', 'Proof']].forEach(function (b) {
      var bt = el('button', '', '<kbd>' + b[1] + '</kbd>' + b[2]); bt.type = 'button'; bt.dataset.k = b[0];
      bt.addEventListener('click', function (ev) { ev.stopPropagation(); run(b[0]); });
      dock.appendChild(bt);
    });
    document.body.appendChild(dock);
    document.addEventListener('mousemove', function (ev) {
      if (!isPresent()) return;
      if (ev.clientY > window.innerHeight - 130) { dock.classList.add('on'); clearTimeout(dockTimer); dockTimer = setTimeout(function () { if (!dock.matches(':hover')) dock.classList.remove('on'); }, 2600); }
    });
  }
  function present(on) {
    if (!api) return;
    buildDock();
    if (on) { record = { start: Date.now(), slides: [], asks: [], guesses: [], years: [] }; }
    else {
      closeAsk(); closeTm(true); clearGuess(); closeLightbox(); proofOn = false; pinned = null;
      var had = Object.keys(askOverride).length; askOverride = {}; dropChip();
      if (window.PresCompare && window.PresCompare.reset()) had = 1;
      if (record) { lastRecord = recordText(record); record = null; }
      if (had) try { api.rerender(); } catch (_) {}
    }
  }
  function run(k) {
    if (k === 'ask') openAsk(); else if (k === 'tm') toggleTm(); else if (k === 'guess') toggleGuess(); else if (k === 'proof') toggleProof();
  }
  /* returns true when the key was used here */
  function key(ev) {
    if (!api) return false;
    if (lightbox) {                                    /* an open picture takes every key: none may turn the page behind it */
      var lk = ev.key;
      if (lk === 'Escape' || lk === 'Enter' || lk === ' ') closeLightbox();
      else if (lk === '+' || lk === '=') lbZoom(lb.z * 1.5);
      else if (lk === '-' || lk === '_') lbZoom(lb.z / 1.5);
      else if (lk === '0') lbZoom(1);
      else if (/^Arrow/.test(lk)) lightbox.scrollBy((lk === 'ArrowLeft' ? -90 : lk === 'ArrowRight' ? 90 : 0), (lk === 'ArrowUp' ? -90 : lk === 'ArrowDown' ? 90 : 0));
      else if (ev.ctrlKey || ev.metaKey || ev.altKey) return false;
      ev.preventDefault(); return true;
    }
    if (window.PresCompare && window.PresCompare.key(ev)) return true;   /* the market picker is open */
    if (askEl) {
      if (ev.key === 'Escape') { closeAsk(); ev.preventDefault(); }
      return true;                                   /* typing in the ask box must not turn pages */
    }
    if (!isPresent()) return false;
    if (ev.key === 'Escape' && (tm || guess)) { closeTm(); clearGuess(); ev.preventDefault(); return true; }   /* Esc closes a tool before it leaves Present mode */
    var t = ev.target, typing = t && ((t.tagName === 'INPUT' && t.type !== 'range') || t.tagName === 'TEXTAREA' || t.isContentEditable);
    if (typing || ev.ctrlKey || ev.metaKey || ev.altKey) return false;
    var k = ev.key;
    if (k === '/') { ev.preventDefault(); openAsk(); return true; }
    if (k === 't' || k === 'T') { ev.preventDefault(); toggleTm(); return true; }
    if (k === 'g' || k === 'G') { ev.preventDefault(); toggleGuess(); return true; }
    if (k === 'p' || k === 'P') { ev.preventDefault(); toggleProof(); return true; }
    return false;
  }
  /* returns true when an advance (→ / Enter) was used to reveal a guess */
  function advance() { if (guess && !guess.done) { revealGuess(); return true; } return false; }
  function recordText(r) {
    var L = ['Session notes', new Date(r.start).toLocaleString('en-AU')], d = api.deck();
    if (d) L.push('Deck: ' + txt(d.title));
    var mins = Math.max(1, Math.round((Date.now() - r.start) / 60000)); L.push('Length: about ' + mins + ' min, ' + r.slides.length + ' slide views');
    if (r.asks.length) L.push('Markets asked about: ' + r.asks.join(', '));
    if (r.years.length) L.push('Wound back to: ' + r.years.join(', '));
    r.guesses.forEach(function (g) { L.push('Guess on slide ' + (g.slide + 1) + ': ' + g.label); });
    return L.join('\n');
  }

  /* ───────────── Ask the deck ───────────── */
  var askEl = null, askChart = null;
  function regions() { return (api.regions() || []).filter(function (r) { return r && r.cluster !== 'Research Reports'; }); }
  function closeAsk() { if (askChart) { try { askChart.dispose(); } catch (_) {} askChart = null; } if (askEl) { askEl.remove(); askEl = null; } }
  function openAsk() {
    if (askEl) { closeAsk(); return; }
    css(); closeTm(true);
    askEl = el('div', 'ps-card ps-ask ps-ui');
    askEl.innerHTML = '<input type="text" placeholder="Ask about a market: type a city or region" autocomplete="off" spellcheck="false">' +
      '<div class="ps-sugg"></div><div class="ps-out"></div><div class="ps-hint">Enter to open the first match · Esc to close · live data, nothing is saved to the deck</div>';
    document.body.appendChild(askEl);
    var inp = $('input', askEl), sugg = $('.ps-sugg', askEl), list = regions();
    function paint() {
      var q = inp.value.trim().toLowerCase();
      var hits = (q ? list.filter(function (r) { return r.name.toLowerCase().indexOf(q) >= 0; }) : list.filter(function (r) { return r.cluster === 'Capital Cities'; })).slice(0, 12);
      sugg.innerHTML = '';
      hits.forEach(function (r) { var b = el('button', '', esc(r.name)); b.type = 'button'; b.addEventListener('click', function () { answer(r); }); sugg.appendChild(b); });
      return hits;
    }
    inp.addEventListener('input', paint);
    inp.addEventListener('keydown', function (ev) { ev.stopPropagation(); if (ev.key === 'Enter') { var hs = paint(); if (hs[0]) answer(hs[0]); } if (ev.key === 'Escape') closeAsk(); });
    paint(); setTimeout(function () { try { inp.focus(); } catch (_) {} }, 30);
  }
  function fmtNum(v) { return Math.round(v).toLocaleString('en-AU'); }
  function answer(r) {
    if (!askEl) return;
    if (record && record.asks.indexOf(r.name) < 0) record.asks.push(r.name);
    var out = $('.ps-out', askEl), tok = api.tok() || {}, L = tok.latest || {};
    var g = function (m) { return (L[m] && L[m][r.slug]) || null; };
    var mh = g('mp_h'), mu = g('mp_u'), rh = g('rent_h'), ru = g('rent_u'), vac = g('vacancy_rate');
    var cells = [];
    if (mh) cells.push(['$' + fmtNum(mh.v), 'Median house price']);
    if (mu) cells.push(['$' + fmtNum(mu.v), 'Median unit price']);
    if (rh) cells.push(['$' + fmtNum(rh.v), 'House rent, weekly']);
    if (mh && rh && mh.v) cells.push([(rh.v * 52 / mh.v * 100).toFixed(2) + '%', 'Gross yield, houses']);
    if (vac) cells.push([(+vac.v * 100).toFixed(2) + '%', 'Vacancy rate']);   /* stored as a fraction, like the {vac} token */
    if (!rh && ru) cells.push(['$' + fmtNum(ru.v), 'Unit rent, weekly']);
    out.innerHTML = '<h3>' + esc(r.name) + '</h3>' +
      (cells.length ? '<div class="ps-stats" style="grid-template-columns:repeat(' + cells.length + ',1fr)">' + cells.map(function (c) { return '<div class="ps-stat"><b>' + c[0] + '</b><span>' + c[1] + '</span></div>'; }).join('') + '</div>' : '') +
      '<div class="ps-askchart"></div><div class="ps-sugg ps-acts"></div>';
    var host = $('.ps-askchart', out);
    if (askChart) { try { askChart.dispose(); } catch (_) {} askChart = null; }
    Promise.resolve(api.buildChart(r.slug, 'p3')).then(function (built) {
      if (!askEl || !host.isConnected) return;
      if (!built || built.error || !built.spec || !window.PresentChart) { host.style.display = 'none'; return; }
      askChart = window.PresentChart.create(host, built.spec);
      if (askChart.play) askChart.play(500); else while (!askChart.isComplete()) askChart.next();
    }).catch(function () { host.style.display = 'none'; });
    /* a slide that already shows one region's live charts can be switched to this one */
    var acts = $('.ps-acts', out), mine = api.overlays().filter(function (o) {
      if (!o || o.type !== 'chart' || !o.source || !o.source.slug || !o.source.pageId) return false;
      var rr = byRegion(o.source.slug); return rr && rr.cluster !== 'Research Reports';
    });
    if (mine.length) {
      var b = el('button', '', 'Show ' + esc(r.name) + ' on this slide'); b.type = 'button';
      b.addEventListener('click', function () { switchSlide(r, mine); });
      acts.appendChild(b);
    }
  }
  function byRegion(slug) { var all = api.regions() || []; for (var i = 0; i < all.length; i++) if (all[i].slug === slug) return all[i]; return null; }
  function switchSlide(r, mine) {
    Promise.all(mine.map(function (o) { return Promise.resolve(api.buildChart(r.slug, o.source.pageId)).then(function (b) { return { o: o, b: b }; }); })).then(function (res) {
      var n = 0;
      res.forEach(function (x) { if (x.b && x.b.spec) { askOverride[x.o.id] = { slug: r.slug, name: r.name, spec: x.b.spec }; n++; } });
      closeAsk();
      if (!n) { api.toast('No stored data for ' + r.name + ' on these charts.'); return; }
      visit(); api.rerender(); showChip('Showing ' + r.name, 'Back to the deck', function () { askOverride = {}; dropChip(); visit(); api.rerender(); });
    });
  }
  function specFor(o) { var x = o && askOverride[o.id]; return x ? x.spec : (window.PresCompare ? window.PresCompare.specFor(o) : null); }
  var chipEl = null;
  function showChip(label, action, fn) {
    dropChip(); chipEl = el('div', 'ps-chip ps-ui', '<span>' + esc(label) + '</span>');
    if (action) { var b = el('button', '', esc(action)); b.type = 'button'; b.addEventListener('click', fn); chipEl.appendChild(b); }
    document.body.appendChild(chipEl); placeTm();
  }
  function dropChip() { if (chipEl) { chipEl.remove(); chipEl = null; } placeTm(); }
  function placeTm() { if (tm) tm.el.classList.toggle('below', !!chipEl); }   /* the bar and the chip share the top: the bar goes under */

  /* ───────────── charts on the slide (ECharts instances) ───────────── */
  function instances() {
    var out = [], slot = api.slot(); if (!slot || !window.echarts) return out;
    Array.prototype.forEach.call(slot.querySelectorAll('.pres-overlay-chart [_echarts_instance_]'), function (dom) {
      var inst = window.echarts.getInstanceByDom(dom); if (inst) out.push({ dom: dom, inst: inst });
    });
    return out;
  }
  function yearOf(v) { var m = /(?:^|\D)((?:19|20)\d{2})(?:\D|$)/.exec(String(v == null ? '' : v)); return m ? +m[1] : null; }

  /* ───────────── Time machine ───────────── */
  function toggleTm() { if (tm) closeTm(); else openTm(); }
  function openTm() {
    closeAsk(); clearGuess();
    var list = instances(), items = [], lo = 9999, hi = 0;
    list.forEach(function (it) {
      var opt; try { opt = it.inst.getOption(); } catch (_) { return; }
      var xa = (opt.xAxis || [])[0] || {}, cats = Array.isArray(xa.data) ? xa.data.map(function (c) { return yearOf(c && typeof c === 'object' ? c.value : c); }) : null;
      var series = (opt.series || []).map(function (sr) { return Array.isArray(sr.data) ? sr.data.slice() : null; });
      var any = false;
      series.forEach(function (data) {
        if (!data) return;
        data.forEach(function (dv, i) {
          var y = cats ? cats[i] : yearOf(Array.isArray(dv) ? dv[0] : (dv && typeof dv === 'object' && Array.isArray(dv.value) ? dv.value[0] : null));
          if (y) { any = true; lo = Math.min(lo, y); hi = Math.max(hi, y); }
        });
      });
      if (any) items.push({ inst: it.inst, cats: cats, series: series, anim: opt.animation });
    });
    if (!items.length || hi <= lo) { api.toast('No dated chart on this slide to wind back.'); return; }
    hi = Math.min(hi, new Date().getFullYear());
    tm = { items: items, lo: lo, hi: hi, el: el('div', 'ps-card ps-tm ps-ui') };
    tm.el.innerHTML = '<span>' + lo + '</span><input type="range" min="' + lo + '" max="' + hi + '" step="1" value="' + hi + '"><span>' + hi + '</span><span class="at">As at <b>' + hi + '</b></span>';
    document.body.appendChild(tm.el); placeTm();
    var rg = $('input', tm.el), lab = $('b', tm.el);
    rg.addEventListener('input', function () { lab.textContent = rg.value; applyTm(+rg.value); });
    rg.addEventListener('change', function () { if (record && +rg.value < tm.hi && record.years.indexOf(+rg.value) < 0) record.years.push(+rg.value); });
    rg.addEventListener('keydown', function (ev) {
      var k = ev.key;
      if (k === 'Escape' || k === 't' || k === 'T') { ev.preventDefault(); ev.stopPropagation(); closeTm(); return; }
      if (/^(Arrow|Home|End|Page)/.test(k)) ev.stopPropagation();      /* the slider's own keys must not turn the page */
    });
    setTimeout(function () { try { rg.focus(); } catch (_) {} }, 30);
  }
  function applyTm(year) {
    if (!tm) return;
    tm.items.forEach(function (it) {
      var series = it.series.map(function (data) {
        if (!data) return {};
        return { data: data.map(function (dv, i) {
          var y = it.cats ? it.cats[i] : yearOf(Array.isArray(dv) ? dv[0] : (dv && typeof dv === 'object' && Array.isArray(dv.value) ? dv.value[0] : null));
          if (!y || y <= year) return dv;
          return it.cats ? null : (Array.isArray(dv) ? [dv[0], null] : null);
        }) };
      });
      try { it.inst.setOption({ animation: false, series: series }); } catch (_) {}
    });
  }
  function closeTm(silent) {
    if (!tm) return;
    if (!silent) tm.items.forEach(function (it) {
      try { it.inst.setOption({ animation: it.anim !== false, series: it.series.map(function (data) { return data ? { data: data } : {}; }) }); } catch (_) {}
    });
    try { tm.el.remove(); } catch (_) {}
    tm = null;
  }

  /* ───────────── Guess first ─────────────
     The chart stays fully built, so its scale is the real one, and the plot
     area is hidden behind a frosted curtain. A click on the curtain marks the
     room's guess; the reveal wipes the curtain away left to right. */
  function gridRect(inst, host) {
    try { var r = inst.getModel().getComponent('grid', 0).coordinateSystem.getRect(); if (r && r.width > 20) return { x: r.x, y: r.y, w: r.width, h: r.height }; } catch (_) {}
    return { x: 0, y: 0, w: host.offsetWidth, h: host.offsetHeight };
  }
  function toggleGuess() {
    if (guess) { if (!guess.done) revealGuess(); else clearGuess(); return; }
    closeAsk(); closeTm();
    var arr = api.overlays(), ctrls = api.controllers(), pick = null;
    arr.forEach(function (o) { if (!pick && o && o.type === 'chart' && ctrls[o.id] && o.spec && o.spec.type !== 'bigNumber' && o.spec.type !== 'statList') pick = o; });
    if (!pick) { api.toast('No chart on this slide to guess on.'); return; }
    var ctrl = ctrls[pick.id], box = ovEl(api.slot(), pick.id), host = box && box.querySelector('.pres-chart-host');
    if (!host) return;
    try { var guard = 0; while (!ctrl.isComplete() && guard++ < 60) ctrl.next(); } catch (_) {}
    var dom = host.querySelector('[_echarts_instance_]'), inst = dom && window.echarts && window.echarts.getInstanceByDom(dom);
    var r = inst ? gridRect(inst, host) : { x: 0, y: 0, w: host.offsetWidth, h: host.offsetHeight };
    var curtain = el('div', 'ps-curtain');
    curtain.style.left = r.x + 'px'; curtain.style.top = (r.y - 4) + 'px'; curtain.style.width = (r.w + 4) + 'px'; curtain.style.height = (r.h + 6) + 'px';
    host.appendChild(curtain);
    guess = { o: pick, host: host, inst: inst, curtain: curtain, done: false, marks: [] };
    showChip('Guess first: click where the room thinks it is', 'Reveal', revealGuess);
    curtain.addEventListener('click', function (e) {
      if (!guess || guess.done) return;
      var x = r.x + e.offsetX, y = r.y - 4 + e.offsetY, val = null;
      try { if (inst) { var v = inst.convertFromPixel({ gridIndex: 0 }, [x, y]); if (v && isFinite(v[1])) val = v[1]; } } catch (_) {}
      guess.marks.forEach(function (m) { m.remove(); }); guess.marks = [];
      var line = el('div', 'ps-guess-line'); line.style.left = r.x + 'px'; line.style.width = r.w + 'px'; line.style.top = y + 'px';
      var dot = el('div', 'ps-guess-dot'); dot.style.left = x + 'px'; dot.style.top = y + 'px';
      var label = 'Guess' + (val == null ? '' : ': ' + niceNum(val));
      var lab = el('div', 'ps-guess-lab', esc(label)); lab.style.left = x + 'px'; lab.style.top = y + 'px';
      [line, dot, lab].forEach(function (m) { host.appendChild(m); guess.marks.push(m); });
      guess.label = label;
    });
  }
  function niceNum(v) {
    var a = Math.abs(v);
    if (a >= 1e6) return (v / 1e6).toFixed(2).replace(/\.?0+$/, '') + 'm';
    if (a >= 1e4) return Math.round(v / 1e3) + 'k';
    if (a >= 100) return String(Math.round(v));
    return (Math.round(v * 100) / 100).toString();
  }
  function revealGuess() {
    if (!guess || guess.done) return;
    guess.done = true;
    if (record && guess.label) record.guesses.push({ slide: api.slideIdx(), label: guess.label });
    var c = guess.curtain; c.style.pointerEvents = 'none'; c.style.clipPath = 'inset(0 0 0 100%)';
    setTimeout(function () { try { c.remove(); } catch (_) {} }, 1900);
    dropChip();
  }
  function clearGuess() {
    if (!guess) return;
    guess.marks.forEach(function (m) { try { m.remove(); } catch (_) {} });
    try { guess.curtain.remove(); } catch (_) {}
    guess = null; if (!Object.keys(askOverride).length) dropChip();
  }

  /* ───────────── Proof ───────────── */
  function toggleProof() { proofOn = !proofOn; var slot = api.slot(); Array.prototype.forEach.call(slot.querySelectorAll('.ps-proof'), function (n) { n.remove(); }); if (proofOn) paintProof(slot, api.overlays()); }
  function sourceOf(o) {
    if (!o) return null;
    if (o.type === 'chart') {
      if (o.source && o.source.slug) { var r = byRegion(o.source.slug); return { live: true, t: 'Live data · ' + (r ? r.name : o.source.slug) + ' · updates with each monthly publish' }; }
      if (o.source && o.source.lib === 'bss') return { live: true, t: 'Live data · Buying and Selling · updates with each monthly publish' };
      return { live: false, t: 'Fixed data · saved with the deck' };
    }
    if (o.type === 'image' && o.clockImage) return { live: true, t: 'Live · Property Clock, current edition' };
    if (o.type === 'embed') return { live: true, t: 'Live tool · ' + (o.title || 'embedded') };
    if (o.type === 'text' && /\{[a-z][a-z0-9_]*(?::[a-z0-9_\-]+){0,2}\}/i.test(o.html || '')) return { live: true, t: 'Live figure · filled from the data store' };
    if (o.type === 'scene') return { live: false, t: 'Illustration · figures typed by the author' };
    return null;
  }
  function paintProof(slot, arr) {
    arr.forEach(function (o) {
      var s = sourceOf(o); if (!s) return;
      var e = ovEl(slot, o.id); if (!e || e.querySelector('.ps-proof')) return;
      e.appendChild(el('div', 'ps-proof' + (s.live ? '' : ' fixed'), '<i></i>' + esc(s.t)));
    });
  }

  /* ───────────── Pre-flight (whole deck, data only) ───────────── */
  function preflight() {
    var d = api.deck(); if (!d) return [];
    var all = api.allOverlays(), out = [], n = (d.slides || []).length, sids = {}, figs = {};
    (d.slides || []).forEach(function (sl) { if (sl && sl.sid) sids[sl.sid] = 1; });
    var now = new Date(), nowM = now.getFullYear() * 12 + now.getMonth();
    var add = function (lv, i, msg) { out.push({ lv: lv, i: i, msg: msg }); };
    for (var i = 0; i < n; i++) {
      var arr = all[d.id + '/' + i] || [], ids = {};
      arr.forEach(function (o) { if (o && o.id) ids[o.id] = 1; });
      if (!arr.length && (d.slides[i] || {}).fn === 'blank') add('chk', i, 'This slide is empty.');
      arr.forEach(function (o) {
        if (!o) return;
        if (o.type === 'image' && !o.storage && !o.src && !o.clockImage) add('fix', i, 'A picture has no file behind it.');
        if (o.type !== 'connector' && (o.x > 1280 || o.y > 720 || o.x + (o.w || 0) < 0 || o.y + (o.h || 0) < 0)) add('chk', i, 'An element sits completely off the slide.');
        if (o.type === 'chart') {
          if (!o.spec) add('fix', i, 'A chart has no data.');
          else if (!o.source && o.spec.type !== 'bigNumber' && o.spec.type !== 'statList') add('inf', i, 'A chart uses fixed data saved with the deck: it will not update on its own.');
        }
        if (o.type === 'scene' && !(window.PresScenes && window.PresScenes.kinds[o.kind])) add('fix', i, 'A scene of an unknown kind ("' + o.kind + '").');
        if (o.fx && typeof o.fx.zoom === 'string' && !ids[o.fx.zoom]) add('fix', i, 'A zoom button points at a picture that is no longer on the slide.');
        if (o.fx && o.fx.reveal) o.fx.reveal.forEach(function (id) { if (!ids[id]) add('fix', i, 'A hover-reveal points at an element that is no longer on the slide.'); });
        var htmls = [];
        if (o.type === 'text') htmls.push(o.html);
        if (o.type === 'table') (o.cells || []).forEach(function (row) { (row || []).forEach(function (c) { if (c && c.html) htmls.push(c.html); }); });
        htmls.forEach(function (hh, hi) {
          var raw = String(hh || '');
          var res = dateTokens(api.resolveTokens(raw, i + 1)), left = /\{[a-z][a-z0-9_]*(?::[a-z0-9_\-]+){0,2}\}/i.exec(txt(res));
          if (left && api.tok()) add('fix', i, 'A live figure did not fill in: ' + left[0]);
          if (!left && /\{[a-z][a-z0-9_]*(?::[a-z0-9_\-]+){0,2}\}/i.test(txt(raw).replace(/\{page\}/gi, ''))) figs[((d.slides[i] || {}).sid || 's' + i) + '/' + o.id + '/' + hi] = { i: i, t: txt(res.replace(/<\/?(br|p|div|li|td|h\d)\b[^>]*>/gi, ' ')).replace(/\s+/g, ' ').trim().slice(0, 140) };
          var plain = txt(raw), re = /\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(20\d{2})\b/g, m;
          while ((m = re.exec(plain))) {
            var age = nowM - (+m[2] * 12 + MONTHS.indexOf(m[1]));
            if (age > 4 && age < 60) add('chk', i, 'Mentions ' + m[0] + ' (' + age + ' months ago): check it is still current. "' + plain.slice(Math.max(0, m.index - 30), m.index + m[0].length + 20).trim() + '"');
          }
          var lk = /#slide:([A-Za-z0-9_\-]+)/g, k;
          while ((k = lk.exec(raw))) if (!sids[k[1]]) add('fix', i, 'A link points to a slide that is no longer in the deck.');
        });
        if (o.link && /^#slide:/.test(o.link) && !sids[o.link.slice(7)]) add('fix', i, 'A shape link points to a slide that is no longer in the deck.');
      });
    }
    out.figs = figs;
    return out;
  }
  /* adds a line for each live figure that reads differently from the last check on this computer, then remembers this check */
  function sinceLast(res) {
    var d = api.deck(), KEY = 'pp-preflight:' + (d && d.id), prev = null;
    try { prev = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (_) {}
    if (prev && prev.figs) {
      var when = new Date(prev.t).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' });
      Object.keys(res.figs || {}).forEach(function (k) {
        var a = prev.figs[k], b = res.figs[k];
        if (a && a.t !== b.t) res.push({ lv: 'chk', i: b.i, msg: 'Changed since your last check (' + when + '): "' + a.t + '" now reads "' + b.t + '"' });
      });
    }
    try { localStorage.setItem(KEY, JSON.stringify({ t: Date.now(), figs: res.figs || {} })); } catch (_) {}
    return res;
  }
  var pfEl = null;
  function showPreflight() {
    css(); if (pfEl) { pfEl.remove(); pfEl = null; }
    var res = sinceLast(preflight()), fix = res.filter(function (r) { return r.lv === 'fix'; }).length, chk = res.filter(function (r) { return r.lv === 'chk'; }).length;
    pfEl = el('div', 'ps-card ps-pf ps-ui');
    var order = { fix: 0, chk: 1, inf: 2 }, names = { fix: 'Fix', chk: 'Check', inf: 'Note' };
    res.sort(function (a, b) { return order[a.lv] - order[b.lv] || a.i - b.i; });
    pfEl.innerHTML = '<button class="x" type="button" style="position:absolute;right:12px;top:8px;background:transparent;border:0;color:rgba(255,255,255,.68);font-size:22px;cursor:pointer">×</button>' +
      '<h3>Pre-flight check</h3><div class="ps-hint" style="margin:0 0 6px">' + (res.length ? (fix + ' to fix · ' + chk + ' to check · ' + (res.length - fix - chk) + ' notes. Click a line to go to its slide.') : 'Nothing found: every picture, link, live figure and date line looks in order.') + '</div><ul></ul>';
    var ul = $('ul', pfEl);
    res.forEach(function (r) {
      var li = el('li', '', '<span class="tag ' + r.lv + '">' + names[r.lv] + '</span><span class="pg">Slide ' + (r.i + 1) + '</span><span>' + esc(r.msg) + '</span>');
      li.addEventListener('click', function () { api.goto(r.i); });
      ul.appendChild(li);
    });
    $('.x', pfEl).addEventListener('click', function () { pfEl.remove(); pfEl = null; });
    document.body.appendChild(pfEl);
    return res;
  }

  /* ───────────── builder panel ───────────── */
  var panel = null;
  function togglePanel() { if (panel) { panel.remove(); panel = null; return; } css(); panel = el('div', 'ps-card ps-panel ps-ui'); document.body.appendChild(panel); paintPanel(); }
  function label(o) {
    if (!o) return '';
    var t = o.type === 'text' ? txt(o.html) : o.type === 'table' ? 'Table' : o.type === 'scene' ? 'Scene: ' + o.kind : o.type === 'image' ? 'Picture' : o.type === 'chart' ? 'Chart' : o.type === 'embed' ? 'Embed' : 'Shape';
    return (t || o.type).slice(0, 34);
  }
  function paintPanel() {
    if (!panel) return;
    var o = api.selected(), arr = api.overlays(), S = window.PresScenes, hh = '<button class="x" type="button">×</button><h4>Insert a living scene</h4><div class="grid">';
    Object.keys(S ? S.kinds : {}).forEach(function (k) { hh += '<button class="ps-btn" type="button" data-scene="' + k + '">' + esc(S.kinds[k].label) + '</button>'; });
    hh += '</div><h4>Selected element</h4>';
    if (!o || o.type === 'connector') hh += '<div class="muted">Select an element on the slide (Edit mode) to give it an entrance, a hover effect or click-to-zoom.</div>';
    else {
      var a = o.anim || {}, f = o.fx || {};
      hh += '<div class="muted">' + esc(label(o)) + '</div><label>Entrance in Present mode</label><select data-f="fx"><option value="">None</option>' +
        FX.map(function (x) { return '<option value="' + x + '"' + (a.fx === x ? ' selected' : '') + '>' + x.charAt(0).toUpperCase() + x.slice(1) + '</option>'; }).join('') + '</select>' +
        '<label>Step (same number = together, lower = earlier)</label><input type="number" data-f="step" min="0" step="1" value="' + (a.step != null ? a.step : '') + '">';
      if (o.type === 'table') hh += '<div class="row" style="margin-top:8px"><input type="checkbox" data-f="rows"' + (a.rows ? ' checked' : '') + '><span>Build the table row by row</span></div>';
      hh += '<label>Spotlight name (hovering dims other named elements)</label><input type="text" data-f="spot" value="' + esc(f.spot || '') + '">';
      hh += '<label>Shown only while this element is hovered</label><select data-f="by"><option value="">Always shown</option>' +
        arr.filter(function (x) { return x && x.id !== o.id && x.type !== 'connector'; }).map(function (x) {
          var on = x.fx && x.fx.reveal && x.fx.reveal.indexOf(o.id) >= 0; return '<option value="' + esc(x.id) + '"' + (on ? ' selected' : '') + '>' + esc(label(x)) + '</option>'; }).join('') + '</select>';
      if (f.hide) hh += '<div class="row" style="margin-top:8px"><input type="checkbox" data-f="showStatic"' + (f.showStatic ? ' checked' : '') + '><span>Show this one by default (and in PDF)</span></div>';
      if (o.type === 'image') hh += '<div class="row" style="margin-top:8px"><input type="checkbox" data-f="zoom"' + (f.zoom ? ' checked' : '') + '><span>Click to open large</span></div>';
      if (window.PresCompare && window.PresCompare.eligible(o)) hh += '<div class="row" style="margin-top:8px"><input type="checkbox" data-f="compare"' + (window.PresCompare.isOn(o) ? ' checked' : '') + '><span>Deck look, with markets you can change</span></div>';
      if (o.type === 'scene') hh += '<label>Scene content (words and numbers)</label><textarea data-f="data" rows="9" spellcheck="false" style="font:12px/1.45 Consolas,monospace">' + esc(JSON.stringify(o.data || {}, null, 1)) + '</textarea><button class="ps-btn" type="button" data-act="data" style="margin-top:6px">Apply content</button>';
    }
    hh += '<h4>This slide</h4><div class="grid"><button class="ps-btn" type="button" data-act="auto">Animate all, top to bottom</button><button class="ps-btn" type="button" data-act="clear">Clear entrances</button><button class="ps-btn" type="button" data-act="preview">Preview</button></div>' +
      '<h4>Deck</h4><div class="grid"><button class="ps-btn" type="button" data-act="pf">Pre-flight check</button><button class="ps-btn" type="button" data-act="notes">Last session notes</button></div>' +
      '<div class="muted" style="margin-top:10px">In Present mode: <b>/</b> Ask the deck · <b>T</b> Time machine · <b>G</b> Guess first · <b>P</b> Proof. Date words: {last_month}, {this_month}, {this_year}.</div>';
    panel.innerHTML = hh;
    $('.x', panel).addEventListener('click', togglePanel);
    Array.prototype.forEach.call(panel.querySelectorAll('[data-scene]'), function (b) { b.addEventListener('click', function () { if (!isEdit()) { api.toast('Switch to Edit to insert a scene.'); return; } addScene(b.dataset.scene); paintPanel(); }); });
    Array.prototype.forEach.call(panel.querySelectorAll('[data-f]'), function (inp) {
      if (inp.dataset.f === 'data') return;
      inp.addEventListener('change', function () { setField(inp.dataset.f, inp.type === 'checkbox' ? inp.checked : inp.value); });
      inp.addEventListener('keydown', function (ev) { ev.stopPropagation(); });
    });
    var ta = $('textarea[data-f="data"]', panel); if (ta) ta.addEventListener('keydown', function (ev) { ev.stopPropagation(); });
    Array.prototype.forEach.call(panel.querySelectorAll('[data-act]'), function (b) { b.addEventListener('click', function () { act(b.dataset.act); }); });
  }
  function setField(f, v) {
    var o = api.selected(); if (!o || !isEdit()) { api.toast('Switch to Edit and select an element first.'); return; }
    var arr = api.overlays();
    if (f === 'fx') { if (v) { o.anim = o.anim || {}; o.anim.fx = v; } else delete o.anim; }
    else if (f === 'step') { if (o.anim) { if (v === '') delete o.anim.step; else o.anim.step = +v; } }
    else if (f === 'rows') { o.anim = o.anim || { fx: 'fade' }; if (v) o.anim.rows = true; else delete o.anim.rows; }
    else if (f === 'spot') { o.fx = o.fx || {}; if (v) o.fx.spot = String(v).trim(); else delete o.fx.spot; }
    else if (f === 'zoom') { o.fx = o.fx || {}; if (v) o.fx.zoom = true; else delete o.fx.zoom; }
    else if (f === 'showStatic') { o.fx = o.fx || {}; if (v) o.fx.showStatic = true; else delete o.fx.showStatic; }
    else if (f === 'compare') { if (window.PresCompare) window.PresCompare.enable(o, !!v); }
    else if (f === 'by') {
      arr.forEach(function (x) { if (x && x.fx && x.fx.reveal) { x.fx.reveal = x.fx.reveal.filter(function (id) { return id !== o.id; }); if (!x.fx.reveal.length) delete x.fx.reveal; } });
      o.fx = o.fx || {};
      if (v) { var src = byId(arr, v); if (src) { src.fx = src.fx || {}; src.fx.reveal = (src.fx.reveal || []).concat([o.id]); o.fx.hide = true; } }
      else { delete o.fx.hide; delete o.fx.showStatic; }
    }
    if (o.fx && !Object.keys(o.fx).length) delete o.fx;
    api.commit(); paintPanel();
  }
  function act(a) {
    var arr = api.overlays();
    if (a === 'pf') { showPreflight(); return; }
    if (a === 'notes') { api.toast(lastRecord ? 'Session notes copied.' : 'No session yet: notes are written when you leave Present mode.'); if (lastRecord) try { navigator.clipboard.writeText(lastRecord); } catch (_) {} return; }
    if (a === 'preview') { previewing = true; visit(); api.rerender(); setTimeout(function () { previewing = false; }, 6000); return; }
    if (!isEdit()) { api.toast('Switch to Edit first.'); return; }
    if (a === 'data') {
      var o = api.selected(), ta = $('textarea[data-f="data"]', panel); if (!o || !ta) return;
      try { o.data = JSON.parse(ta.value); } catch (e) { api.toast('That content is not valid: ' + e.message); return; }
      api.commit(); return;
    }
    if (a === 'clear') { arr.forEach(function (x) { if (x) delete x.anim; }); api.commit(); paintPanel(); return; }
    if (a === 'auto') {
      var list = arr.filter(function (x) { return x && x.type !== 'connector' && x.y < 660; }).sort(function (p, q) { return (p.y - q.y) || (p.x - q.x); });
      var step = 0, lastY = null;
      list.forEach(function (x) {
        if (lastY == null || Math.abs(x.y - lastY) > 24) { step++; lastY = x.y; }
        if (x.type === 'chart') return;
        x.anim = { fx: x.type === 'table' ? 'fade' : 'rise', step: step }; if (x.type === 'table') x.anim.rows = true;
      });
      api.commit(); paintPanel();
    }
  }

  window.PresStage = {
    attach: function (a) { api = a; css(); if (window.PresCompare) window.PresCompare.attach(a); },
    quiet: function () { closeTm(); clearGuess(); },   /* a chart is about to be redrawn in place: close the tools that hold its old lines */
    visit: visit, beforeRender: beforeRender, afterRender: afterRender,
    mountScene: mountScene, dateTokens: dateTokens, specFor: specFor,
    present: present, key: key, advance: advance,
    staticHidden: function (o) { return !!(o && o.fx && o.fx.hide && !o.fx.showStatic); },
    togglePanel: togglePanel, refreshPanel: function () { if (panel) paintPanel(); },
    preflight: preflight, showPreflight: showPreflight, openAsk: openAsk,
    notes: function () { return lastRecord; }, FX: FX
  };
})();
