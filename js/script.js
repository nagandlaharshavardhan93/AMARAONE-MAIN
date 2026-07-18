/* ==========================================================================
   Bhumi Pooja Invitation — Interactions
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {

  /* ---------------- Preloader ----------------
     Plain CSS-transition hide (see .preloader.hidden in css/styles.css) —
     runs unconditionally; nothing else in the site owns hiding it now that
     the hero's 3D scene (which used to do this on the premium-anims path)
     has been removed. */
  const preloader = document.getElementById('preloader');
  window.addEventListener('load', () => {
    setTimeout(() => preloader.classList.add('hidden'), 500);
  });
  // fallback in case 'load' fires slowly / assets missing
  setTimeout(() => preloader && preloader.classList.add('hidden'), 2500);

  /* ---------------- Scroll reveal animation ----------------
     Plain-CSS fallback only — js/animations.js replaces this with GSAP
     ScrollTrigger choreography when it's available (window.__premiumAnimsReady). */
  if (!window.__premiumAnimsReady) {
    const revealEls = document.querySelectorAll('.reveal');
    const io = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('in-view');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.15 });
    revealEls.forEach(el => io.observe(el));
  }

  /* ---------------- Countdown timer ---------------- */
  const countdownEl = document.getElementById('countdown');
  const target = new Date(countdownEl.dataset.target).getTime();
  const elDays = document.getElementById('cd-days');
  const elHours = document.getElementById('cd-hours');
  const elMins = document.getElementById('cd-mins');
  const elSecs = document.getElementById('cd-secs');

  function pad(n) { return String(n).padStart(2, '0'); }

  function updateCountdown() {
    const now = Date.now();
    const diff = target - now;

    if (diff <= 0) {
      elDays.textContent = elHours.textContent = elMins.textContent = elSecs.textContent = '00';
      return;
    }
    const days = Math.floor(diff / 86400000);
    const hours = Math.floor((diff % 86400000) / 3600000);
    const mins = Math.floor((diff % 3600000) / 60000);
    const secs = Math.floor((diff % 60000) / 1000);

    elDays.textContent = pad(days);
    elHours.textContent = pad(hours);
    elMins.textContent = pad(mins);
    elSecs.textContent = pad(secs);
  }
  updateCountdown();
  setInterval(updateCountdown, 1000);

  /* ---------------- Background music toggle ----------------
     PLACEHOLDER TRACK: assets/audio/background-music.mp3 — see index.html.
     If no file is present, playback will silently fail; toggle still works
     as a UI element and simply won't produce sound until a real file is added. */
  const music = document.getElementById('bg-music');
  const musicBtn = document.getElementById('music-toggle');
  const iconOn = musicBtn.querySelector('.icon-sound-on');
  const iconOff = musicBtn.querySelector('.icon-sound-off');
  let musicPlaying = false;

  musicBtn.addEventListener('click', () => {
    if (!musicPlaying) {
      music.play().catch(() => { /* no audio file yet — placeholder */ });
      musicPlaying = true;
      iconOn.style.display = 'block';
      iconOff.style.display = 'none';
    } else {
      music.pause();
      musicPlaying = false;
      iconOn.style.display = 'none';
      iconOff.style.display = 'block';
    }
  });
  // start muted-icon state until user opts in (autoplay-with-sound is blocked by browsers anyway)
  iconOn.style.display = 'none';
  iconOff.style.display = 'block';

  /* ---------------- RSVP form ----------------
     PLACEHOLDER SUBMIT HANDLER: replace this with a real POST to your
     backend/service of choice (Formspree, Getform, EmailJS, custom API). */
  const rsvpForm = document.getElementById('rsvp-form');
  const formSuccess = document.getElementById('form-success');

  rsvpForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!rsvpForm.checkValidity()) {
      rsvpForm.reportValidity();
      return;
    }
    // TODO: send form data to backend here.
    formSuccess.classList.add('show');
    rsvpForm.reset();
    formSuccess.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });

  /* ---------------- Footer year + back-to-top ---------------- */
  document.getElementById('footer-year').textContent = new Date().getFullYear();
  document.getElementById('back-to-top').addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

});
