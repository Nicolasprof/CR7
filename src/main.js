// Sniper: Population Zero PRO - Vite main.js
// Focado em visual tipo Battlefield Heroes, com bonecos 2.5D e HUD profissional.

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// HUD elements
const mainMenu = document.getElementById('main-menu');
const btnStart = document.getElementById('btn-start');
const fileInput = document.getElementById('file-input');

const scoreEl = document.getElementById('score');
const zoomEl = document.getElementById('zoom-val');
const ammoBar = document.getElementById('ammo-bar');
const reloadWarn = document.getElementById('reload-warning');
const msgArea = document.getElementById('message-area');
const toastyGuy = document.getElementById('toasty-guy');
const popBar = document.getElementById('population-bar');
const popLabel = document.getElementById('pop-label');

const btnSave = document.getElementById('btn-save');
const btnMenu = document.getElementById('btn-menu');
const jsonInput = document.getElementById('json-input-game');

const heatmapCanvas = document.getElementById('heatmapCanvas');
const heatmapCtx = heatmapCanvas.getContext('2d');

// World config
let width = window.innerWidth;
let height = window.innerHeight;
canvas.width = width;
canvas.height = height;

heatmapCanvas.width = 140;
heatmapCanvas.height = 96;

let worldWidth = 3000;
const worldHeight = 2300;
const WALK_MIN_Y = 1350;
const WALK_MAX_Y = 1700;

// Camera / scope
let cameraX = worldWidth / 2;
let cameraY = WALK_MIN_Y + 200;
let zoom = 2.0;
const ZOOM_MIN = 1.6;
const ZOOM_MAX = 10;
let globalScale = 0.45;

let mouseX = width / 2;
let mouseY = height / 2;
let recoil = 0;
let isScopeActive = false;
let isPaused = true;

// Game state
let targets = [];
let particles = [];
let pdfNames = [];
let score = 0;
let ammo = 5;
let isReloading = false;
let panicMode = false;
let panicTimer = 0;

// Visual tables
const HAIR_COLORS = ['#2d210f', '#3e2723', '#fdd835', '#f57c00', '#6a1b9a', '#1565c0'];
const JACKET_COLORS = ['#eceff1', '#455a64', '#1e293b', '#bf360c', '#1565c0'];
const PANTS_COLORS = ['#37474f', '#263238', '#5d4037'];
const SKIN_TONES = ['#ffdbac', '#f1c27d', '#e0ac69', '#c68642'];

// Utility
function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}


// Converte coordenadas de tela (mira) em coordenadas de mundo quando o scope está ativo
function screenToWorldScoped(screenX, screenY) {
  const cx = width / 2;
  const cy = height / 2;

  // Inverso da transformação usada em drawScopeView:
  // sx = (wx - cameraX) * zoom + cx
  // sy = (wy - cameraY) * zoom + (cy - recoil)
  const worldX = (screenX - cx) / zoom + cameraX;
  const worldY = (screenY - (cy - recoil)) / zoom + cameraY;

  return { x: worldX, y: worldY };
}

// --- Target class (civis estilo Battlefield Heroes) ---
class Target {
  constructor(name, isFemale, savedData = null) {
    if (savedData) {
      this.name = savedData.name;
      this.isFemale = savedData.isFemale;
      this.x = savedData.x;
      this.y = savedData.y;
      this.colors = savedData.colors;
      this.active = savedData.active;
    } else {
      this.name = name;
      this.isFemale = isFemale;
      this.x = Math.random() * (worldWidth - 300) + 150;
      this.y = Math.random() * (WALK_MAX_Y - WALK_MIN_Y) + WALK_MIN_Y;
      this.colors = {
        hair: HAIR_COLORS[Math.floor(Math.random() * HAIR_COLORS.length)],
        jacket: JACKET_COLORS[Math.floor(Math.random() * JACKET_COLORS.length)],
        pants: PANTS_COLORS[Math.floor(Math.random() * PANTS_COLORS.length)],
        skin: SKIN_TONES[Math.floor(Math.random() * SKIN_TONES.length)],
        accent: `hsl(${Math.random() * 360}, 80%, 55%)`
      };
      this.active = true;
    }

    this.baseSpeed = 1.8 + Math.random() * 1.7;
    this.destX = this.x;
    this.destY = this.y;
    this.pickNewDestination();

    this.anim = Math.random() * 100;
    this.facing = 'front';
  }

  pickNewDestination() {
    const margin = 180;
    this.destX = Math.random() * (worldWidth - margin * 2) + margin;
    this.destY = Math.random() * (WALK_MAX_Y - WALK_MIN_Y) + WALK_MIN_Y;
  }

  update(dt) {
    if (!this.active) return;

    let speed = this.baseSpeed;
    if (panicMode) {
      speed *= 3.5;
      if (Math.random() < 0.15) this.pickNewDestination();
    }

    const dx = this.destX - this.x;
    const dy = this.destY - this.y;
    const dist = Math.hypot(dx, dy);

    if (Math.abs(dx) > Math.abs(dy)) {
      this.facing = dx > 0 ? 'right' : 'left';
    } else {
      this.facing = dy > 0 ? 'front' : 'back';
    }

    if (dist < 20) {
      this.pickNewDestination();
    } else if (dist > 0.1) {
      this.x += (dx / dist) * speed;
      this.y += (dy / dist) * speed;
    }

    // Keep inside world
    const border = 140;
    if (this.x < border) this.x = border;
    if (this.x > worldWidth - border) this.x = worldWidth - border;
    if (this.y < WALK_MIN_Y) this.y = WALK_MIN_Y;
    if (this.y > WALK_MAX_Y) this.y = WALK_MAX_Y;

    this.anim += dt * speed * 4;
  }

  draw(ctx) {
    if (!this.active) return;

    const depthFactor = (this.y - WALK_MIN_Y) / (WALK_MAX_Y - WALK_MIN_Y + 300);
    const scale = 0.55 + depthFactor * 0.6;

    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.scale(scale, scale);

    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 26, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    const walk = Math.sin(this.anim);
    const walk2 = Math.cos(this.anim);

    const isSide = this.facing === 'left' || this.facing === 'right';
    const isBack = this.facing === 'back';

    if (this.facing === 'left') ctx.scale(-1, 1);

    ctx.translate(0, -8 * Math.abs(walk));

    // Legs
    ctx.lineCap = 'round';
    ctx.lineWidth = 11;
    ctx.strokeStyle = this.colors.pants;
    let lX = isSide ? walk * 20 : -9;
    let rX = isSide ? -walk * 20 : 9;
    let lY = isSide ? walk2 * 4 : 0;
    let rY = isSide ? -walk2 * 4 : 0;

    ctx.beginPath();
    ctx.moveTo(isSide ? 0 : -9, -42);
    ctx.lineTo(lX, lY);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(isSide ? 0 : 9, -42);
    ctx.lineTo(rX, rY);
    ctx.stroke();

    // Boots
    ctx.fillStyle = '#111';
    ctx.beginPath();
    ctx.ellipse(lX, lY + 4, 8, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(rX, rY + 4, 8, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Torso (pseudo-3D jacket)
    const torsoTop = -96;
    const torsoBottom = -40;
    const torsoWidth = 40;

    const jacketGradient = ctx.createLinearGradient(-torsoWidth, torsoTop, torsoWidth, torsoBottom);
    jacketGradient.addColorStop(0, shadeColor(this.colors.jacket, -12));
    jacketGradient.addColorStop(0.5, this.colors.jacket);
    jacketGradient.addColorStop(1, shadeColor(this.colors.jacket, 10));
    ctx.fillStyle = jacketGradient;

    ctx.beginPath();
    ctx.moveTo(-torsoWidth, torsoTop);
    ctx.lineTo(torsoWidth, torsoTop);
    ctx.bezierCurveTo(torsoWidth + 10, torsoTop + 26, torsoWidth + 6, torsoBottom, torsoWidth - 4, torsoBottom + 6);
    ctx.lineTo(-torsoWidth + 4, torsoBottom + 6);
    ctx.bezierCurveTo(-torsoWidth - 6, torsoBottom, -torsoWidth - 10, torsoTop + 26, -torsoWidth, torsoTop);
    ctx.closePath();
    ctx.fill();

    // Strap / armor plate
    if (!isBack) {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(-6, torsoTop, 12, torsoBottom - torsoTop + 4);

      ctx.fillStyle = this.colors.accent;
      ctx.fillRect(-20, torsoTop + 12, 40, 10);
    }

    // Arms
    ctx.lineWidth = 9;
    const armSwing = Math.cos(this.anim) * 18;

    if (isSide) {
      ctx.strokeStyle = this.colors.jacket;
      ctx.beginPath();
      ctx.moveTo(0, torsoTop + 8);
      ctx.lineTo(armSwing * 0.9, -52);
      ctx.stroke();

      ctx.strokeStyle = this.colors.skin;
      ctx.beginPath();
      ctx.moveTo(armSwing * 0.9, -52);
      ctx.lineTo(armSwing * 0.9 + 4, -44);
      ctx.stroke();
    } else {
      ctx.strokeStyle = this.colors.jacket;
      ctx.beginPath();
      ctx.moveTo(-torsoWidth + 3, torsoTop + 6);
      ctx.lineTo(-torsoWidth - 6, -54 + armSwing * 0.4);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(torsoWidth - 3, torsoTop + 6);
      ctx.lineTo(torsoWidth + 6, -54 - armSwing * 0.4);
      ctx.stroke();

      ctx.strokeStyle = this.colors.skin;
      ctx.beginPath();
      ctx.moveTo(-torsoWidth - 6, -54 + armSwing * 0.4);
      ctx.lineTo(-torsoWidth - 2, -46 + armSwing * 0.4);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(torsoWidth + 6, -54 - armSwing * 0.4);
      ctx.lineTo(torsoWidth + 2, -46 - armSwing * 0.4);
      ctx.stroke();
    }

    // Head
    ctx.fillStyle = this.colors.skin;
    ctx.beginPath();
    ctx.ellipse(0, -112, 16, 18, 0, 0, Math.PI * 2);
    ctx.fill();

    // Face
    if (!isBack) {
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.ellipse(-5, -115, 3.4, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(5, -115, 3.4, 4, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#111';
      ctx.beginPath();
      ctx.ellipse(-5, -115, 1.7, 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(5, -115, 1.7, 2, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#d84315';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, -108, 4.5, 0, Math.PI, false);
      ctx.stroke();
    }

    // Helmet / hair
    const hairGrad = ctx.createLinearGradient(-18, -125, 18, -100);
    hairGrad.addColorStop(0, shadeColor(this.colors.hair, -18));
    hairGrad.addColorStop(0.5, this.colors.hair);
    hairGrad.addColorStop(1, shadeColor(this.colors.hair, 12));
    ctx.fillStyle = hairGrad;

    ctx.beginPath();
    ctx.ellipse(0, -122, 20, 14, 0, Math.PI, 0);
    ctx.lineTo(20, -112);
    ctx.quadraticCurveTo(0, -100, -20, -112);
    ctx.closePath();
    ctx.fill();

    // Name plate
    const name = this.name.replace(/\.pdf$/i, '');
    const label = name.length > 22 ? name.slice(0, 20) + '…' : name;
    ctx.font = 'bold 16px system-ui, sans-serif';
    const textWidth = ctx.measureText(label).width + 16;

    const bubbleGrad = ctx.createLinearGradient(-textWidth / 2, -146, textWidth / 2, -126);
    bubbleGrad.addColorStop(0, 'rgba(0,0,0,0.78)');
    bubbleGrad.addColorStop(1, 'rgba(10,25,41,0.9)');
    ctx.fillStyle = bubbleGrad;
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;

    const bubbleY = -146;
    const bubbleH = 22;
    const r = 9;

    roundRectPath(ctx, -textWidth / 2, bubbleY, textWidth, bubbleH, r);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#e3f2fd';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, bubbleY + bubbleH / 2 + 1);

    ctx.restore();
  }
}

// Rounded rect utility
function roundRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

// Color shading helper (hex)
function shadeColor(color, percent) {
  if (color.startsWith('hsl')) return color;
  const num = parseInt(color.replace('#', ''), 16);
  const amt = Math.round(2.55 * percent);
  const r = clamp((num >> 16) + amt, 0, 255);
  const g = clamp(((num >> 8) & 0x00ff) + amt, 0, 255);
  const b = clamp((num & 0x0000ff) + amt, 0, 255);
  return '#' + (0x1000000 + (r << 16) + (g << 8) + b).toString(16).slice(1);
}

class Particle {
  constructor(x, y, type) {
    this.x = x;
    this.y = y;
    this.vx = (Math.random() - 0.5) * 26;
    this.vy = (Math.random() - 0.5) * 26;
    this.life = 1.0;
    this.type = type;
    this.rotation = Math.random() * Math.PI;
  }
  update() {
    this.x += this.vx;
    this.y += this.vy;
    this.vy += 0.75;
    this.life -= 0.018;
  }
  draw(ctx) {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.rotation);
    ctx.globalAlpha = this.life;

    if (this.type === 'bone') {
      ctx.fillStyle = '#e0e0e0';
      ctx.fillRect(-3, -9, 6, 18);
      ctx.beginPath();
      ctx.arc(0, -9, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 9, 4, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#b71c1c';
      ctx.beginPath();
      ctx.arc(0, 0, 3 + Math.random() * 4, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}

// ---- Persistence / JSON ----
const STORAGE_KEY = 'sniper_pop_zero_pro_v1';

function saveLocal() {
  const data = {
    score,
    pdfNames,
    targetsData: targets.map(t => ({
      name: t.name,
      isFemale: t.isFemale,
      x: t.x,
      y: t.y,
      colors: t.colors,
      active: t.active
    }))
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

function loadLocal() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return;
  try {
    const data = JSON.parse(raw);
    score = data.score || 0;
    scoreEl.textContent = score;
    pdfNames = data.pdfNames || [];
    targets = [];
    if (data.targetsData) {
      data.targetsData.forEach(d => targets.push(new Target(null, null, d)));
    }
    expandWorld();
  } catch (e) {
    console.error('Erro ao ler save:', e);
  }
}

function downloadJSON() {
  const data = {
    score,
    pdfNames,
    targetsData: targets.map(t => ({
      name: t.name,
      isFemale: t.isFemale,
      x: t.x, y: t.y,
      colors: t.colors,
      active: t.active
    }))
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'sniper_population_zero_save.json';
  a.click();
  URL.revokeObjectURL(url);
}

function loadJSONFile(ev) {
  const file = ev.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = e => {
    try {
      const data = JSON.parse(e.target.result);
      score = data.score || 0;
      scoreEl.textContent = score;
      pdfNames = data.pdfNames || [];
      targets = [];
      if (data.targetsData) {
        data.targetsData.forEach(d => targets.push(new Target(null, null, d)));
      } else {
        recreateFromNames();
      }
      expandWorld();
      updatePopulationBar();
      saveLocal();
      alert('Jogo carregado!');
    } catch (err) {
      alert('Erro ao ler JSON');
      console.error(err);
    }
  };
  reader.readAsText(file);
  ev.target.value = '';
}

// --- Population heatmap mini map ---
function renderHeatmap() {
  const ctxH = heatmapCtx;
  const w = heatmapCanvas.width;
  const h = heatmapCanvas.height;

  ctxH.clearRect(0, 0, w, h);

  const alive = targets.filter(t => t.active).length;
  const total = Math.max(alive, targets.length);
  const density = total === 0 ? 0 : alive / total;

  const grad = ctxH.createLinearGradient(0, 0, w, h);
  if (density > 0.7) {
    grad.addColorStop(0, '#ffcc80');
    grad.addColorStop(0.5, '#ff7043');
    grad.addColorStop(1, '#e53935');
  } else if (density > 0.3) {
    grad.addColorStop(0, '#fff59d');
    grad.addColorStop(0.5, '#ffee58');
    grad.addColorStop(1, '#ff7043');
  } else if (density > 0.05) {
    grad.addColorStop(0, '#b2dfdb');
    grad.addColorStop(0.5, '#4db6ac');
    grad.addColorStop(1, '#2e7d32');
  } else {
    grad.addColorStop(0, '#e1f5fe');
    grad.addColorStop(1, '#fafafa');
  }

  ctxH.fillStyle = grad;
  ctxH.fillRect(0, 0, w, h);

  ctxH.globalAlpha = 0.35;
  ctxH.fillStyle = '#0d47a1';
  ctxH.beginPath();
  ctxH.moveTo(w * 0.12, h * 0.1);
  ctxH.lineTo(w * 0.35, h * 0.15);
  ctxH.lineTo(w * 0.28, h * 0.45);
  ctxH.lineTo(w * 0.18, h * 0.86);
  ctxH.lineTo(w * 0.06, h * 0.65);
  ctxH.closePath();
  ctxH.fill();

  ctxH.beginPath();
  ctxH.moveTo(w * 0.35, h * 0.2);
  ctxH.lineTo(w * 0.74, h * 0.12);
  ctxH.lineTo(w * 0.9, h * 0.42);
  ctxH.lineTo(w * 0.82, h * 0.85);
  ctxH.lineTo(w * 0.5, h * 0.92);
  ctxH.lineTo(w * 0.32, h * 0.55);
  ctxH.closePath();
  ctxH.fill();

  ctxH.globalAlpha = 1;
  ctxH.strokeStyle = 'rgba(255,255,255,0.3)';
  ctxH.lineWidth = 1;
  ctxH.strokeRect(0.5, 0.5, w - 1, h - 1);
}

// --- UI helpers ---
function updatePopulationBar() {
  const total = targets.length;
  const alive = targets.filter(t => t.active).length;
  const pct = total === 0 ? 0 : (alive / total) * 100;
  popBar.style.width = pct + '%';

  if (pct > 60) {
    popBar.style.filter = 'hue-rotate(0deg)';
    popLabel.textContent = 'DENSIDADE POPULACIONAL: ALTA';
  } else if (pct > 30) {
    popBar.style.filter = 'hue-rotate(-25deg)';
    popLabel.textContent = 'DENSIDADE POPULACIONAL: MÉDIA';
  } else if (pct > 5) {
    popBar.style.filter = 'hue-rotate(-85deg)';
    popLabel.textContent = 'DENSIDADE POPULACIONAL: BAIXA';
  } else {
    popBar.style.filter = 'hue-rotate(-175deg) saturate(0.5) brightness(1.2)';
    popLabel.textContent = 'CIDADE FANTASMA';
  }

  renderHeatmap();
}

function updateAmmo() {
  ammoBar.innerHTML = '';
  for (let i = 0; i < ammo; i++) {
    const div = document.createElement('div');
    div.className = 'ammo-bullet';
    ammoBar.appendChild(div);
  }
  if (ammo === 0) {
    reloadWarn.style.display = 'block';
    reloadWarn.textContent = "APERTE 'R'";
  } else if (!isReloading) {
    reloadWarn.style.display = 'none';
  }
}

function expandWorld() {
  worldWidth = Math.max(3000, targets.length * 120 + 800);
  cameraX = clamp(cameraX, 0, worldWidth);
}

function recreateFromNames() {
  targets = [];
  pdfNames.forEach(n => targets.push(new Target(n, Math.random() > 0.5)));
  expandWorld();
}

// --- Game loop & world rendering ---
let lastTime = 0;
function loop(timestamp) {
  if (isPaused) return;
  if (!lastTime) lastTime = timestamp;
  const dt = (timestamp - lastTime) / 1000;
  lastTime = timestamp;

  update(dt);
  draw();
  requestAnimationFrame(loop);
}

function update(dt) {
  if (panicMode) {
    panicTimer -= dt;
    if (panicTimer <= 0) {
      panicMode = false;
    }
  }

  const maxCamX = worldWidth - width / globalScale / 2;
  cameraX = clamp(cameraX, width / globalScale / 2, maxCamX);
  cameraY = clamp(cameraY, WALK_MIN_Y - 400, WALK_MAX_Y + 120);

  recoil *= 0.85;

  targets.forEach(t => t.update(dt));
  for (let i = particles.length - 1; i >= 0; i--) {
    particles[i].update();
    if (particles[i].life <= 0) particles.splice(i, 1);
  }
}

function draw() {
  ctx.clearRect(0, 0, width, height);

  ctx.fillStyle = '#81d4fa';
  ctx.fillRect(0, 0, width, height);

  if (isScopeActive) {
    drawScopeView();
  } else {
    drawSniperCam();
  }
}

function drawSniperCam() {
  ctx.save();

  ctx.translate(width / 2, height - 40);
  ctx.scale(globalScale, globalScale);
  ctx.translate(-width / 2, -WALK_MAX_Y);
  ctx.translate(-cameraX + worldWidth / 2, 0);

  drawWorld();

  ctx.restore();

  // UI crosshair when not scoped
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(mouseX - 10, mouseY);
  ctx.lineTo(mouseX + 10, mouseY);
  ctx.moveTo(mouseX, mouseY - 10);
  ctx.lineTo(mouseX, mouseY + 10);
  ctx.stroke();
}

function drawScopeView() {
  const cx = width / 2;
  const cy = height / 2;
  const radius = Math.min(width, height) * 0.35;

  ctx.save();
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy - recoil, radius, 0, Math.PI * 2);
  ctx.clip();

  ctx.translate(cx, cy - recoil);
  ctx.scale(zoom, zoom);
  ctx.translate(-cameraX, -cameraY);

  drawWorld();

  ctx.restore();

  ctx.strokeStyle = '#000';
  ctx.lineWidth = radius * 0.6;
  ctx.beginPath();
  ctx.arc(cx, cy - recoil, radius + radius * 0.32, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 3;
  ctx.strokeStyle = '#111';
  ctx.beginPath();
  ctx.arc(cx, cy - recoil, radius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 1.2;
  ctx.strokeStyle = 'rgba(0,0,0,0.8)';
  ctx.beginPath();
  ctx.moveTo(cx - radius, cy - recoil);
  ctx.lineTo(cx + radius, cy - recoil);
  ctx.moveTo(cx, cy - recoil - radius);
  ctx.lineTo(cx, cy - recoil + radius);
  ctx.stroke();

  ctx.fillStyle = '#e53935';
  ctx.beginPath();
  ctx.arc(cx, cy - recoil, 3, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawWorld() {
  // Background mountains & sky gradient
  const skyGrad = ctx.createLinearGradient(0, WALK_MIN_Y - 900, 0, WALK_MIN_Y + 200);
  skyGrad.addColorStop(0, '#bbdefb');
  skyGrad.addColorStop(0.6, '#90caf9');
  skyGrad.addColorStop(1, '#64b5f6');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(-2000, WALK_MIN_Y - 900, worldWidth + 4000, 1000);

  // Mountains
  ctx.fillStyle = '#90a4ae';
  for (let i = -2; i < worldWidth / 350 + 2; i++) {
    const base = i * 350;
    ctx.beginPath();
    ctx.moveTo(base - 120, WALK_MIN_Y - 260);
    ctx.lineTo(base + 120, WALK_MIN_Y - 260);
    ctx.lineTo(base, WALK_MIN_Y - 520 - Math.random() * 80);
    ctx.closePath();
    ctx.fill();
  }

  // City skyline
  for (let i = -1; i < worldWidth / 260 + 2; i++) {
    const bx = i * 260;
    const seed = Math.sin(i * 991);
    const bH = 260 + Math.abs(seed) * 260;
    const color = `hsl(${210 + seed * 12}, 25%, ${42 + seed * 8}%)`;
    ctx.fillStyle = color;
    ctx.fillRect(bx, WALK_MIN_Y - bH - 140, 260, bH);

    ctx.fillStyle = seed > 0 ? '#ffecb3' : '#263238';
    for (let wy = WALK_MIN_Y - bH - 100; wy < WALK_MIN_Y - 60; wy += 50) {
      if (Math.sin(wy * i) > -0.3) {
        ctx.fillRect(bx + 24, wy, 42, 32);
        ctx.fillRect(bx + 140, wy + 10, 42, 32);
      }
    }
  }

  // Ground street
  ctx.fillStyle = '#cfd8dc';
  ctx.fillRect(-2000, WALK_MIN_Y, worldWidth + 4000, WALK_MAX_Y - WALK_MIN_Y + 260);

  ctx.fillStyle = '#455a64';
  ctx.fillRect(-2000, WALK_MIN_Y + 120, worldWidth + 4000, 90);

  ctx.setLineDash([80, 40]);
  ctx.strokeStyle = '#ffeb3b';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(-2000, WALK_MIN_Y + 165);
  ctx.lineTo(worldWidth + 2000, WALK_MIN_Y + 165);
  ctx.stroke();
  ctx.setLineDash([]);

  // Sidewalk
  const sidewalkY = WALK_MIN_Y + 210;
  ctx.fillStyle = '#b0bec5';
  ctx.fillRect(-2000, sidewalkY, worldWidth + 4000, 90);

  ctx.strokeStyle = '#90a4ae';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = -2000; x < worldWidth + 2000; x += 100) {
    ctx.moveTo(x, sidewalkY);
    ctx.lineTo(x + 60, sidewalkY + 90);
  }
  ctx.stroke();

  // Props (trees, hydrants)
  for (let i = -2; i < worldWidth / 260 + 2; i++) {
    const base = i * 260;
    if (i % 2 === 0) drawTree(base + 80);
    if (i % 3 === 0) drawHydrant(base + 200);
  }

  // Sort targets by Y for depth
  targets.sort((a, b) => a.y - b.y);
  targets.forEach(t => t.draw(ctx));
  particles.forEach(p => p.draw(ctx));
}

function drawTree(x) {
  const y = WALK_MIN_Y + 210;
  ctx.fillStyle = '#5d4037';
  ctx.fillRect(x - 6, y - 70, 12, 70);

  const grad = ctx.createRadialGradient(x, y - 108, 20, x, y - 108, 52);
  grad.addColorStop(0, '#c5e1a5');
  grad.addColorStop(1, '#558b2f');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y - 110, 46, 0, Math.PI * 2);
  ctx.fill();
}

function drawHydrant(x) {
  const y = WALK_MIN_Y + 250;
  ctx.fillStyle = '#e53935';
  ctx.fillRect(x - 8, y - 26, 16, 26);
  ctx.beginPath();
  ctx.arc(x, y - 26, 10, Math.PI, 0);
  ctx.fill();
  ctx.fillRect(x - 12, y - 20, 24, 10);
}

// --- Input ---
window.addEventListener('contextmenu', e => e.preventDefault());

window.addEventListener('resize', () => {
  width = window.innerWidth;
  height = window.innerHeight;
  canvas.width = width;
  canvas.height = height;
});

window.addEventListener('mousemove', e => {
  mouseX = e.clientX;
  mouseY = e.clientY;
  if (isScopeActive) {
    cameraX += e.movementX * (1 / zoom);
    cameraY += e.movementY * (1 / zoom);
  }
});

window.addEventListener('wheel', e => {
  if (isScopeActive) {
    zoom += -e.deltaY * 0.0015;
    zoom = clamp(zoom, ZOOM_MIN, ZOOM_MAX);
    zoomEl.textContent = zoom.toFixed(1) + 'x';
  } else {
    cameraX += e.deltaY * 0.5;
  }
});

window.addEventListener('mousedown', e => {
  if (isPaused && e.target !== canvas) return;
  if (e.button === 0 && isScopeActive) {
    shoot();
  }
  if (e.button === 2) {
    toggleScope();
  }
});

window.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (k === 'a') {
    zoom += 0.4;
    zoom = clamp(zoom, ZOOM_MIN, ZOOM_MAX);
    zoomEl.textContent = zoom.toFixed(1) + 'x';
  }
  if (k === 'd') {
    zoom -= 0.4;
    zoom = clamp(zoom, ZOOM_MIN, ZOOM_MAX);
    zoomEl.textContent = zoom.toFixed(1) + 'x';
  }
  if (k === 'r') reload();
  if (k === 'arrowleft') cameraX -= 40;
  if (k === 'arrowright') cameraX += 40;
  if (k === 'escape') returnToMenu();
});

// --- Shooting ---
function shoot() {
  if (ammo <= 0 || isReloading) return;
  ammo--;
  updateAmmo();
  recoil = 38;

  // Calcula a posição da mira no MUNDO com base na posição atual da mira na tela
  const aimWorld = screenToWorldScoped(mouseX, mouseY);
  const aimWorldX = aimWorld.x;
  const aimWorldY = aimWorld.y;

  for (let i = targets.length - 1; i >= 0; i--) {
    const t = targets[i];
    if (!t.active) continue;

    const depthFactor = (t.y - WALK_MIN_Y) / (WALK_MAX_Y - WALK_MIN_Y + 300);
    const scale = 0.55 + depthFactor * 0.6;
    const bodyW = 40 * scale;
    const bodyH = 100 * scale;

    if (Math.abs(t.x - aimWorldX) < bodyW * 0.7 &&
        Math.abs((t.y - bodyH * 0.8) - aimWorldY) < bodyH * 0.8) {
      killTarget(t);
      break;
    }
  }
}

function killTarget(t) {
  t.active = false;
  score++;
  scoreEl.textContent = score;

  msgArea.style.display = 'block';
  setTimeout(() => (msgArea.style.display = 'none'), 900);

  toastyGuy.style.bottom = '0';
  setTimeout(() => (toastyGuy.style.bottom = '-260px'), 1100);

  for (let i = 0; i < 26; i++) {
    particles.push(new Particle(t.x, t.y - 40, 'blood'));
  }
  for (let i = 0; i < 8; i++) {
    particles.push(new Particle(t.x, t.y - 40, 'bone'));
  }

  panicMode = true;
  panicTimer = 5.0;

  updatePopulationBar();
  saveLocal();
}

function reload() {
  if (isReloading) return;
  isReloading = true;
  reloadWarn.style.display = 'block';
  reloadWarn.textContent = 'RECARREGANDO...';
  setTimeout(() => {
    ammo = 5;
    isReloading = false;
    reloadWarn.style.display = 'none';
    updateAmmo();
  }, 1000);
}

function toggleScope() {
  isScopeActive = !isScopeActive;
  if (isScopeActive) {
    canvas.requestPointerLock?.();
  } else {
    document.exitPointerLock?.();
  }
}

// --- Menu & file handling ---
btnStart.addEventListener('click', () => {
  startGame();
});

btnMenu.addEventListener('click', () => {
  returnToMenu();
});

btnSave.addEventListener('click', () => {
  downloadJSON();
});

jsonInput.addEventListener('change', loadJSONFile);

fileInput.addEventListener('change', e => {
  const files = Array.from(e.target.files || []);
  if (!files.length) return;
  files.forEach(f => {
    const name = f.name.replace(/\.pdf$/i, '');
    pdfNames.push(name);
    targets.push(new Target(name, Math.random() > 0.5));
  });
  expandWorld();
  updatePopulationBar();
  saveLocal();
  alert(`${files.length} bonecos adicionados!`);
  e.target.value = '';
});

function startGame() {
  mainMenu.style.display = 'none';
  isPaused = false;

  loadLocal();

  if (!targets.length && !pdfNames.length) {
    for (let i = 0; i < 15; i++) pdfNames.push(`Alvo_${i + 1}.pdf`);
    recreateFromNames();
  } else if (!targets.length && pdfNames.length) {
    recreateFromNames();
  }

  updatePopulationBar();
  updateAmmo();
  zoomEl.textContent = zoom.toFixed(1) + 'x';

  lastTime = 0;
  requestAnimationFrame(loop);
}

function returnToMenu() {
  saveLocal();
  isPaused = true;
  mainMenu.style.display = 'flex';
  document.exitPointerLock?.();
  isScopeActive = false;
}

// Inicial
updatePopulationBar();
updateAmmo();
zoomEl.textContent = zoom.toFixed(1) + 'x';
