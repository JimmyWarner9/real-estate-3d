import { LISTINGS, PORTFOLIO_TREND, fmtMoney, kpis } from './data.js';

const $ = (s) => document.querySelector(s);

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

/* ---------- KPI tiles with count-up ---------- */
function animateNumber(el, to, fmt, dur = 1200, html = false) {
  const start = performance.now();
  const from = 0;
  const step = (now) => {
    const p = reducedMotion.matches ? 1 : Math.min(1, (now - start) / dur);
    const e = 1 - Math.pow(1 - p, 3);
    const val = fmt(from + (to - from) * e);
    if (html) el.innerHTML = val;
    else el.textContent = val;
    if (p < 1) requestAnimationFrame(step);
  };
  if (reducedMotion.matches) step(start);
  else requestAnimationFrame(step);
}

function buildKpis() {
  const k = kpis(LISTINGS);
  const wrap = $('#kpis');
  wrap.innerHTML = `
    <div class="kpi">
      <div class="k-label">Portfolio value</div>
      <div class="k-value" id="kpiTotal">$0</div>
      <div class="k-sub">Sum of listings</div>
    </div>
    <div class="kpi">
      <div class="k-label">Avg occupancy</div>
      <div class="k-value" id="kpiOcc">0%</div>
      <div class="k-sub">across ${k.count} assets</div>
    </div>
    <div class="kpi">
      <div class="k-label">Avg yield</div>
      <div class="k-value" id="kpiYield">0%</div>
      <div class="k-sub">net of opex</div>
    </div>
    <div class="kpi">
      <div class="k-label">Sq ft managed</div>
      <div class="k-value" id="kpiSqft">0</div>
      <div class="k-sub">${LISTINGS.filter((l) => l.status === 'For Sale').length} for sale</div>
    </div>`;

  const sqft = LISTINGS.reduce((s, l) => s + l.sqft, 0);
  animateNumber($('#kpiTotal'), k.total / 1e6, (v) => `$${v.toFixed(1)}<small>M</small>`, 1200, true);
  animateNumber($('#kpiOcc'), k.occ, (v) => `${v.toFixed(0)}%`);
  animateNumber($('#kpiYield'), k.yld, (v) => `${v.toFixed(1)}%`);
  animateNumber($('#kpiSqft'), sqft / 1000, (v) => `${v.toFixed(1)}K`);

  const first = PORTFOLIO_TREND[0];
  const last = PORTFOLIO_TREND[PORTFOLIO_TREND.length - 1];
  const change = first > 0 ? (last / first - 1) * 100 : NaN;
  $('#trendDelta').textContent = Number.isFinite(change)
    ? (change > 0 ? '+' : '') + change.toFixed(1) + '%' : '—';
}

/* ---------- trend sparkline ---------- */
function drawTrend() {
  const c = $('#trendChart');
  if (!c) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rect = c.getBoundingClientRect();
  const w = Math.max(80, Math.round(rect.width || 260));
  const h = 72;
  c.width = w * dpr;
  c.height = h * dpr;
  c.style.height = h + 'px';

  c.setAttribute('aria-label', 'Sample portfolio values in millions of dollars, oldest first: ' +
    PORTFOLIO_TREND.join(', '));
  const ctx = c.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const data = PORTFOLIO_TREND;
  const min = Math.min(...data) * 0.96;
  const max = Math.max(...data) * 1.03;
  const pad = 6;
  const px = (i) => pad + (i / (data.length - 1)) * (w - pad * 2);
  const py = (v) => h - pad - ((v - min) / (max - min)) * (h - pad * 2);

  // grid
  ctx.strokeStyle = 'rgba(120,165,215,0.09)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 3; i++) {
    const y = pad + (i / 2) * (h - pad * 2);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // area fill
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, 'rgba(76,201,240,0.35)');
  grad.addColorStop(1, 'rgba(76,201,240,0.01)');
  ctx.beginPath();
  ctx.moveTo(px(0), h);
  data.forEach((v, i) => ctx.lineTo(px(i), py(v)));
  ctx.lineTo(px(data.length - 1), h);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  // line
  ctx.beginPath();
  data.forEach((v, i) => (i === 0 ? ctx.moveTo(px(i), py(v)) : ctx.lineTo(px(i), py(v))));
  ctx.strokeStyle = '#7bdff2';
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.shadowColor = 'rgba(76,201,240,0.7)';
  ctx.shadowBlur = 10;
  ctx.stroke();
  ctx.shadowBlur = 0;

  // head marker
  const hx = px(data.length - 1);
  const hy = py(data[data.length - 1]);
  ctx.beginPath();
  ctx.arc(hx, hy, 7, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(123,223,242,0.18)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(hx, hy, 3, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  // CSS reveal (compositor-driven, never stalls under heavy WebGL load)
  c.style.transition = 'none';
  if (reducedMotion.matches) {
    c.style.clipPath = 'none';
    return;
  }
  c.style.clipPath = 'inset(0 100% 0 0)';
  void c.offsetWidth;
  c.style.transition = 'clip-path 1.1s cubic-bezier(0.16, 1, 0.3, 1)';
  requestAnimationFrame(() => {
    c.style.clipPath = 'inset(0 0 0 0)';
  });
}

/* ---------- listings ---------- */
function buildList(onPick) {
  const picker = document.createElement('select');
  picker.id = 'propertyPicker';
  picker.setAttribute('aria-label', 'Choose a property');
  picker.add(new Option('Choose a property', ''));
  picker.options[0].disabled = true;
  for (const listing of LISTINGS) picker.add(new Option(listing.name, listing.id));
  picker.addEventListener('change', () => onPick(picker.value));
  $('#detailPanel').prepend(picker);
  const wrap = $('#listingList');
  wrap.innerHTML = '';
  $('#listCount').textContent = LISTINGS.length;

  LISTINGS.forEach((l) => {
    const btn = document.createElement('button');
    btn.className = 'listing';
    btn.dataset.id = l.id;
    btn.setAttribute('aria-pressed', 'false');
    btn.innerHTML = `
      <i class="swatch" style="background:${l.accent};color:${l.accent}"></i>
      <div class="l-body">
        <div class="l-name">${l.name}</div>
        <div class="l-sub">${l.type} · ${l.sqft.toLocaleString()} sqft</div>
      </div>
      <div class="l-price">${fmtMoney(l.price, true)}<small>${l.status}</small></div>`;
    btn.addEventListener('click', () => onPick(l.id));
    wrap.appendChild(btn);
  });
}

function highlight(id) {
  const picker = $('#propertyPicker');
  if (picker) picker.value = id ?? '';
  document.querySelectorAll('.listing').forEach((el) => {
    el.classList.toggle('active', el.dataset.id === id);
    el.setAttribute('aria-pressed', String(el.dataset.id === id));
  });
}

/* ---------- detail panel ---------- */
function showDetail(l) {
  const empty = $('#detailEmpty');
  const body = $('#detailBody');

  if (!l) {
    empty.hidden = false;
    body.hidden = true;
    highlight(null);
    return;
  }
  empty.hidden = true;
  body.hidden = false;
  highlight(l.id);

  $('#dName').textContent = l.name;
  $('#dAddr').textContent = l.address;
  $('#dPrice').textContent = fmtMoney(l.price);
  $('#dYield').textContent = l.yieldPct + '%';
  $('#dStatus').textContent = l.status;
  $('#dDot').style.color = l.accent;
  $('#dDot').style.background = l.accent;
  $('#dStatus').style.color = l.accent;
  $('#dStatus').style.borderColor = l.accent + '55';
  $('#dStatus').style.background = l.accent + '22';

  $('#dSpecs').innerHTML = [
    ['Type', l.type],
    ['Floor area', l.sqft.toLocaleString() + ' sqft'],
    ['Floors', l.floors],
    ['Built', l.year],
    [l.type === 'Office' || l.type === 'Retail' || l.type === 'Industrial' ? 'Units' : 'Bedrooms', l.beds || '—'],
    ['Price / sqft', '$' + Math.round(l.price / l.sqft)],
  ]
    .map(([k, v]) => `<div class="spec"><span>${k}</span><b>${v}</b></div>`)
    .join('');

  $('#dOccVal').textContent = l.occupancy + '%';
  $('#dOccBar').style.width = l.occupancy + '%';

  $('#dRentNow').textContent = '$' + l.rent[l.rent.length - 1] + '/sqft';

  const bars = $('#dBars');
  bars.replaceChildren();
  bars.setAttribute('role', 'img');
  const rents = l.rent.map(value => '$' + value).join(', ');
  bars.setAttribute('aria-label', `Monthly rent per square foot, oldest to newest: ${rents}`);
  const max = Math.max(...l.rent);
  l.rent.forEach((v, i) => {
    const b = document.createElement('i');
    b.style.setProperty('--rent-height', Math.max(12, (v / max) * 100) + '%');
    b.style.setProperty('--rent-delay', (60 + i * 50) + 'ms');
    bars.appendChild(b);
  });
}

/* ---------- toast ---------- */
let toastTimer;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

export { buildKpis, drawTrend, buildList, showDetail, highlight, toast };
