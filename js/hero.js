/* ==========================================================================
   Bhumi Pooja Invitation — Cinematic Hero Controller

   Desktop: the hero pins for ~220vh while a single scrubbed GSAP timeline
   drives everything in lockstep with scroll position, in two overlapping
   phases —
     Phase A (progress 0 → ~0.6)  — the building grows up into frame (scale
                             + slight rise) while the wordmark recedes
                             (shrinks + fades) as if it's drifting into the
                             background behind the tower. Clouds stay put,
                             grounded, for this whole phase.
     Phase B (progress ~0.55 → 1) — once the building has grown and the
                             wordmark has receded, the cloud bank (three
                             layers — back/mid/front — for volume and depth)
                             rises and fades together, clearing the tower's
                             base before the pin releases into the next
                             section (which picks the clouds back up as a
                             soft blurred seam — see .event-cloud-veil below
                             and in css/hero.css).
   The camera itself (sky + everything) pans/zooms continuously across the
   whole 0→1 range underneath both phases.
   This mirrors the pinned-chapter pattern used elsewhere in js/animations.js
   (trigger/pin/scrub/anticipatePin), kept separate here since the hero has
   its own dedicated controller by design.

   Mobile/narrow viewports (<820px) skip the PIN specifically — pin:true
   fights the dynamic address-bar resize on mobile browsers (same reasoning
   documented in animations.js) — but still get the same building-grows /
   wordmark-recedes / clouds-part choreography, just scrubbed against the
   hero's own natural un-pinned scroll-through (exactly one viewport height,
   its min-height:100vh) instead of an artificially reserved pinned range.
   ========================================================================== */

document.addEventListener('DOMContentLoaded', function () {
  var hero = document.getElementById('home');
  var scene = document.getElementById('hero-scene');
  var camera = document.getElementById('hero-camera');
  if (!hero || !scene) return;

  var reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var hasGSAP = typeof window.gsap !== 'undefined' && typeof window.ScrollTrigger !== 'undefined';

  function isDesktop() { return window.innerWidth >= 820; }

  // If GSAP isn't loaded or motion is reduced, show elements statically
  if (!hasGSAP || reducedMotion) {
    requestAnimationFrame(function () {
      scene.classList.add('is-ready');
    });
    return;
  }

  var gsap = window.gsap;
  var ScrollTrigger = window.ScrollTrigger;
  gsap.registerPlugin(ScrollTrigger);

  var wordmark = document.querySelector('.hero-wordmark-glass');
  var wordmarkLayer = document.querySelector('.hero-wordmark');
  var skyImg = document.querySelector('.hero-sky-img');
  var building = document.querySelector('.hero-building');
  var buildingImg = document.querySelector('.hero-building-img');
  var cloudsBack = document.querySelector('.hero-clouds-back');
  var cloudsMid = document.querySelector('.hero-clouds-mid');
  var cloudsFront = document.querySelector('.hero-clouds-front');
  var eventVeil = document.querySelector('.event-cloud-veil');
  // If the intro banner is present, IT owns the wordmark's reveal — it
  // crossfades its own title into this element in place (see js/intro.js)
  // instead of this fading it in independently, which would finish early
  // and make the crossfade a no-op.
  var introScreen = document.getElementById('intro-screen');

  // ---------------------------------- Initial states ----------------------------------
  // No scale here — this element stays at a fixed size/position the whole
  // time; only opacity ever changes (matters for the intro handoff, which
  // needs it to hold still while it crossfades color at the same spot).
  if (wordmark && !introScreen) {
    gsap.set(wordmark, { opacity: 0 });
  }
  // GSAP owns the transform property once it touches an element, so hand it
  // the sky's overscale up front — the parallax below only adds to this,
  // keeping the edges covered with no seam.
  gsap.set('.hero-sky-img', { scale: 1.08 });
  // GSAP manages transform-origin as its own property once it touches
  // transform at all, so the bottom-anchored origin authored in css/hero.css
  // (needed for the building to grow "upward" rather than from its center)
  // has to be handed to it explicitly here too, or it'd reset to 50% 50%.
  if (buildingImg) gsap.set(buildingImg, { transformOrigin: '50% 100%' });
  // Clouds start fully visible, not faded in — the pinned timeline below is
  // the ONLY thing that ever touches their opacity (fading them out partway
  // through the scroll). Giving them a separate entrance fade too would put
  // two tweens on the same property; the scrub timeline's own pre-start
  // render would win and silently cancel the entrance fade, leaving them
  // stuck invisible.
  gsap.set([cloudsBack, cloudsMid, cloudsFront], { opacity: 1 });

  // Trigger is-ready class to activate static fallback triggers
  scene.classList.add('is-ready');

  // ---------------------------------- Entrance reveal ----------------------------------
  var entranceTimeline = gsap.timeline({
    delay: 0.25,
    defaults: { ease: 'power3.out' }
  });

  if (wordmark && !introScreen) {
    entranceTimeline.to(wordmark, { opacity: 1, duration: 1.8 }, 0.25);
  }

  // ---------------------------------- Cinematic camera (all viewports) ----------------------------------
  // Same tween content either way; only the ScrollTrigger wrapper differs
  // (pinned + reserved 220vh on desktop vs. scrubbed over the hero's own
  // natural height on mobile — see the file header). Building this once and
  // handing it whichever scrollTrigger config applies keeps the two paths
  // from silently drifting apart.
  if (camera) {
    // paused: true — without it this would autoplay its own ~2.8s duration
    // immediately on load (a visible flash of the whole sequence) before
    // either ScrollTrigger below gets a chance to take over and drive its
    // progress from scroll position instead.
    var heroTimeline = gsap.timeline({
      paused: true,
      defaults: { ease: 'power2.inOut' }
    })
      // Smooth upward camera movement — the whole scene drifts up together,
      // across the entire scroll range.
      .to(camera, { y: -130, duration: 1, force3D: true }, 0)
      // Camera zoom effect — the sky itself slowly zooms in for depth, across
      // the entire scroll range. Scale has to comfortably outrun the camera's
      // own pan plus this layer's extra y so its bottom edge never lifts past
      // the viewport and exposes the hero's background underneath.
      .to(skyImg, { scale: 1.45, y: -35, duration: 1, force3D: true }, 0)
      // --- Phase A (0 → ~0.6): building grows up into frame, wordmark recedes ---
      // Bottom-anchored scale (transform-origin set in css/hero.css) so this
      // reads as the tower rising/growing up out of the ground, not expanding
      // in place from its center.
      .to(buildingImg, { scale: 1.4, duration: .62, ease: 'power2.out' }, 0)
      .to(building, { y: -30, duration: .62, ease: 'power2.out' }, 0)
      // Wordmark parallax (container) plus its own recede — shrinking (NOT
      // fading: intro.js owns this element's opacity for the intro-to-hero
      // crossfade, so a second tween touching opacity here would fight it
      // for control the moment the page loads at scroll position 0, before
      // the user has scrolled at all) as the building grows toward/past it,
      // reading as drifting back into the distance rather than just sitting
      // there getting covered.
      .to(wordmarkLayer, { y: -40, duration: 1, force3D: true }, 0)
      .to(wordmark, { scale: .78, duration: .58, ease: 'power2.in' }, 0)
      // --- Phase B (~0.55 → 1): cloud bank parts and rises, clearing the
      // building's base — starts only once phase A is essentially done, so
      // the growth/recede and the cloud-clearing read as two clear beats
      // rather than one blurred-together motion. All three layers rise and
      // fade together (front nearest/furthest travel, back slowest/least),
      // and all clear out before the scroll-through ends so the hand-off to
      // .event-cloud-veil (next section) picks them up rather than
      // overlapping mid-fade.
      .to(cloudsFront, { y: -380, duration: .42, force3D: true }, .58)
      .to(cloudsFront, { opacity: 0, duration: .4, ease: 'power1.in' }, .62)
      .to(cloudsMid, { y: -300, duration: .4, force3D: true }, .60)
      .to(cloudsMid, { opacity: 0, duration: .38, ease: 'power1.in' }, .65)
      .to(cloudsBack, { y: -220, duration: .38, force3D: true }, .62)
      .to(cloudsBack, { opacity: 0, duration: .35, ease: 'power1.in' }, .68);

    if (isDesktop()) {
      heroTimeline.scrollTrigger = ScrollTrigger.create({
        animation: heroTimeline,
        trigger: hero,
        start: 'top top',
        end: '+=220%',
        pin: true,
        scrub: 1,
        anticipatePin: 1
      });
    } else {
      // No pin — the hero just scrolls past normally (its own natural
      // min-height:100vh) while this timeline scrubs across that same
      // distance, so the address bar never has a pinned/frozen viewport to
      // fight with.
      heroTimeline.scrollTrigger = ScrollTrigger.create({
        animation: heroTimeline,
        trigger: hero,
        start: 'top top',
        end: 'bottom top',
        scrub: 1
      });
    }
  }

  // ---------------------------------- Cloud-veil hand-off (all viewports) ----------------------------------
  // .event-cloud-veil (see index.html/css/hero.css) is a blurred reuse of the
  // same cloud-bank cutout straddling the NEXT section's top edge. Unlike the
  // pinned camera above, this is a plain scroll-linked fade/rise (no pin) —
  // it just needs to ease in as that section approaches, picking up right
  // where the hero's own clouds cleared off, so the two feel like one
  // continuous cloud rather than a hard section cut.
  if (eventVeil) {
    // Opacity only, deliberately — this element's -74% seam-straddling
    // position lives in its own `transform` in css/hero.css (self-relative,
    // so it has to stay a plain CSS value, not something GSAP-animated: see
    // the comment there). Animating `y` here would make GSAP take over the
    // whole transform and silently drop that offset the instant this ran.
    gsap.set(eventVeil, { opacity: 0 });
    gsap.to(eventVeil, {
      opacity: 1,
      ease: 'power1.out',
      scrollTrigger: {
        trigger: eventVeil,
        start: 'top 95%',
        end: 'top 55%',
        scrub: 1
      }
    });
  }

  // index.html loads this script before animations.js on purpose: this pin
  // adds ~220vh of reserved scroll space, and animations.js's own chapters
  // (event/schedule/venue/rsvp — each pinned too) measure their start
  // position at creation time. If they were built first, they'd measure
  // against the hero's old unpinned height and every later section's pin
  // would fire too early, overlapping the hero mid-scroll. This refresh is
  // just a defensive safety net (e.g. late image/font layout shifts).
  ScrollTrigger.refresh();
});
