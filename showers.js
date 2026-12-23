// Pixel air showers: a random toy cascade, not a physical simulation. Idea: Heitler model as
// extended to hadrons by Matthews (2005), Astropart. Phys. 22, 387, doi:10.1016/j.astropartphys.2004.09.003
// Hadrons interact and make pions; a third are neutral and start electromagnetic cascades;
// slow charged pions decay to muons, which reach the ground. Energy unit: critical energy = 1.
(() => {
  const canvas = document.getElementById('showers'), ctx = canvas.getContext('2d');
  const button = document.getElementById('toggle');
  const PIXEL = 2;                          // CSS pixels per grid cell
  const EVERY = 3, MAX_SHOWERS = 2;         // mean time between showers, s; most at once
  const SPEED = 0.32;                       // screen heights per second
  const E_MIN = 60, E_MAX = 600;            // primary energy range, spectrum E^-2
  const X_HADRON = 0.075, X_EM = 0.05;      // interaction lengths, in screen heights
  const E_DECAY = 8;                        // charged pions below this decay to muons
  const HOLD = 1.2, FADE = 2.5;             // seconds a finished shower stays, then fades
  const TRACK = { em: 0.3, hadron: 0.5, muon: 0.4 }; // track opacity

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let saved = null;
  try { saved = localStorage.getItem('showers'); } catch {}
  let on = saved ? saved === 'on' : !reduced.matches;
  let w, h, showers = [], frame = 0, last = 0, wait = 0.3;

  const expo = () => -Math.log(1 - Math.random());
  const normal = () => Math.sqrt(2 * expo()) * Math.cos(2 * Math.PI * Math.random());
  const color = kind => getComputedStyle(document.documentElement).getPropertyValue('--' + kind);

  const particle = (kind, x, y, angle, E) => ({ kind, x, y, angle, E,
    left: kind === 'muon' ? Infinity : expo() * h * (kind === 'em' ? X_EM : X_HADRON) });

  function newShower() {
    const layer = document.createElement('canvas');
    layer.width = w; layer.height = h;
    const E = 1 / (1 / E_MIN - Math.random() * (1 / E_MIN - 1 / E_MAX));
    const angle = (Math.random() - 0.5) * 1.1;
    const x = w * (0.05 + 0.9 * Math.random()) - Math.tan(angle) * h / 2; // aimed at mid-screen
    const primary = particle('hadron', x, 0, angle, E);
    primary.left = h * (0.05 + 0.2 * Math.random());
    return { layer, pen: layer.getContext('2d'), live: [primary], age: 0, budget: 0,
             colors: { em: color('em'), hadron: color('hadron'), muon: color('muon') } };
  }

  // Products of one interaction; energy is shared out completely.
  function interact(p) {
    const { x, y, angle, E } = p;
    if (p.kind === 'em') {
      if (E < 1) return [];                 // below the critical energy: absorbed
      const share = 0.2 + 0.6 * Math.random();
      return [share, 1 - share].map(s => particle('em', x, y, angle + normal() * (0.03 + 0.13 / Math.sqrt(E)), E * s));
    }
    if (E < E_DECAY) return [particle('muon', x, y, angle + normal() * 0.05, E)];
    const shares = Array.from({ length: 3 + Math.round(Math.log(E)) }, expo);
    const sum = shares.reduce((a, b) => a + b);
    return shares.map(s => particle(Math.random() < 1 / 3 ? 'em' : 'hadron',
      x, y, angle + normal() * (0.03 + 0.18 / Math.sqrt(E)), E * s / sum));
  }

  // Move every particle one grid cell and draw its track.
  function step(s) {
    const next = [];
    for (const p of s.live) {
      p.x += Math.sin(p.angle); p.y += Math.cos(p.angle); p.left--;
      if (p.y > h || p.y < 0 || p.x < -w || p.x > 2 * w) continue;
      s.pen.globalAlpha = TRACK[p.kind];
      s.pen.fillStyle = s.colors[p.kind];
      s.pen.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
      if (p.left > 0) next.push(p); else next.push(...interact(p));
    }
    s.live = next;
  }

  function draw(now) {
    // The first frame's timestamp can precede `last`, so never let dt be negative.
    const dt = Math.max(0, Math.min((now - last) / 1000, 0.05));
    last = now;
    wait -= dt;
    if (wait <= 0) {
      if (showers.length < MAX_SHOWERS) showers.push(newShower());
      wait = expo() * EVERY;
    }
    ctx.clearRect(0, 0, w, h);
    for (const s of showers) {
      if (s.live.length) {
        for (s.budget += SPEED * h * dt; s.budget >= 1; s.budget--) step(s);
      } else s.age += dt;
      ctx.globalAlpha = Math.min(1, Math.max(0, 1 - (s.age - HOLD) / FADE));
      ctx.drawImage(s.layer, 0, 0);
      ctx.globalAlpha = 0.9;                // bright shower front
      for (const p of s.live) {
        ctx.fillStyle = s.colors[p.kind];
        ctx.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
      }
    }
    showers = showers.filter(s => s.age < HOLD + FADE);
    frame = requestAnimationFrame(draw);
  }

  function resize() {
    const nw = Math.ceil(innerWidth / PIXEL), nh = Math.ceil(innerHeight / PIXEL);
    if (nw === w && nh === h) return;
    w = canvas.width = nw; h = canvas.height = nh;
    showers = [];
  }
  function apply() {
    cancelAnimationFrame(frame);
    button.textContent = on ? 'Showers: on' : 'Showers: off';
    button.setAttribute('aria-pressed', on);
    if (on) { last = performance.now(); frame = requestAnimationFrame(draw); }
    else { showers = []; wait = 0.3; ctx.clearRect(0, 0, w, h); }
  }
  button.hidden = false;
  button.onclick = () => {
    on = !on;
    try { localStorage.setItem('showers', on ? 'on' : 'off'); } catch {}
    apply();
  };
  addEventListener('resize', resize);
  resize(); apply();
})();
