// Pixel snow with gusting wind. Runs December-February; add ?snow to the URL to force it.
(() => {
  const canvas = document.getElementById('snow'), ctx = canvas.getContext('2d');
  const button = document.getElementById('toggle');
  const winter = [11, 0, 1].includes(new Date().getMonth());
  if (!winter && !new URLSearchParams(location.search).has('snow')) return;

  const PIXEL = 2;                       // grid step in CSS pixels
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let saved = null;
  try { saved = localStorage.getItem('snow'); } catch {}
  let on = saved ? saved === 'on' : !reduced.matches;
  let w, h, flakes = [], frame = 0, last = 0, time = 0;

  // Stochastic wind, px/s: a breeze that wanders around a mean (Ornstein-Uhlenbeck process)
  // plus gusts at random times (Poisson process) that rise quickly and die away.
  const BREEZE = { mean: 10, sd: 18, tau: 5 };             // tau: memory time, s
  const GUST = { every: 9, min: 60, max: 170, rise: 0.5, decay: 1.6 }; // every: mean interval, s
  let breeze = BREEZE.mean, push = 0, gust = 0;
  const normal = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
  function stepWind(dt) {
    const keep = Math.exp(-dt / BREEZE.tau);
    breeze = BREEZE.mean + (breeze - BREEZE.mean) * keep + BREEZE.sd * Math.sqrt(1 - keep * keep) * normal();
    if (Math.random() < 1 - Math.exp(-dt / GUST.every)) {
      const side = Math.random() < 0.8 ? Math.sign(breeze) : -Math.sign(breeze); // mostly along the breeze
      push = side * (GUST.min + (GUST.max - GUST.min) * Math.random());
    }
    push *= Math.exp(-dt / GUST.decay);
    gust += (push - gust) * (1 - Math.exp(-dt / GUST.rise));
    return breeze + gust;
  }

  const flake = () => {
    const depth = Math.random();         // 0 = far, 1 = near
    return { x: Math.random() * w, y: Math.random() * h, depth,
             size: PIXEL * (depth > 0.85 ? 2 : 1),
             speed: 22 + 50 * depth, phase: Math.random() * 6.28 };
  };
  function resize() {
    const ratio = devicePixelRatio || 1;
    w = innerWidth; h = innerHeight;
    canvas.width = w * ratio; canvas.height = h * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    flakes = Array.from({ length: Math.min(260, Math.round(w * h / 5500)) }, flake);
  }
  function draw(now) {
    // The first frame's timestamp can precede `last`; a negative step would make the wind NaN.
    const dt = Math.max(0, Math.min((now - last) / 1000, 0.05));
    last = now; time += dt;
    const wind = stepWind(dt);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--snow');
    for (const f of flakes) {
      f.y += f.speed * dt;
      f.x += (wind * (0.4 + f.depth) + 7 * Math.sin(time + f.phase)) * dt;
      if (f.y > h) { f.y = -f.size; f.x = Math.random() * w; }
      if (f.x > w) f.x -= w; else if (f.x < 0) f.x += w;
      ctx.globalAlpha = 0.2 + 0.6 * f.depth;
      ctx.fillRect(Math.round(f.x / PIXEL) * PIXEL, Math.round(f.y / PIXEL) * PIXEL, f.size, f.size);
    }
    frame = requestAnimationFrame(draw);
  }
  function apply() {
    cancelAnimationFrame(frame);
    button.textContent = on ? 'Snow: on' : 'Snow: off';
    button.setAttribute('aria-pressed', on);
    if (on) { last = performance.now(); frame = requestAnimationFrame(draw); }
    else ctx.clearRect(0, 0, w, h);
  }
  button.hidden = false;
  button.onclick = () => {
    on = !on;
    try { localStorage.setItem('snow', on ? 'on' : 'off'); } catch {}
    apply();
  };
  addEventListener('resize', resize);
  resize(); apply();
})();
