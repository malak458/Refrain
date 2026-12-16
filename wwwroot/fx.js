document.documentElement.classList.add('js');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Barre de progression + ombre de l'en-tête
const bar = document.createElement('div'); bar.className = 'progress'; bar.setAttribute('aria-hidden', 'true');
document.body.prepend(bar);
const head = document.querySelector('header.top');
function onScroll() {
  const h = document.documentElement;
  bar.style.transform = `scaleX(${h.scrollTop / ((h.scrollHeight - h.clientHeight) || 1)})`;
  head && head.classList.toggle('scrolled', h.scrollTop > 8);
}
addEventListener('scroll', onScroll, { passive: true }); onScroll();

// Apparition au défilement
const io = new IntersectionObserver(es => es.forEach(e => {
  if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
}), { threshold: .12 });
window.reveal = (root = document) =>
  root.querySelectorAll('.rv:not(.in)').forEach(el => reduce ? el.classList.add('in') : io.observe(el));

// Inclinaison 3D de la feuille de paroles (à rappeler après chaque affichage de l'accueil)
window.initTilt = () => {
  const sheet = document.querySelector('.sheet');
  if (!sheet || reduce || !matchMedia('(pointer:fine)').matches) return;
  const zone = sheet.closest('.hero'), clamp = v => Math.max(-1, Math.min(1, v));
  zone.addEventListener('pointermove', e => {
    const r = sheet.getBoundingClientRect();
    sheet.style.setProperty('--ry', (clamp((e.clientX - r.left - r.width / 2) / r.width) * 8).toFixed(2) + 'deg');
    sheet.style.setProperty('--rx', (clamp(-(e.clientY - r.top - r.height / 2) / r.height) * 8).toFixed(2) + 'deg');
  });
  zone.addEventListener('pointerleave', () => { sheet.style.setProperty('--rx', '0deg'); sheet.style.setProperty('--ry', '0deg'); });
};

// Notifications
const toasts = document.createElement('div'); toasts.id = 'toasts'; toasts.setAttribute('aria-live', 'polite');
document.body.append(toasts);
window.toast = (text, error = false) => {
  const t = document.createElement('div'); t.className = 'toast' + (error ? ' err' : ''); t.textContent = text;
  toasts.append(t); setTimeout(() => t.remove(), 4200);
};

// Confettis à l'ajout d'un mot
window.burst = (x, y) => {
  if (reduce) return;
  const cols = ['#FFD93D', '#5B3FD0', '#241B4B', '#FFFFFF'];
  for (let i = 0; i < 22; i++) {
    const p = document.createElement('i'), a = Math.random() * Math.PI * 2, d = 60 + Math.random() * 110;
    p.className = 'confetti';
    p.style.cssText = `left:${x}px;top:${y}px;background:${cols[i % 4]};--dx:${(Math.cos(a) * d).toFixed(0)}px;--dy:${(Math.sin(a) * d - 60).toFixed(0)}px;--r:${(Math.random() * 720 - 360).toFixed(0)}deg`;
    document.body.append(p); setTimeout(() => p.remove(), 1000);
  }
};
