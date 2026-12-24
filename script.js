// The content and a static ASCII cloud remain available without JavaScript.
const year = document.getElementById('year');
if (year) year.textContent = new Date().getFullYear();

(() => {
  const hero = document.querySelector('.hero');
  const canvas = document.getElementById('cloud-canvas');
  if (!hero || !canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const backdrop = canvas.parentElement;
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const pointer = { x: -1000, y: -1000, active: false };
  let width = 0, height = 0, particles = [], groups = new Map();
  let frame = 0, previousTime = 0, quietFrames = 0, visible = true;
  let resizeFrame = 0, glyphSize = 8;

  // Original volumetric ASCII cloud. Bencho-inspired repulsion and spring return:
  // https://bencho.dev/blocks/particles. No framework or remote assets needed.
  const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
  const smooth = t => t * t * (3 - 2 * t);
  function hash(x, y) {
    const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return v - Math.floor(v);
  }
  function noise(x, y) {
    const ix = Math.floor(x), iy = Math.floor(y);
    const tx = smooth(x - ix), ty = smooth(y - iy);
    const a = hash(ix, iy) * (1 - tx) + hash(ix + 1, iy) * tx;
    const b = hash(ix, iy + 1) * (1 - tx) + hash(ix + 1, iy + 1) * tx;
    return a * (1 - ty) + b * ty;
  }
  function turbulence(x, y) {
    return (noise(x / 61, y / 61) - .5) * 15
      + (noise(x / 23, y / 23) - .5) * 7
      + (noise(x / 9, y / 9) - .5) * 2;
  }
  // Ellipsoids overlap in depth; a smooth surface and directional light create
  // billows, deep folds and sunlit rims instead of a flat cloud-shaped mask.
  const lobes = [
    // Three clear rounded crowns, with a low bank extending below the hero.
    [474,350,126,123,104], [647,257,145,150,128], [812,322,128,133,112],
    [897,430,92,102,86], [332,447,135,105,97], [186,479,113,92,81],
    [102,553,91,98,76], [253,556,145,108,97], [429,551,153,119,106],
    [613,546,159,127,113], [790,549,148,122,105], [900,548,89,102,80],
    // Inner billows add depth without breaking the familiar outer silhouette.
    [603,340,94,91,138], [737,385,101,98,143], [498,445,107,91,134],
    [349,515,98,76,119], [628,505,103,87,146], [839,492,85,78,125]
  ];
  function surface(x, y) {
    const warp = turbulence(x, y);
    const wx = x + warp, wy = y + turbulence(x + 173, y - 91) * .8;
    let z2 = -1e6;
    for (const [cx, cy, rx, ry, rz] of lobes) {
      const value = (1 - ((wx - cx) / rx) ** 2 - ((wy - cy) / ry) ** 2) * rz * rz;
      const blend = Math.max(1800 - Math.abs(z2 - value), 0) / 1800;
      z2 = Math.max(z2, value) + blend * blend * 450;
    }
    if (z2 <= 0) return -1;
    return Math.sqrt(z2) + turbulence(x * 1.5 + 71, y * 1.5) * .65;
  }
  function buildCloud() {
    const bounds = hero.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    width = bounds.width; height = bounds.height;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const mobile = width < 600;
    const enlargement = 1.08;
    const scaleX = width / 1000 * enlargement;
    const offsetX = width * .65 - 650 * scaleX;
    const scaleY = (mobile ? width / 760 : height / 560) * enlargement;
    const offsetY = height - 560 * scaleY;
    const stepX = mobile ? 4.4 : 5.6;
    const stepY = mobile ? 6.2 : 7.6;
    glyphSize = mobile ? 6.2 : 8;
    particles = []; groups = new Map();
    const ramp = '.:;=+*#%@';
    for (let py = 4; py < height + glyphSize; py += stepY) {
      for (let px = 3; px < width - 3; px += stepX) {
        const x = (px - offsetX) / scaleX, y = (py - offsetY) / scaleY;
        const z = surface(x, y);
        if (z < 0) continue;
        const zx = (surface(x + 1.5, y) - z) / 1.5;
        const zy = (surface(x, y + 1.5) - z) / 1.5;
        const diffuse = clamp((zx * .48 + zy * .62 + .62) / Math.hypot(zx, zy, 1));
        const depth = clamp(.15 + (1 - diffuse) * .75 + (noise(x / 35, y / 35) - .5) * .12);
        const char = ramp[Math.round(depth * (ramp.length - 1))];
        // Retain an airy boundary and a little paper in the brightest billows.
        const opacity = Math.round(clamp(.29 + depth * .66) * clamp(z / 16) * 12) / 12;
        if (opacity < .07) continue;
        const color = `rgba(48,51,173,${opacity})`;
        const particle = { x: px, y: py, homeX: px, homeY: py, vx: 0, vy: 0, char };
        particles.push(particle);
        if (!groups.has(color)) groups.set(color, []);
        groups.get(color).push(particle);
      }
    }
    backdrop.classList.add('is-ready');
    draw();
  }

  function draw() {
    ctx.clearRect(0, 0, width, height);
    ctx.font = `${glyphSize}px "Courier New", monospace`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const [color, group] of groups) {
      ctx.fillStyle = color;
      for (const p of group) ctx.fillText(p.char, p.x, p.y);
    }
  }

  function stop() {
    cancelAnimationFrame(frame); frame = 0; previousTime = 0;
  }
  function wake() {
    quietFrames = 0;
    if (!frame && visible && !document.hidden && !motion.matches) frame = requestAnimationFrame(animate);
  }
  function animate(time) {
    const dt = previousTime ? Math.min((time - previousTime) / 16.667, 2) : 1;
    previousTime = time;
    const reach = Math.min(115, width * .23);
    let speed = 0;
    for (const p of particles) {
      p.vx += (p.homeX - p.x) * .023 * dt;
      p.vy += (p.homeY - p.y) * .023 * dt;
      if (pointer.active) {
        const dx = p.x - pointer.x, dy = p.y - pointer.y;
        const distance = Math.hypot(dx, dy);
        if (distance < reach) {
          const force = (1 - distance / reach) ** 2 * 2.7 * dt;
          p.vx += (distance > .01 ? dx / distance : 1) * force;
          p.vy += (distance > .01 ? dy / distance : 0) * force;
        }
      }
      const damping = Math.pow(.86, dt);
      p.vx *= damping; p.vy *= damping;
      p.x += p.vx * dt; p.y += p.vy * dt;
      speed = Math.max(speed, Math.abs(p.vx), Math.abs(p.vy));
    }
    draw();
    quietFrames = speed < .025 ? quietFrames + 1 : 0;
    if (quietFrames > 12) { stop(); return; }
    frame = requestAnimationFrame(animate);
  }

  function location(event) {
    const bounds = hero.getBoundingClientRect();
    return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
  }
  function ripple(x, y) {
    if (motion.matches) return;
    for (const p of particles) {
      const dx = p.x - x, dy = p.y - y;
      const distance = Math.hypot(dx, dy);
      const force = Math.exp(-distance / 220) * 22;
      p.vx += (distance > .01 ? dx / distance : 1) * force;
      p.vy += (distance > .01 ? dy / distance : 0) * force;
    }
    wake();
  }
  hero.addEventListener('pointermove', event => {
    if (motion.matches || event.pointerType === 'touch') return;
    Object.assign(pointer, location(event), { active: true }); wake();
  });
  const leave = () => { pointer.active = false; wake(); };
  hero.addEventListener('pointerleave', leave);
  hero.addEventListener('pointercancel', leave);
  hero.addEventListener('pointerdown', event => {
    if (event.button !== 0 || event.target.closest('a,button')) return;
    const point = location(event); ripple(point.x, point.y);
  });
  motion.addEventListener('change', () => { stop(); pointer.active = false; buildCloud(); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { pointer.active = false; stop(); } else wake();
  });
  window.addEventListener('blur', leave);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(entries => {
      visible = entries[0].isIntersecting;
      if (!visible) { pointer.active = false; stop(); } else wake();
    }).observe(hero);
  }
  if ('ResizeObserver' in window) {
    new ResizeObserver(() => {
      cancelAnimationFrame(resizeFrame);
      resizeFrame = requestAnimationFrame(() => { stop(); pointer.active = false; buildCloud(); });
    }).observe(hero);
  } else window.addEventListener('resize', () => { stop(); buildCloud(); });
  buildCloud();
})();

// Framework-free adaptations of the interaction ideas in:
// https://bencho.dev/blocks/tilt
// https://www.fancycomponents.dev/docs/components/blocks/float
(() => {
  const section = document.querySelector('.projects');
  if (!section) return;
  const allowed = window.matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
  const stages = [...section.querySelectorAll('.project-stage')];
  const states = stages.map(stage => ({ stage, card: stage.closest('.project'), frame: 0, point: null }));
  const enabled = () => allowed.matches && !document.hidden;
  function reset(state) {
    cancelAnimationFrame(state.frame);
    state.frame = 0; state.point = null;
    state.stage.classList.remove('is-tilting');
    for (const name of ['--tilt-rx','--tilt-ry','--tilt-x','--tilt-y']) state.stage.style.removeProperty(name);
  }
  function sync() {
    section.classList.toggle('motion-active', enabled());
    if (!enabled()) states.forEach(reset);
  }
  states.forEach(state => {
    state.stage.addEventListener('pointermove', event => {
      if (!enabled() || event.pointerType === 'touch') return;
      state.point = { x: event.clientX, y: event.clientY };
      if (state.frame) return;
      state.frame = requestAnimationFrame(() => {
        state.frame = 0;
        if (!enabled() || !state.point) return;
        // Measure the untransformed wrapper so rotation cannot shift its hitbox.
        const bounds = state.stage.getBoundingClientRect();
        if (!bounds.width || !bounds.height) return;
        const x = Math.max(-1, Math.min(1, (state.point.x - bounds.left) / bounds.width * 2 - 1));
        const y = Math.max(-1, Math.min(1, (state.point.y - bounds.top) / bounds.height * 2 - 1));
        state.stage.style.setProperty('--tilt-rx', `${(-y * 10).toFixed(2)}deg`);
        state.stage.style.setProperty('--tilt-ry', `${(x * 10).toFixed(2)}deg`);
        state.stage.style.setProperty('--tilt-x', `${(x + 1) * 50}%`);
        state.stage.style.setProperty('--tilt-y', `${(y + 1) * 50}%`);
        state.stage.classList.add('is-tilting');
      });
    });
    state.stage.addEventListener('pointerleave', () => reset(state));
    state.stage.addEventListener('pointercancel', () => reset(state));
  });
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        entry.target.classList.toggle('is-visible', entry.isIntersecting);
        if (!entry.isIntersecting) {
          const state = states.find(item => item.card === entry.target);
          if (state) reset(state);
        }
      });
    }, { threshold: .05 });
    states.forEach(state => observer.observe(state.card));
  } else states.forEach(state => state.card.classList.add('is-visible'));
  allowed.addEventListener('change', sync);
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('blur', () => states.forEach(reset));
  window.addEventListener('scroll', () => states.forEach(reset), { passive: true });
  sync();
})();

// Arrow buttons for the sideways-scrolling project row.
(() => {
  const row = document.getElementById('work');
  const prev = document.getElementById('projects-prev');
  const next = document.getElementById('projects-next');
  if (!row || !prev || !next) return;
  const step = () => row.firstElementChild.getBoundingClientRect().width + parseFloat(getComputedStyle(row).columnGap);
  const update = () => {
    prev.disabled = row.scrollLeft < 2;
    next.disabled = row.scrollLeft > row.scrollWidth - row.clientWidth - 2;
  };
  prev.addEventListener('click', () => row.scrollBy({ left: -step() }));
  next.addEventListener('click', () => row.scrollBy({ left: step() }));
  row.style.scrollBehavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  row.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);
  update();
})();
