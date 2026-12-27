'use strict';
const $ = id => document.getElementById(id);
const cams = window.CAMERAS, D = Math.PI / 180;
const status = {};           // yt -> 'live' | 'off' (this visit only, so a fixed stream comes back)
let current = null, filter = 'All', player = null, ready = null, timer = 0;

const clock = c => {                       // both countries are UTC+2
  const t = new Date(Date.now() + 2 * 36e5);
  return t.toISOString().slice(11, 16);
};
const label = s => s === 'live' ? ['live', 'Live'] : s === 'off' ? ['off', 'Not working'] : ['', 'Not checked'];

/* ---------- list ---------- */
function card(c) {
  const li = document.createElement('li'), [cls, text] = label(status[c.yt]);
  li.innerHTML = `<button class="card" aria-pressed="${current === c}">
    <img loading="lazy" alt="" onerror="this.style.visibility='hidden'" src="https://i.ytimg.com/vi/${c.yt}/hqdefault.jpg">
    <div><strong></strong><small></small><div class="row"><small>${clock(c)}</small><span class="tag ${cls}">${text}</span></div></div></button>`;
  li.querySelector('strong').textContent = c.name;
  li.querySelector('small').textContent = `${c.place}, ${c.country}`;
  li.querySelector('button').onclick = () => { open(c); $('title').scrollIntoView({block: 'nearest', behavior: 'smooth'}); };
  return li;
}
function render() {
  const shown = cams.filter(c => filter === 'All' || c.country === filter);
  $('list').replaceChildren(...shown.filter(c => status[c.yt] !== 'off').map(card));
  const dead = shown.filter(c => status[c.yt] === 'off');
  $('resting').hidden = !dead.length;
  $('resting').querySelector('summary').textContent = `Not working right now (${dead.length})`;
  $('dead').replaceChildren(...dead.map(card));
  $('filters').replaceChildren(...['All', ...new Set(cams.map(c => c.country))].map(n => {
    const b = document.createElement('button');
    b.textContent = n; b.setAttribute('aria-pressed', n === filter);
    b.onclick = () => { filter = n; render(); };
    return b;
  }));
}

/* ---------- player ---------- */
function loadApi() {
  return ready || (ready = new Promise((ok, fail) => {
    window.onYouTubeIframeAPIReady = ok;
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => { ready = null; s.remove(); fail(); };
    document.head.append(s);
  }));
}
function setState(cls, text) { $('state').className = 'tag ' + cls; $('state').textContent = text; }
function mark(c, s) {
  status[c.yt] = s; render();
  if (c === current) setState(...label(s));
}
async function open(c) {
  current = c;
  clearTimeout(timer);
  $('title').textContent = c.name;
  $('sub').textContent = `${c.place}, ${c.country} · ${clock(c)} · ${c.by}`;
  $('source').href = 'https://www.youtube.com/watch?v=' + c.yt; $('source').hidden = false;
  $('idle').hidden = true;
  setState('wait', 'Connecting');
  target = {lon: c.lon, lat: c.lat};
  render();
  try { await loadApi(); }
  catch { $('idle').hidden = false; $('idle').textContent = 'Cannot reach YouTube. Check your connection.'; setState('', ''); return; }
  if (current !== c) return;
  if (player) player.destroy();
  player = null;
  const box = document.createElement('div');
  $('player').replaceChildren(box);
  player = new YT.Player(box, {
    videoId: c.yt,
    playerVars: {autoplay: 1, mute: 1, playsinline: 1, rel: 0},
    events: {
      onError: () => { if (current === c) { clearTimeout(timer); mark(c, 'off'); } },
      onStateChange: e => {
        if (current !== c || e.data !== YT.PlayerState.PLAYING) return;
        clearTimeout(timer);
        const info = e.target.getVideoData();       // a finished stream replays as a recording
        mark(c, info && info.isLive === false ? 'off' : 'live');
      }
    }
  });
  timer = setTimeout(() => { if (current === c && !status[c.yt]) setState('wait', 'Slow. Press play'); }, 12000);
}
$('next').onclick = () => {
  const pool = cams.filter(c => status[c.yt] !== 'off' && (filter === 'All' || c.country === filter));
  if (pool.length) open(pool[(pool.indexOf(current) + 1) % pool.length]);
};

/* ---------- pixel globe ---------- */
const cv = $('globe'), g = cv.getContext('2d');
let lon0 = 24, lat0 = -22, target = null, drag = null, moved = 0, spots = [];
function sun() {                              // point on Earth with the sun overhead (within about 1 degree)
  const now = new Date(), day = (now - Date.UTC(now.getUTCFullYear(), 0, 0)) / 864e5;
  const hours = now.getUTCHours() + now.getUTCMinutes() / 60;
  return {lat: -23.44 * Math.cos(2 * Math.PI * (day + 10) / 365), lon: (12 - hours) * 15};
}
function project(lon, lat, r, mid) {
  const l = (lon - lon0) * D, p = lat * D, p0 = lat0 * D;
  const z = Math.sin(p0) * Math.sin(p) + Math.cos(p0) * Math.cos(p) * Math.cos(l);
  return [mid + r * Math.cos(p) * Math.sin(l), mid - r * (Math.cos(p0) * Math.sin(p) - Math.sin(p0) * Math.cos(p) * Math.cos(l)), z];
}
function draw(t) {
  const size = Math.round(cv.clientWidth * devicePixelRatio);
  if (cv.width !== size) cv.width = cv.height = size;
  const mid = size / 2, r = mid * .94, s = sun();
  if (target && !drag) {
    const dl = ((target.lon - lon0 + 540) % 360) - 180;
    lon0 += dl * .08; lat0 += (target.lat - lat0) * .08;
    if (Math.abs(dl) < .2) target = null;
  }
  g.clearRect(0, 0, size, size);
  g.fillStyle = '#0a0f1a'; g.beginPath(); g.arc(mid, mid, r, 0, 7); g.fill();
  g.strokeStyle = '#1e2535'; g.stroke();
  const px = Math.max(2, size / 190), sl = s.lat * D;
  for (let i = 0; i < LAND.length; i += 2) {
    const [x, y, z] = project(LAND[i], LAND[i + 1], r, mid);
    if (z <= 0) continue;
    const p = LAND[i + 1] * D;
    const lit = Math.sin(p) * Math.sin(sl) + Math.cos(p) * Math.cos(sl) * Math.cos((LAND[i] - s.lon) * D);
    g.globalAlpha = .35 + .65 * z;
    g.fillStyle = lit > 0 ? '#8fa6cf' : '#4b5d85';
    g.fillRect(x - px / 2, y - px / 2, px, px);
  }
  g.globalAlpha = 1;
  spots = [];
  for (const c of cams) {
    const [x, y, z] = project(c.lon, c.lat, r, mid);
    if (z <= 0) continue;
    const on = c === current, q = px * (on ? 3 : 2);
    g.fillStyle = status[c.yt] === 'off' ? '#ff6b7a' : status[c.yt] === 'live' ? '#20e0b0' : '#ffb84d';
    g.fillRect(x - q / 2, y - q / 2, q, q);
    if (on) {
      const k = matchMedia('(prefers-reduced-motion:reduce)').matches ? 1.8 : 1.4 + (t % 1600) / 900;
      g.strokeStyle = g.fillStyle; g.lineWidth = devicePixelRatio;
      g.strokeRect(x - q * k / 2, y - q * k / 2, q * k, q * k);
    }
    spots.push({c, x, y});
  }
  requestAnimationFrame(draw);
}
cv.onpointerdown = e => { drag = [e.clientX, e.clientY]; moved = 0; target = null; cv.setPointerCapture(e.pointerId); };
cv.onpointermove = e => {
  if (!drag) return;
  const dx = e.clientX - drag[0], dy = e.clientY - drag[1];
  moved += Math.abs(dx) + Math.abs(dy);
  lon0 -= dx * .3; lat0 = Math.max(-75, Math.min(75, lat0 + dy * .3));
  drag = [e.clientX, e.clientY];
};
cv.onpointercancel = () => { drag = null; };
cv.onpointerup = e => {
  drag = null;
  if (moved > 8) return;
  const b = cv.getBoundingClientRect(), k = cv.width / b.width;
  const x = (e.clientX - b.left) * k, y = (e.clientY - b.top) * k;
  const hit = spots.map(s => [Math.hypot(s.x - x, s.y - y), s.c]).sort((a, z) => a[0] - z[0])[0];
  if (hit && hit[0] < 22 * k) open(hit[1]);
};

render();
requestAnimationFrame(draw);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
