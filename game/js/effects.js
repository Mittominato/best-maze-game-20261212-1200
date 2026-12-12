// Particles, floating score text, and screen shake.
//
// Purely cosmetic, but they sell every pickup and hit: gem sparkles, portal
// motes drifting up the beacon, dash afterimages, sentinel-touch bursts.
// Positions are in cell units so effects live in the same world as the maze.

export function makeEffects() {
  return {
    particles: [], // {x, y, vx, vy, life, maxLife, size, colour, gravity}
    floaters: [], // {x, y, text, life, maxLife, colour}
    shake: 0, // seconds of shake left
    shakePower: 0,
    flash: 0, // red vignette flash after a hit, 0..1
    banner: null, // {title, sub, life, maxLife} centre-screen announcement
  };
}

const MAX_PARTICLES = 900; // hard cap: effects must never cost frame time

export function burst(fx, x, y, count, colour, speed = 2.2, life = 0.7, size = 0.09) {
  if (fx.particles.length > MAX_PARTICLES) return;
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const v = speed * (0.35 + Math.random() * 0.85);
    fx.particles.push({
      x, y,
      vx: Math.cos(angle) * v,
      vy: Math.sin(angle) * v - 0.6,
      life: life * (0.6 + Math.random() * 0.7),
      maxLife: life,
      size: size * (0.6 + Math.random() * 0.9),
      colour,
      gravity: 2.4,
    });
  }
}

// Slow motes rising in a column — the exit portal's beacon, shrine glow.
export function motes(fx, x, y, count, colour) {
  if (fx.particles.length > MAX_PARTICLES) return;
  for (let i = 0; i < count; i++) {
    fx.particles.push({
      x: x + (Math.random() - 0.5) * 0.8,
      y: y + (Math.random() - 0.5) * 0.4,
      vx: (Math.random() - 0.5) * 0.25,
      vy: -(0.7 + Math.random() * 0.9),
      life: 1.4 + Math.random(),
      maxLife: 2.2,
      size: 0.05 + Math.random() * 0.06,
      colour,
      gravity: -0.15,
    });
  }
}

// Lantern embers trailing the player while dashing.
export function dashTrail(fx, x, y) {
  fx.particles.push({
    x: x + (Math.random() - 0.5) * 0.3,
    y: y + (Math.random() - 0.5) * 0.3,
    vx: (Math.random() - 0.5) * 0.4,
    vy: (Math.random() - 0.5) * 0.4,
    life: 0.38,
    maxLife: 0.38,
    size: 0.13,
    colour: '#ffc65c',
    gravity: 0,
  });
}

export function floater(fx, x, y, text, colour = '#eaf7ff') {
  fx.floaters.push({ x, y, text, life: 1.25, maxLife: 1.25, colour });
}

export function showBanner(fx, title, sub = '') {
  fx.banner = { title, sub, life: 2.6, maxLife: 2.6 };
}

export function addShake(fx, power, seconds) {
  fx.shake = Math.max(fx.shake, seconds);
  fx.shakePower = Math.max(fx.shakePower, power);
}

export function updateEffects(fx, dt) {
  for (const p of fx.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += p.gravity * dt;
    p.vx *= 1 - 1.6 * dt; // drag, so bursts settle instead of flying off
  }
  fx.particles = fx.particles.filter((p) => p.life > 0);

  for (const f of fx.floaters) {
    f.life -= dt;
    f.y -= 0.85 * dt;
  }
  fx.floaters = fx.floaters.filter((f) => f.life > 0);

  if (fx.shake > 0) {
    fx.shake -= dt;
    if (fx.shake <= 0) fx.shakePower = 0;
  }
  fx.flash = Math.max(0, fx.flash - dt * 1.8);
  if (fx.banner) {
    fx.banner.life -= dt;
    if (fx.banner.life <= 0) fx.banner = null;
  }
}

// Current shake offset in pixels, for the renderer to apply to the camera.
export function shakeOffset(fx, time) {
  if (fx.shake <= 0) return [0, 0];
  const p = fx.shakePower;
  return [
    Math.sin(time * 91.7) * p,
    Math.cos(time * 113.3) * p * 0.8,
  ];
}
