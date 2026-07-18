/* ==========================================================================
   Bhumi Pooja Invitation — Cinematic scroll engine (chapter architecture)

   Every major section is a "chapter": a single pinned ScrollTrigger holding
   the viewport while its own internal GSAP timeline is scrubbed directly by
   scroll position (not played once on enter). Scrolling IS the scrubber for
   camera zoom, text choreography, and card entrances alike; scrolling back
   up reverses a chapter exactly.

   Motion grammar modeled on a scroll-recorded reference reel (hotel site):
   pinned establishing shots with continuous zoom, staggered line-by-line
   text, a cross-dissolve "threshold" between exterior/interior beats, and a
   staggered/overlapping card-fan carousel. See the chapter comments below
   for how each pattern maps onto this site's actual sections.

   Desktop gets the full pinned/scrubbed treatment. Narrow viewports and
   prefers-reduced-motion get a lighter, non-pinned scrub-in-on-enter version
   of the same choreography (still masked text + staggered cards, just no
   scroll-jacking) — see buildChapter()'s `desktop` branch vs. the fallback.

   Graceful degradation: if GSAP/ScrollTrigger fail to load (offline),
   window.__premiumAnimsReady stays false and js/script.js's plain CSS/
   IntersectionObserver fallback (guarded with that same flag) takes over.
   ========================================================================== */

(function () {
  'use strict';

  var reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var hasGSAP = typeof window.gsap !== 'undefined' && typeof window.ScrollTrigger !== 'undefined';

  window.__premiumAnimsReady = !!(hasGSAP && !reducedMotion);

  if (!window.__premiumAnimsReady) return;

  var gsap = window.gsap;
  var ScrollTrigger = window.ScrollTrigger;
  gsap.registerPlugin(ScrollTrigger);
  document.documentElement.classList.add('js-anims');

  // Desktop/tablet gets full pinned+scrubbed chapters; narrow phones get the
  // same choreography played as a lighter one-shot entrance (no pin-jacking
  // on small touch viewports, where address-bar resize + pin fight each other).
  function isDesktop() { return window.innerWidth >= 820; }

  var maskedRegistry = []; // {el, originalText} — resize safety net, see handleResize()

  document.addEventListener('DOMContentLoaded', init);

  function init() {
    initLenis();
    // Hero is fully static — no chapter builder for it on purpose.
    buildEventChapter();
    buildScheduleChapter();
    buildVenueChapter();
    buildRsvpChapter();
    buildContactFooter();
    initButtons();
    initCountdownPunch();
    initCursor();

    window.addEventListener('load', function () { ScrollTrigger.refresh(); });

    var resizeTimer;
    window.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(handleResize, 250);
    });
  }

  /* ---------------- Lenis smooth scroll, synced to GSAP's ticker/ScrollTrigger ---------------- */
  function initLenis() {
    if (typeof window.Lenis === 'undefined') return;
    var lenis = new window.Lenis({
      duration: 1.15,
      easing: function (t) { return 1 - Math.pow(1 - t, 3); },
      smoothWheel: true,
      touchMultiplier: 1.1
    });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(function (time) { lenis.raf(time * 1000); });
    gsap.ticker.lagSmoothing(0);
    window.__lenis = lenis;
  }

  /* ==========================================================================
     Text-splitting utilities
     ========================================================================== */

  // Pure DOM builder: wraps el's current text into per-visual-line
  // <span class="sl-line-mask"><span class="sl-line-inner">…</span></span>
  // so each line can be masked and slid up independently.
  function buildMaskLines(el) {
    var words = el.textContent.trim().split(/\s+/);
    el.innerHTML = '';
    var temp = words.map(function (w) {
      var s = document.createElement('span');
      s.textContent = w;
      s.style.display = 'inline-block';
      el.appendChild(s);
      el.appendChild(document.createTextNode(' '));
      return s;
    });
    var lines = [];
    var lastTop = null;
    temp.forEach(function (w) {
      var top = Math.round(w.getBoundingClientRect().top);
      if (top !== lastTop) { lines.push([]); lastTop = top; }
      lines[lines.length - 1].push(w.textContent);
    });
    el.innerHTML = '';
    return lines.map(function (lineWords) {
      var mask = document.createElement('span');
      mask.className = 'sl-line-mask';
      var inner = document.createElement('span');
      inner.className = 'sl-line-inner';
      inner.textContent = lineWords.join(' ');
      mask.appendChild(inner);
      el.appendChild(mask);
      return inner;
    });
  }

  // Registers el (parent may carry .reveal with a static opacity:0 —
  // visibility now lives on the inner line spans, so force the parent visible),
  // builds the mask lines, and returns them for the caller's timeline to animate.
  function maskLines(el) {
    if (!el) return [];
    var originalText = el.textContent.trim();
    el.style.animation = 'none';
    el.style.opacity = '1';
    var lines = buildMaskLines(el);
    gsap.set(lines, { yPercent: 110, opacity: 0 });
    maskedRegistry.push({ el: el, originalText: originalText });
    return lines;
  }

  // Paragraph line-stagger (no overflow-mask, so a later resize can never clip
  // text — worst case the forced <br> breaks don't match a new width exactly).
  function splitParagraphLines(el) {
    el.style.opacity = '1';
    var originalText = el.textContent.trim();
    var text = originalText.replace(/\s+/g, ' ');
    el.innerHTML = '';
    var words = text.split(' ').map(function (w) {
      var s = document.createElement('span');
      s.textContent = w;
      s.style.display = 'inline-block';
      el.appendChild(s);
      el.appendChild(document.createTextNode(' '));
      return s;
    });
    var lines = [];
    var lastTop = null;
    words.forEach(function (w) {
      var top = Math.round(w.getBoundingClientRect().top);
      if (top !== lastTop) { lines.push([]); lastTop = top; }
      lines[lines.length - 1].push(w.textContent);
    });
    el.innerHTML = '';
    lines.forEach(function (lineWords, i) {
      var span = document.createElement('span');
      span.className = 'sl-para-line';
      span.textContent = lineWords.join(' ');
      el.appendChild(span);
      if (i < lines.length - 1) {
        el.appendChild(document.createElement('br'));
        el.appendChild(document.createTextNode(' '));
      }
    });
    maskedRegistry.push({ el: el, originalText: originalText });
    return Array.prototype.slice.call(el.querySelectorAll('.sl-para-line'));
  }

  // Resize safety net: rebuilding a live scrubbed timeline's split-text targets
  // mid-session is fragile, so the safe fallback is to drop back to plain,
  // fully-visible text — never risk clipping inside an overflow-hidden mask.
  function handleResize() {
    maskedRegistry.forEach(function (entry) {
      entry.el.textContent = entry.originalText;
      entry.el.style.opacity = '1';
    });
    maskedRegistry = [];
    ScrollTrigger.refresh();
  }

  /* ==========================================================================
     Chapter builder — pinned + scrubbed on desktop, lighter scrub-in on mobile
     ========================================================================== */

  // `build(tl)` populates a nominally ~1-unit-long timeline with children
  // positioned/duration'd between 0 and 1 — scrub maps scroll progress 0→1
  // directly onto that timeline, so keep every child within that span.
  function buildChapter(section, opts, build) {
    if (!section) return null;
    opts = opts || {};
    if (isDesktop()) {
      var tl = gsap.timeline({
        scrollTrigger: {
          trigger: section,
          start: 'top top',
          end: '+=' + (opts.scroll || 120) + '%',
          pin: true,
          scrub: opts.scrub || 1,
          anticipatePin: 1,
          onLeave: opts.onSettle,
          onEnterBack: opts.onResume
        }
      });
      build(tl, true);
      return tl;
    }
    // Mobile / narrow viewport: same choreography, played once as the section
    // enters (no pin — avoids scroll-jacking fighting the mobile address bar).
    var tlMobile = gsap.timeline({
      scrollTrigger: { trigger: section, start: 'top 78%' }
    });
    build(tlMobile, false);
    return tlMobile;
  }

  /* ==========================================================================
     Hero: fully static now (no 3D scene, no entrance/scroll animation) —
     see index.html's .hero markup and css/styles.css. Nothing here builds a
     hero chapter on purpose.
     ========================================================================== */

  /* ---------------- Premium cursor-follower: tight dot + trailing ring (desktop/mouse only) ----------------
     Position AND hover-scale both live on the same two elements, both driven
     entirely by GSAP (quickTo for position, .to() for scale) — GSAP composes
     these into one transform internally, so nothing here ever sets a raw CSS
     `transform`, which is what caused the previous version to silently break
     on hover (a CSS `transform:scale()` was overwriting GSAP's translate). */
  function initCursor() {
    // Every requirement here reduces to one rule: the native cursor is the
    // permanent fallback, and it is only ever hidden for the exact duration
    // the custom cursor is confirmed live and positioned. Any failure —
    // missing elements, missing GSAP ticker, a runtime error mid-frame —
    // tears the whole thing down and leaves the native cursor exactly as it
    // was. The user is never left with neither cursor visible.
    try {
      var dot = document.getElementById('cursor-dot');
      var ring = document.getElementById('cursor-ring');
      if (!dot || !ring || !gsap || !gsap.ticker) return;

      // Touch/coarse-pointer devices: do nothing at all, native cursor untouched.
      if (window.matchMedia && window.matchMedia('(hover: none), (pointer: coarse)').matches) return;

      var mouseX = window.innerWidth / 2;
      var mouseY = window.innerHeight / 2;
      var dotPos = { x: mouseX, y: mouseY };
      var ringPos = { x: mouseX, y: mouseY };
      var ringScale = 1, targetScale = 1;
      var revealed = false;
      var torndown = false;

      // Lerp factors, not durations — each frame moves a fixed *fraction* of
      // the remaining distance toward the pointer. Dot's factor is high (it
      // reaches the target almost every frame, i.e. "no lag"); the ring's is
      // low, so it visibly trails — that gap is the "soft outer ring" feel.
      var DOT_LERP = 0.55;
      var RING_LERP = 0.16;
      var SCALE_LERP = 0.2;

      var hoverSelector = 'a, button, .btn, .info-card, .contact-card, .countdown-item, .radio-option';
      var textSelector = 'input, textarea, [contenteditable]';

      function onMove(e) {
        mouseX = e.clientX;
        mouseY = e.clientY;
        if (!revealed) {
          revealed = true;
          dotPos.x = ringPos.x = mouseX;
          dotPos.y = ringPos.y = mouseY;
          // Native cursor is hidden only now — the same instant the custom
          // one is actually positioned and about to render, not before.
          document.body.classList.add('custom-cursor-active');
          dot.classList.add('is-visible');
          ring.classList.add('is-visible');
        }
      }
      function onOver(e) {
        if (e.target.closest(textSelector)) { targetScale = 0.4; return; }
        if (e.target.closest(hoverSelector)) {
          dot.classList.add('is-hovering'); ring.classList.add('is-hovering'); targetScale = 1.7;
        }
      }
      function onOut(e) {
        if (e.target.closest(textSelector) || e.target.closest(hoverSelector)) {
          dot.classList.remove('is-hovering'); ring.classList.remove('is-hovering'); targetScale = 1;
        }
      }
      // Leaving the browser window entirely: hide the custom cursor so
      // nothing is stranded on-screen; native cursor is unaffected elsewhere.
      function onWindowLeave() { dot.classList.remove('is-visible'); ring.classList.remove('is-visible'); }
      function onWindowEnter() { if (revealed) { dot.classList.add('is-visible'); ring.classList.add('is-visible'); } }

      function tick() {
        if (torndown) return;
        try {
          dotPos.x += (mouseX - dotPos.x) * DOT_LERP;
          dotPos.y += (mouseY - dotPos.y) * DOT_LERP;
          ringPos.x += (mouseX - ringPos.x) * RING_LERP;
          ringPos.y += (mouseY - ringPos.y) * RING_LERP;
          ringScale += (targetScale - ringScale) * SCALE_LERP;
          dot.style.transform = 'translate3d(' + dotPos.x + 'px,' + dotPos.y + 'px,0)';
          ring.style.transform = 'translate3d(' + ringPos.x + 'px,' + ringPos.y + 'px,0) scale(' + ringScale + ')';
        } catch (err) {
          teardown(err);
        }
      }

      function teardown(err) {
        if (torndown) return;
        torndown = true;
        if (window.console && console.warn) console.warn('[cursor] disabled, native cursor restored:', err);
        document.body.classList.remove('custom-cursor-active');
        dot.style.display = 'none';
        ring.style.display = 'none';
        gsap.ticker.remove(tick);
        window.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseover', onOver);
        document.removeEventListener('mouseout', onOut);
        document.documentElement.removeEventListener('mouseleave', onWindowLeave);
        document.documentElement.removeEventListener('mouseenter', onWindowEnter);
      }

      window.addEventListener('mousemove', onMove);
      document.addEventListener('mouseover', onOver);
      document.addEventListener('mouseout', onOut);
      document.documentElement.addEventListener('mouseleave', onWindowLeave);
      document.documentElement.addEventListener('mouseenter', onWindowEnter);
      gsap.ticker.add(tick);
    } catch (err) {
      // Setup itself threw (unexpected DOM state, etc.) — make certain the
      // native cursor was never hidden and the custom elements stay inert.
      if (window.console && console.warn) console.warn('[cursor] failed to initialize, native cursor active:', err);
      document.body.classList.remove('custom-cursor-active');
      var fallbackDot = document.getElementById('cursor-dot');
      var fallbackRing = document.getElementById('cursor-ring');
      if (fallbackDot) fallbackDot.style.display = 'none';
      if (fallbackRing) fallbackRing.style.display = 'none';
    }
  }

  /* ==========================================================================
     CHAPTER 2 — About the Ceremony: title/paragraph reveal, then the 3
     info-cards fan in from an offset/rotated stack (the reference's suite-
     card pattern) rather than simply fading up in place.
     ========================================================================== */
  function buildEventChapter() {
    var section = document.querySelector('.event-section');
    if (!section) return;
    var eyebrow = section.querySelector('.section-eyebrow');
    var title = section.querySelector('.section-title');
    var divider = section.querySelector('.hero-divider.center');
    var paragraph = section.querySelector('.event-description');
    var cards = gsap.utils.toArray('.info-card');

    var titleLines = title ? maskLines(title) : [];
    var paraLines = paragraph ? splitParagraphLines(paragraph) : [];
    if (eyebrow) { eyebrow.style.animation = 'none'; gsap.set(eyebrow, { opacity: 0, y: 20 }); }
    if (divider) { gsap.set(divider, { opacity: 0, y: 20 }); }

    // Fan-in offsets: each card starts off-position/rotated as if lifted from
    // a stacked deck, then settles into its natural grid slot — depth over a
    // flat "fade up in a grid" reveal.
    var offsets = [
      { x: -70, y: 60, rotate: -10, scale: .88 },
      { x: 0, y: 90, rotate: 0, scale: .88 },
      { x: 70, y: 60, rotate: 10, scale: .88 }
    ];
    cards.forEach(function (card, i) {
      gsap.set(card, Object.assign({ opacity: 0 }, offsets[i % offsets.length]));
    });
    // Must be set BEFORE buildChapter() creates the scrub timeline — a scrubbed
    // ScrollTrigger renders immediately on creation, capturing whatever the
    // "from" state is at that instant, so it needs to already be the hidden state.
    if (paraLines.length) gsap.set(paraLines, { filter: 'blur(6px)', y: 16, opacity: 0 });

    buildChapter(section, { scroll: 130 }, function (tl) {
      if (eyebrow) tl.to(eyebrow, { opacity: 1, y: 0, duration: .12, ease: 'power3.out' }, 0);
      if (titleLines.length) tl.to(titleLines, { yPercent: 0, opacity: 1, duration: .2, ease: 'expo.out', stagger: .05 }, .08);
      if (divider) tl.to(divider, { opacity: 1, y: 0, duration: .1 }, .26);
      if (paraLines.length) tl.to(paraLines, { opacity: 1, y: 0, filter: 'blur(0px)', duration: .18, ease: 'power2.out', stagger: .04 }, .3);
      tl.to(cards, {
        opacity: 1, x: 0, y: 0, rotate: 0, scale: 1, ease: 'power3.out',
        duration: .3, stagger: .12
      }, .55);
    });
  }

  /* ==========================================================================
     CHAPTER 3 — Schedule: pinned while the gold line draws and each timeline
     card reveals in sync with how far the line has travelled.
     ========================================================================== */
  function buildScheduleChapter() {
    var section = document.querySelector('.schedule-section');
    if (!section) return;
    var eyebrow = section.querySelector('.section-eyebrow');
    var title = section.querySelector('.section-title');
    var divider = section.querySelector('.hero-divider.center');
    var fill = section.querySelector('.timeline-fill');
    var items = gsap.utils.toArray('.timeline-item');

    var titleLines = title ? maskLines(title) : [];
    if (eyebrow) { eyebrow.style.animation = 'none'; gsap.set(eyebrow, { opacity: 0, y: 20 }); }
    if (divider) gsap.set(divider, { opacity: 0, y: 20 });
    if (fill) gsap.set(fill, { scaleY: 0 });
    items.forEach(function (item) { gsap.set(item, { opacity: 0, x: -30 }); });

    buildChapter(section, { scroll: 130 }, function (tl) {
      if (eyebrow) tl.to(eyebrow, { opacity: 1, y: 0, duration: .12, ease: 'power3.out' }, 0);
      if (titleLines.length) tl.to(titleLines, { yPercent: 0, opacity: 1, duration: .2, ease: 'expo.out', stagger: .05 }, .08);
      if (divider) tl.to(divider, { opacity: 1, y: 0, duration: .1 }, .26);

      if (fill) tl.to(fill, { scaleY: 1, ease: 'none', duration: .65 }, .3);
      // Each card reveals as the line reaches roughly its dot's position.
      items.forEach(function (item, i) {
        var at = .32 + (i / Math.max(items.length - 1, 1)) * .55;
        tl.to(item, { opacity: 1, x: 0, duration: .14, ease: 'power3.out' }, at);
      });
    });
  }

  /* ==========================================================================
     CHAPTER 4 — Venue: details panel and map move independently — different
     timing/speed, not a simultaneous pair-fade.
     ========================================================================== */
  function buildVenueChapter() {
    var section = document.querySelector('.venue-section');
    if (!section) return;
    var eyebrow = section.querySelector('.section-eyebrow');
    var title = section.querySelector('.section-title');
    var divider = section.querySelector('.hero-divider.center');
    var details = section.querySelector('.venue-details');
    var map = section.querySelector('.venue-map');

    var titleLines = title ? maskLines(title) : [];
    if (eyebrow) { eyebrow.style.animation = 'none'; gsap.set(eyebrow, { opacity: 0, y: 20 }); }
    if (divider) gsap.set(divider, { opacity: 0, y: 20 });
    if (details) gsap.set(details, { opacity: 0, x: -50 });
    if (map) gsap.set(map, { opacity: 0, clipPath: 'inset(0 0 0 100%)' });

    buildChapter(section, { scroll: 110 }, function (tl) {
      if (eyebrow) tl.to(eyebrow, { opacity: 1, y: 0, duration: .14, ease: 'power3.out' }, 0);
      if (titleLines.length) tl.to(titleLines, { yPercent: 0, opacity: 1, duration: .22, ease: 'expo.out', stagger: .05 }, .1);
      if (divider) tl.to(divider, { opacity: 1, y: 0, duration: .12 }, .3);
      if (details) tl.to(details, { opacity: 1, x: 0, duration: .35, ease: 'power3.out' }, .4);
      if (map) tl.to(map, { opacity: 1, clipPath: 'inset(0 0 0 0%)', duration: .45, ease: 'power4.out' }, .55);
    });
  }

  /* ==========================================================================
     CHAPTER 5 — RSVP: shorter pin. Panel scales/fades in, then fields stagger.
     ========================================================================== */
  function buildRsvpChapter() {
    var section = document.querySelector('.rsvp-section');
    if (!section) return;
    var eyebrow = section.querySelector('.section-eyebrow');
    var title = section.querySelector('.section-title');
    var divider = section.querySelector('.hero-divider.center');
    var intro = section.querySelector('.rsvp-intro');
    var form = section.querySelector('.rsvp-form');
    var fields = gsap.utils.toArray('.form-group');

    var titleLines = title ? maskLines(title) : [];
    if (eyebrow) { eyebrow.style.animation = 'none'; gsap.set(eyebrow, { opacity: 0, y: 20 }); }
    if (divider) gsap.set(divider, { opacity: 0, y: 20 });
    if (intro) gsap.set(intro, { opacity: 0, y: 20 });
    if (form) { form.style.opacity = '1'; gsap.set(form, { opacity: 0, scale: .94, y: 30 }); }
    fields.forEach(function (f) { gsap.set(f, { opacity: 0, y: 18 }); });

    buildChapter(section, { scroll: 95, onSettle: releaseHover }, function (tl) {
      if (eyebrow) tl.to(eyebrow, { opacity: 1, y: 0, duration: .14, ease: 'power3.out' }, 0);
      if (titleLines.length) tl.to(titleLines, { yPercent: 0, opacity: 1, duration: .2, ease: 'expo.out', stagger: .05 }, .1);
      if (divider) tl.to(divider, { opacity: 1, y: 0, duration: .1 }, .3);
      if (intro) tl.to(intro, { opacity: 1, y: 0, duration: .15, ease: 'power3.out' }, .38);
      if (form) tl.to(form, { opacity: 1, scale: 1, y: 0, duration: .3, ease: 'power3.out' }, .5);
      if (fields.length) tl.to(fields, { opacity: 1, y: 0, duration: .18, ease: 'power2.out', stagger: .06 }, .68);
    });

    function releaseHover() { gsap.set([form].concat(fields), { clearProps: 'transform' }); }
  }

  /* ==========================================================================
     CHAPTER 6 (closing) — Contact + Footer: deliberately not pinned. Six
     consecutive full-viewport pins is exhausting, not cinematic — this is
     the film's quiet exit, a simple scrub-in as it enters.
     ========================================================================== */
  function buildContactFooter() {
    gsap.utils.toArray('.section-eyebrow, .hero-divider.center').forEach(function (el) {
      if (!el.closest('.contact-section')) return;
      gsap.fromTo(el, { opacity: 0, y: 20 }, {
        opacity: 1, y: 0, duration: .8, ease: 'power3.out',
        scrollTrigger: { trigger: el, start: 'top 88%' }
      });
    });
    var contactTitle = document.querySelector('.contact-section .section-title');
    if (contactTitle) {
      var lines = maskLines(contactTitle);
      gsap.to(lines, {
        yPercent: 0, opacity: 1, duration: 1, ease: 'expo.out', stagger: .08,
        scrollTrigger: { trigger: contactTitle, start: 'top 85%' }
      });
    }

    var cards = gsap.utils.toArray('.contact-card');
    if (cards.length) {
      ScrollTrigger.batch(cards, {
        start: 'top 90%',
        onEnter: function (batch) {
          gsap.fromTo(batch, { opacity: 0, y: 40, scale: .95 }, {
            opacity: 1, y: 0, scale: 1, duration: .8, ease: 'power3.out', stagger: .1,
            clearProps: 'transform'
          });
        }
      });
    }

    var footerInner = document.querySelector('.footer-inner');
    if (footerInner) {
      gsap.fromTo(footerInner, { opacity: 0, y: 30 }, {
        opacity: 1, y: 0, duration: .9, ease: 'power3.out',
        scrollTrigger: { trigger: footerInner, start: 'top 92%' }
      });
    }
  }

  /* ==========================================================================
     Micro-interactions (independent of the chapter/pin system)
     ========================================================================== */

  function initButtons() {
    // Note: GSAP's inline transform (from the magnetic tracking below) will
    // outrank the CSS :hover translateY lift on these buttons (inline always
    // beats a stylesheet rule), so a small -3px baseline is folded into the
    // magnetic motion itself; box-shadow's :hover rule is a different
    // property and still applies untouched.
    gsap.utils.toArray('.btn').filter(function (b) {
      return !b.classList.contains('btn-block');
    }).forEach(function (btn) {
      var moveX = gsap.quickTo(btn, 'x', { duration: .5, ease: 'power3.out' });
      var moveY = gsap.quickTo(btn, 'y', { duration: .5, ease: 'power3.out' });
      btn.addEventListener('mouseenter', function () { moveY(-3); });
      btn.addEventListener('mousemove', function (e) {
        var r = btn.getBoundingClientRect();
        moveX((e.clientX - (r.left + r.width / 2)) * 0.25);
        moveY(-3 + (e.clientY - (r.top + r.height / 2)) * 0.3);
      });
      btn.addEventListener('mouseleave', function () { moveX(0); moveY(0); });
    });
  }

  function initCountdownPunch() {
    ['cd-days', 'cd-hours', 'cd-mins', 'cd-secs'].forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      var last = el.textContent;
      new MutationObserver(function () {
        if (el.textContent !== last) {
          last = el.textContent;
          gsap.fromTo(el, { scale: 1.16, y: -2 }, { scale: 1, y: 0, duration: .4, ease: 'back.out(2)' });
        }
      }).observe(el, { childList: true, characterData: true, subtree: true });
    });
  }

})();
