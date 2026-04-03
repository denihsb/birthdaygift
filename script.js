/**
 * nadira — script.js
 *
 * Modules:
 *  1.  Device Detection         ← NEW: pointer vs touch, reduced-motion
 *  2.  Cursor                   ← only active on real pointer devices
 *  3.  Bokeh Canvas             ← particle count scaled to device
 *  4.  Scroll Progress Bar      ← passive, throttled
 *  5.  Scroll Reveal            ← IntersectionObserver, reduced-motion aware
 *  6.  Timeline Stagger
 *  7.  Hero Parallax            ← disabled on touch + reduced-motion
 *  8.  Gallery Drag             ← mouse + touch + inertia, improved velocity
 *  9.  Music Toggle
 *  10. Intro Sequence           ← skipped instantly on reduced-motion
 */

'use strict';

/* ─────────────────────────────────────
   1. DEVICE DETECTION
   Central flags used by every module.
───────────────────────────────────── */
const Device = (() => {
  // True pointer device (mouse/trackpad) — not a touchscreen
  const hasPointer     = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  // User prefers reduced motion at OS level
  const reducedMotion  = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Rough performance tier — used to reduce particle count on low-end devices.
  // navigator.hardwareConcurrency is available on Android Chrome.
  const cpuCores       = navigator.hardwareConcurrency ?? 2;
  const isLowEnd       = cpuCores <= 2;

  return { hasPointer, reducedMotion, isLowEnd };
})();


/* ─────────────────────────────────────
   2. CURSOR
   Only initialised on true pointer (mouse) devices.
   On Android/touch it stays hidden via CSS default.
───────────────────────────────────── */
function initCursor() {
  if (!Device.hasPointer) return;

  const dot  = document.getElementById('cdot');
  const ring = document.getElementById('cring');
  let mx = 0, my = 0, rx = 0, ry = 0;
  let cursorReady = false;

  document.addEventListener('mousemove', e => {
    mx = e.clientX;
    my = e.clientY;

    dot.style.left = mx + 'px';
    dot.style.top  = my + 'px';

    // Add class on first move — CSS then makes elements visible
    if (!cursorReady) {
      document.body.classList.add('has-cursor');
      cursorReady = true;
    }
  });

  // Eased ring follow
  (function loop() {
    rx += (mx - rx) * 0.10;
    ry += (my - ry) * 0.10;
    ring.style.left = rx + 'px';
    ring.style.top  = ry + 'px';
    requestAnimationFrame(loop);
  })();

  // Expand ring on interactive elements
  document.querySelectorAll('a, button').forEach(el => {
    el.addEventListener('mouseenter', () => document.body.classList.add('hover-big'));
    el.addEventListener('mouseleave', () => document.body.classList.remove('hover-big'));
  });
}


/* ─────────────────────────────────────
   3. BOKEH CANVAS
   Particle count scaled to device tier:
   - Desktop:  60 particles
   - Mid-range: 35
   - Low-end / reduced-motion: skipped
───────────────────────────────────── */
function initBokeh() {
  if (Device.reducedMotion) return;

  const canvas = document.getElementById('bokeh');
  const ctx    = canvas.getContext('2d');
  let W, H, particles;

  // Scale particle count to device performance
  const COUNT = Device.isLowEnd ? 25 : (Device.hasPointer ? 60 : 35);

  function resize() {
    W = canvas.width  = window.innerWidth;
    H = canvas.height = window.innerHeight;
  }

  function makeParticle() {
    return {
      x:  Math.random() * W,
      y:  Math.random() * H,
      r:  1.5 + Math.random() * 3.5,
      vx: (Math.random() - 0.5) * 0.05,
      vy: -(0.07 + Math.random() * 0.18),
      a:  0,
      ma: 0.20 + Math.random() * 0.38,
      ph: Math.random() * Math.PI * 2,
    };
  }

  function init() {
    resize();
    particles = Array.from({ length: COUNT }, makeParticle);
  }

  let lastTime = 0;
  // Cap to ~40fps on low-end to save battery
  const FRAME_BUDGET = Device.isLowEnd ? 25 : 0;

  function draw(ts) {
    if (ts - lastTime < FRAME_BUDGET) { requestAnimationFrame(draw); return; }
    lastTime = ts;

    ctx.clearRect(0, 0, W, H);
    const t = ts * 0.001;

    particles.forEach(p => {
      p.x += p.vx;
      p.y += p.vy;
      p.a  = p.ma * (0.5 + 0.5 * Math.sin(t + p.ph));

      if (p.y < -8)             Object.assign(p, makeParticle(), { y: H + 8 });
      if (p.x < -8 || p.x > W + 8) p.vx *= -1;

      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 2.8);
      g.addColorStop(0, `rgba(201,169,110,${p.a})`);
      g.addColorStop(1, 'rgba(201,169,110,0)');

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * 2.8, 0, Math.PI * 2);
      ctx.fillStyle = g;
      ctx.fill();
    });

    requestAnimationFrame(draw);
  }

  // Throttle resize — expensive on mobile
  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(resize, 200);
  });

  init();
  requestAnimationFrame(draw);
}


/* ─────────────────────────────────────
   4. SCROLL PROGRESS BAR
   Uses requestAnimationFrame to avoid
   layout thrashing on fast scroll.
───────────────────────────────────── */
function initScrollProgress() {
  const bar = document.getElementById('bar');
  let ticking = false;

  function update() {
    const pct = window.scrollY / (document.body.scrollHeight - window.innerHeight);
    bar.style.width = (pct * 100) + '%';
    ticking = false;
  }

  window.addEventListener('scroll', () => {
    if (!ticking) {
      requestAnimationFrame(update);
      ticking = true;
    }
  }, { passive: true });
}


/* ─────────────────────────────────────
   5. SCROLL REVEAL
   If reduced-motion is on, elements are
   already shown via CSS — nothing to do.
───────────────────────────────────── */
function initReveal() {
  if (Device.reducedMotion) {
    // Make sure everything is visible
    document.querySelectorAll('.reveal').forEach(el => el.classList.add('in'));
    return;
  }

  const io = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (e.isIntersecting) {
        e.target.classList.add('in');
        // Unobserve after reveal — saves memory on long pages
        io.unobserve(e.target);
      }
    });
  }, { threshold: 0.12 });

  document.querySelectorAll('.reveal').forEach(el => io.observe(el));
}


/* ─────────────────────────────────────
   6. TIMELINE STAGGER
───────────────────────────────────── */
function initTimeline() {
  const list = document.getElementById('tll');
  if (!list) return;

  if (Device.reducedMotion) {
    list.querySelectorAll('.ti').forEach(el => el.classList.add('in'));
    return;
  }

  new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (e.isIntersecting) {
        e.target.querySelectorAll('.ti').forEach((item, i) => {
          setTimeout(() => item.classList.add('in'), i * 220);
        });
      }
    });
  }, { threshold: 0.05 }).observe(list);
}


/* ─────────────────────────────────────
   7. HERO PARALLAX
   Disabled on:
   - Touch devices (no mouse, and costs scroll jank)
   - Reduced-motion
   - When hero is out of view (early bail)
───────────────────────────────────── */
function initParallax() {
  if (!Device.hasPointer || Device.reducedMotion) return;

  const hero = document.getElementById('hero');
  const VH   = window.innerHeight;
  let ticking = false;

  function update() {
    const y = window.scrollY;
    if (y < VH * 1.5) {
      hero.style.transform = `translateY(${y * 0.22}px)`;
      hero.style.opacity   = String(Math.max(0, 1 - y / (VH * 0.9)));
    }
    ticking = false;
  }

  window.addEventListener('scroll', () => {
    if (!ticking) {
      requestAnimationFrame(update);
      ticking = true;
    }
  }, { passive: true });
}


/* ─────────────────────────────────────
   8. GALLERY DRAG
   Mouse + Touch with inertia.
   Key Android fix: touch-action: pan-x
   is set in CSS so the browser doesn't
   fight us for vertical scroll ownership.
───────────────────────────────────── */
function initGallery() {
  const wrap  = document.getElementById('gtwrap');
  const inner = document.getElementById('gt');
  if (!wrap || !inner) return;

  let isDown   = false;
  let startX   = 0;
  let baseX    = 0;
  let currentX = 0;
  let vel      = 0;
  let lastX    = 0;
  let lastTime = 0;
  let raf;

  const maxX  = () => Math.max(0, inner.scrollWidth - wrap.clientWidth + 80);
  const clamp = v  => Math.max(-20, Math.min(v, maxX()));
  const setX  = x  => { inner.style.transform = `translateX(${-x}px)`; };

  // ── Mouse ──
  wrap.addEventListener('mousedown', e => {
    isDown   = true;
    startX   = e.clientX;
    lastX    = e.clientX;
    lastTime = Date.now();
    vel      = 0;
    cancelAnimationFrame(raf);
  });

  window.addEventListener('mouseup', () => {
    if (!isDown) return;
    isDown = false;
    baseX  = currentX;
    inertia();
  });

  window.addEventListener('mousemove', e => {
    if (!isDown) return;
    const now = Date.now();
    const dt  = now - lastTime || 1;
    vel       = (e.clientX - lastX) / dt * 16; // normalise to ~60fps
    lastX     = e.clientX;
    lastTime  = now;
    currentX  = clamp(baseX - (e.clientX - startX));
    setX(currentX);
  });

  // ── Touch ──
  wrap.addEventListener('touchstart', e => {
    startX   = e.touches[0].clientX;
    lastX    = startX;
    lastTime = Date.now();
    vel      = 0;
    cancelAnimationFrame(raf);
  }, { passive: true });

  wrap.addEventListener('touchmove', e => {
    const now  = Date.now();
    const dt   = now - lastTime || 1;
    const tx   = e.touches[0].clientX;
    vel        = (tx - lastX) / dt * 16;
    lastX      = tx;
    lastTime   = now;
    currentX   = clamp(baseX - (tx - startX));
    setX(currentX);
  }, { passive: true });

  wrap.addEventListener('touchend', () => {
    baseX = currentX;
    inertia();
  });

  // ── Inertia ──
  function inertia() {
    vel *= 0.92;
    if (Math.abs(vel) < 0.3) { baseX = currentX; return; }
    currentX = clamp(currentX - vel);
    setX(currentX);
    raf = requestAnimationFrame(inertia);
  }
}


/* ─────────────────────────────────────
   9. MUSIC TOGGLE
   Put your song at assets/song.mp3 and
   uncomment the <source> in index.html.
   Note: autoplay is blocked on mobile —
   the user must tap first (which this does).
───────────────────────────────────── */
function initMusic() {
  const audio = document.getElementById('aud');
  const btn   = document.getElementById('mbtn');
  let playing = false;

  btn.addEventListener('click', () => {
    // Guard: no source set
    if (!audio.src || audio.src === window.location.href) return;

    if (playing) {
      audio.pause();
    } else {
      // .play() returns a Promise — catch rejection (e.g. if blocked by browser)
      audio.play().catch(() => {
        console.warn('Audio play blocked — user interaction required.');
      });
    }

    playing = !playing;
    btn.classList.toggle('paused', !playing);
  });
}


/* ─────────────────────────────────────
   10. INTRO SEQUENCE
   On prefers-reduced-motion: skip entirely,
   just show the page immediately.
───────────────────────────────────── */
function initIntro() {
  // Skip intro for reduced-motion users
  if (Device.reducedMotion) {
    const intro = document.getElementById('intro');
    if (intro) intro.remove();
    document.body.classList.add('loaded');
    // Reveal all elements instantly
    document.querySelectorAll('.reveal, .ti').forEach(el => el.classList.add('in'));
    return;
  }

  const intro = document.getElementById('intro');
  const ibars = document.getElementById('ibars');
  const ilogo = document.getElementById('ilogo');
  const inum  = document.getElementById('inum');
  const iline = document.getElementById('iline');
  const isub  = document.getElementById('isub');

  // Build curtain bars
  const BAR_COUNT = 10;
  const bars = [];
  for (let i = 0; i < BAR_COUNT; i++) {
    const b = document.createElement('div');
    b.className = 'ibar';
    ibars.appendChild(b);
    bars.push(b);
  }

  const wait = ms => new Promise(r => setTimeout(r, ms));

  const fade = (el, from, to, dur) => new Promise(r => {
    Object.assign(el.style, from, { transition: 'none' });
    requestAnimationFrame(() => requestAnimationFrame(() => {
      el.style.transition = `all ${dur}ms ease`;
      Object.assign(el.style, to);
      setTimeout(r, dur);
    }));
  });

  async function run() {
    await wait(200);

    // Fade in logo
    await fade(
      ilogo,
      { opacity: '0', transform: 'translateY(8px)' },
      { opacity: '1', transform: 'none' },
      650
    );

    await wait(200);

    // Countdown 03 → 02 → 01
    for (const n of ['03', '02', '01']) {
      inum.textContent = n;
      await fade(inum,
        { opacity: '0', transform: 'translateY(18px)' },
        { opacity: '1', transform: 'none' },
        380
      );
      await wait(480);
      await fade(inum, {}, { opacity: '0', transform: 'translateY(-18px)' }, 250);
      await wait(150);
    }

    // Line and subtitle
    await fade(iline, { opacity: '0', width: '0px'  }, { opacity: '1', width: '60px' }, 350);
    await wait(50);
    await fade(isub,  { opacity: '0' },                { opacity: '1' },                450);
    await wait(600);

    // Curtain bars fly upward
    bars.forEach((b, i) => {
      setTimeout(() => {
        b.style.transition = `transform 0.55s cubic-bezier(0.76, 0, 0.24, 1) ${i * 38}ms`;
        b.style.transform  = 'scaleY(0)';
      }, 0);
    });

    // Fade out text
    [ilogo, inum, iline, isub].forEach(el => {
      el.style.transition = 'opacity 0.25s';
      el.style.opacity    = '0';
    });

    await wait(620);

    // Fade out overlay
    intro.style.transition    = 'opacity 0.35s';
    intro.style.opacity       = '0';
    intro.style.pointerEvents = 'none';

    await wait(350);
    intro.remove();

    // Trigger hero CSS transitions
    document.body.classList.add('loaded');
  }

  window.addEventListener('load', run);
}

document.addEventListener('click', () => {
  document.getElementById('aud').play();
}, { once: true }); // once: true biar cuma trigger sekali

/* ─────────────────────────────────────
   INIT
   Order is intentional:
   - Cursor & bokeh start immediately (RAF loops)
   - Everything else is event/observer-driven
   - Intro fires on window.load (last)
───────────────────────────────────── */
initCursor();
initBokeh();
initScrollProgress();
initReveal();
initTimeline();
initParallax();
initGallery();
initMusic();
initIntro(); // ← always last
