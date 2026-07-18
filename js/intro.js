/* ==========================================================================
   Bhumi Pooja Invitation — Opening Introduction Banner controller
   Fully automatic: staggered fade-in of the text, holds for exactly 3
   seconds, then hands off to the hero underneath — no click, no button, no
   user interaction. Animation is driven by GSAP (already loaded via CDN
   above this script tag in index.html); falls back to a plain CSS
   transition if GSAP failed to load or the user prefers reduced motion.
   Independent of script.js / animations.js — the site underneath never
   reloads or navigates, it simply sits behind an opaque full-screen overlay
   until this removes itself.

   The handoff: "Amara One" doesn't just fade away with the rest of the
   banner. js/hero.js's own wordmark entrance is disabled whenever this
   banner is present (see the `introScreen` check there) so this script is
   the sole thing that reveals it — right as the banner's backdrop and
   decoration dissolve, this measures exactly where the intro title is
   sitting on screen and moves the hero's "AMARA ONE" wordmark to that same
   spot, then crossfades the two in place. The title never moves; it just
   changes color into the hero's version underneath.
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {

  const intro = document.getElementById('intro-screen');
  if (!intro) return;

  const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hasGSAP = typeof window.gsap !== 'undefined';
  const HOLD_SECONDS = 3; // "after exactly 3 seconds" — measured from full reveal
  const els = intro.querySelectorAll('.intro-el');
  const introBg = intro.querySelector('.intro-bg');
  const introTitle = intro.querySelector('.intro-title');
  const otherEls = Array.from(els).filter(el => el !== introTitle);
  const heroWordmarkLayer = document.querySelector('.hero-wordmark');
  const heroWordmarkGlass = document.querySelector('.hero-wordmark-glass');

  // Moves the hero's wordmark to sit exactly where the intro title
  // currently renders, so the handoff reads as one piece of text changing
  // color rather than two differently-placed pieces of text swapping.
  // Measured fresh right when it's needed, not at page-load time, in case
  // anything (a resize, a font swap) shifted the layout during the hold.
  function alignHeroWordmarkToIntroTitle() {
    if (!heroWordmarkLayer || !introTitle) return;
    const r = introTitle.getBoundingClientRect();
    heroWordmarkLayer.style.top = (r.top + r.height / 2) + 'px';
  }

  /* ---------------- Lock the site behind the banner ---------------- */
  document.documentElement.classList.add('intro-lock');
  const siblings = Array.from(document.body.children).filter(el => el !== intro);
  siblings.forEach(el => {
    el.setAttribute('inert', '');
    el.setAttribute('aria-hidden', 'true');
  });

  function releaseSite() {
    document.documentElement.classList.remove('intro-lock');
    siblings.forEach(el => {
      el.removeAttribute('inert');
      el.removeAttribute('aria-hidden');
    });
    intro.remove();
  }

  if (hasGSAP && !reducedMotion) {
    const gsap = window.gsap;
    gsap.set(intro, { autoAlpha: 0 });
    gsap.set(els, { opacity: 0, y: 16 });
    if (heroWordmarkGlass) gsap.set(heroWordmarkGlass, { opacity: 0 });
    // Only for the CSS-keyframe title shimmer (see .intro-screen.is-active
    // .intro-title-sheen in intro.css) — everything else here is GSAP-driven
    // via inline styles, so this class doesn't fight it.
    intro.classList.add('is-active');

    const tl = gsap.timeline({ onComplete: releaseSite });
    tl.to(intro, { autoAlpha: 1, duration: .8, ease: 'power2.out' }, 0);
    // eyebrow, title, divider, tagline settle in one after another
    tl.to(els, { opacity: 1, y: 0, duration: .9, ease: 'power3.out', stagger: .18 }, .25);

    // fade-out begins at exactly the 3-second mark, regardless of how the
    // entrance stagger above is timed
    tl.call(alignHeroWordmarkToIntroTitle, null, HOLD_SECONDS);
    // Backdrop and surrounding decoration dissolve away…
    tl.to(introBg, { opacity: 0, duration: .9, ease: 'power2.inOut' }, HOLD_SECONDS);
    tl.to(otherEls, { opacity: 0, duration: .6, ease: 'power2.inOut' }, HOLD_SECONDS);
    // …while the title itself crossfades into the hero wordmark in place —
    // same position, same size, only the color changes.
    tl.to(introTitle, { opacity: 0, duration: .9, ease: 'power2.inOut' }, HOLD_SECONDS);
    if (heroWordmarkGlass) {
      tl.to(heroWordmarkGlass, { opacity: 1, duration: .9, ease: 'power2.inOut' }, HOLD_SECONDS);
    }
    // Once handed off, glide on up from wherever the intro title happened to
    // be sitting into the hero's own upper-middle resting spot (see
    // css/hero.css's .hero-wordmark top value) — a second, smaller "coming
    // into place" motion layered on top of the crossfade, echoing the
    // intro's own entrance rather than just holding still where it landed.
    if (heroWordmarkLayer) {
      tl.to(heroWordmarkLayer, { top: '22%', duration: 1, ease: 'power2.out' }, HOLD_SECONDS + .1);
    }
  } else {
    // No-GSAP / reduced-motion fallback: same automatic in → hold → out
    // shape, plain CSS transitions, no rAF dependency (rAF can stall on
    // backgrounded/prerendered tabs — a forced reflow + timers is reliable
    // regardless of tab visibility state). Reduced motion collapses the
    // crossfade duration to effectively instant rather than skipping the
    // handoff, so the wordmark still ends up correctly positioned.
    intro.classList.add('no-gsap');
    void intro.offsetHeight;
    intro.classList.add('is-active');
    setTimeout(() => {
      alignHeroWordmarkToIntroTitle();
      const duration = reducedMotion ? '0s' : '.9s';
      [introBg, introTitle, heroWordmarkGlass].concat(otherEls).forEach(el => {
        if (el) el.style.transition = `opacity ${duration} ease`;
      });
      // Same up-into-place settle as the GSAP path above, skipped entirely
      // under reduced motion (snaps straight to its resting spot instead).
      if (heroWordmarkLayer && !reducedMotion) {
        heroWordmarkLayer.style.transition = 'top 1s ease';
      }
      void intro.offsetHeight; // force reflow so the transitions above apply
      if (introBg) introBg.style.opacity = '0';
      introTitle.style.opacity = '0';
      if (heroWordmarkGlass) heroWordmarkGlass.style.opacity = '1';
      otherEls.forEach(el => { el.style.opacity = '0'; });
      if (heroWordmarkLayer) heroWordmarkLayer.style.top = '22%';
      setTimeout(releaseSite, reducedMotion ? 50 : 950);
    }, HOLD_SECONDS * 1000);
  }
});
