import './style.css';
import { CityScene } from './scene.js';
import { LISTINGS } from './data.js';
import { buildKpis, drawTrend, buildList, showDetail, toast } from './ui.js';

let scene;
try {
  scene = new CityScene(document.getElementById('scene'), showDetail);
} catch (error) {
  console.warn('3D view unavailable', error);
  document.getElementById('scene').replaceChildren();
  document.querySelectorAll('#timeToggle button, #rotateBtn, #resetBtn, #tourBtn')
    .forEach(button => { button.disabled = true; });
  document.querySelector('.hints').textContent = '3D unavailable. Choose a property from the list.';
}

function selectListing(id) {
  if (scene) scene.select(id);
  else showDetail(LISTINGS.find(listing => listing.id === id));
}

/* ---------- panels ---------- */
buildKpis();
buildList(selectListing);
setTimeout(drawTrend, 250);

/* ---------- time of day ---------- */
const timeToggle = document.getElementById('timeToggle');
function markTime(active) {
  timeToggle.querySelectorAll('.chip').forEach(chip => {
    chip.classList.toggle('active', chip === active);
    chip.setAttribute('aria-pressed', String(chip === active));
  });
}
markTime(timeToggle.querySelector('.active'));
timeToggle.addEventListener('click', (e) => {
  const btn = e.target.closest('.chip');
  if (!btn) return;
  markTime(btn);
  const night = Number(btn.dataset.time);
  scene.setNight(night);
  toast(night ? 'Night mode — window lights on' : 'Daylight mode');
});

/* ---------- toolbar ---------- */
const rotateBtn = document.getElementById('rotateBtn');
const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
let autoRotate;
function setOrbit(enabled) {
  autoRotate = Boolean(scene && enabled);
  rotateBtn.setAttribute('aria-pressed', String(autoRotate));
  scene?.setAutoRotate(autoRotate);
}
setOrbit(!motion.matches);
motion.addEventListener('change', event => {
  if (event.matches) setOrbit(false);
});
rotateBtn.addEventListener('click', () => {
  setOrbit(!autoRotate);
  toast(autoRotate ? 'Auto-orbit enabled' : 'Auto-orbit paused');
});

document.getElementById('resetBtn').addEventListener('click', () => {
  scene.resetView();
  showDetail(null);
  toast('View reset');
});

/* ---------- detail actions ---------- */
document.getElementById('tourBtn').addEventListener('click', () => {
  const active = document.querySelector('.listing.active');
  if (active) scene.select(active.dataset.id);
});

document.getElementById('tourSchedule').addEventListener('click', async () => {
  const name = document.getElementById('dName').textContent;
  const address = document.getElementById('dAddr').textContent;
  const draft = 'I would like to tour ' + name + ' at ' + address +
    '. Could you share the available dates and times?';
  try {
    await navigator.clipboard.writeText(draft);
    toast('Draft copied. Paste it into a message to request a tour.');
  } catch {
    window.prompt('Copy this draft to send a tour request:', draft);
  }
});

/* ---------- keyboard shortcuts ---------- */
window.addEventListener('keydown', (e) => {
  if (!scene || e.defaultPrevented || e.repeat || e.isComposing ||
      e.ctrlKey || e.altKey || e.metaKey || e.target?.isContentEditable ||
      e.target?.closest?.('input, textarea, select')) return;
  if (e.key === 'n' || e.key === 'N') {
    const next = document.querySelector('.chip[data-time="1"]');
    const isNight = next.classList.contains('active');
    document.querySelector(`.chip[data-time="${isNight ? 0 : 1}"]`).click();
  }
  if (e.key === 'r' || e.key === 'R') document.getElementById('resetBtn').click();
});

/* ---------- select first asset after intro ---------- */
setTimeout(() => {
  if (LISTINGS.length && !document.querySelector('.listing.active')) {
    selectListing(LISTINGS[0].id);
  }
  document.getElementById('loader').classList.add('hide');
}, scene ? 1900 : 0);

/* redraw sparkline on resize */
let rt;
window.addEventListener('resize', () => {
  clearTimeout(rt);
  rt = setTimeout(drawTrend, 200);
});
