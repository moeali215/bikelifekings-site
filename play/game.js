(() => {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const scoreEl = document.getElementById("score");
  const finalScoreEl = document.getElementById("finalScore");
  const failReasonEl = document.getElementById("failReason");
  const titleEl = document.getElementById("title");
  const gameoverEl = document.getElementById("gameover");
  const hudEl = document.getElementById("hud");
  const startBtn = document.getElementById("startBtn");
  const retryBtn = document.getElementById("retryBtn");

  const GRAVITY = 2.55; // always pulls the front down
  const TAP_UP = -3.4; // tap / hold raises the front
  const MAX_ANGLE = 1.15; // highest wheelie (clamped, no flip-back fail)
  const MIN_ANGLE = -0.35; // fallen — game over
  const SCROLL_BASE = 260;
  const SPIKE_SCORE = 100;
  const NEAR_MISS = 25;

  let W = 0;
  let H = 0;
  let dpr = 1;
  let groundY = 0;
  let running = false;
  let lastT = 0;
  let score = 0;
  let distance = 0;
  let failReason = "WIPED OUT";

  const bike = {
    x: 0,
    y: 0,
    angle: 0.35,
    angVel: 0,
    wheelR: 22,
    wheelBase: 78,
  };

  let spikes = [];
  let particles = [];
  let sparks = [];
  let nextSpikeAt = 0;
  let flash = 0;
  let shake = 0;
  let holding = false;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    groundY = H * 0.72;
    bike.x = W * 0.28;
    bike.y = groundY;
    bike.wheelR = Math.max(18, Math.min(26, W * 0.028));
    bike.wheelBase = bike.wheelR * 3.5;
  }

  function resetGame() {
    score = 0;
    distance = 0;
    bike.angle = 0.38;
    bike.angVel = 0;
    bike.y = groundY;
    spikes = [];
    particles = [];
    sparks = [];
    nextSpikeAt = 420;
    flash = 0;
    shake = 0;
    holding = false;
    scoreEl.textContent = "0";
    spawnIntroSpikes();
  }

  function spawnIntroSpikes() {
    for (let i = 0; i < 3; i++) {
      spikes.push(makeSpike(W * 0.7 + i * 260 + Math.random() * 40));
    }
  }

  function makeSpike(worldX) {
    // Height band the front wheel can reach while balanced
    const band = 0.15 + Math.random() * 0.55;
    return {
      x: worldX,
      height: 36 + band * 90,
      collected: false,
      missed: false,
      pulse: Math.random() * Math.PI * 2,
    };
  }

  function frontWheelPos() {
    const a = bike.angle;
    return {
      x: bike.x + Math.cos(a) * bike.wheelBase,
      y: bike.y - Math.sin(a) * bike.wheelBase,
    };
  }

  function rearWheelPos() {
    return { x: bike.x, y: bike.y };
  }

  function startGame() {
    resetGame();
    running = true;
    lastT = performance.now();
    titleEl.classList.add("hidden");
    gameoverEl.classList.add("hidden");
    hudEl.classList.remove("hidden");
    requestAnimationFrame(loop);
  }

  function endGame(reason) {
    if (!running) return;
    running = false;
    failReason = reason;
    failReasonEl.textContent = reason;
    finalScoreEl.textContent = String(score);
    hudEl.classList.add("hidden");
    gameoverEl.classList.remove("hidden");
    burstCrash();
  }

  function burstCrash() {
    const fw = frontWheelPos();
    for (let i = 0; i < 28; i++) {
      const a = Math.PI * 0.15 + Math.random() * Math.PI * 0.7; // spray downward
      const sp = 90 + Math.random() * 200;
      particles.push({
        x: fw.x,
        y: fw.y,
        vx: Math.cos(a) * sp * (Math.random() > 0.5 ? 1 : -1) * 0.55,
        vy: Math.sin(a) * sp,
        life: 0.5 + Math.random() * 0.5,
        max: 1,
        color: Math.random() > 0.5 ? "#ff5a1f" : "#e8eef7",
        size: 2 + Math.random() * 3,
      });
    }
    shake = 14;
  }

  function collectSpike(s) {
    s.collected = true;
    score += SPIKE_SCORE;
    scoreEl.textContent = String(score);
    flash = 0.25;
    const fw = frontWheelPos();
    for (let i = 0; i < 14; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.8;
      const sp = 60 + Math.random() * 160;
      particles.push({
        x: s.x,
        y: groundY - s.height,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 0.4 + Math.random() * 0.4,
        max: 0.8,
        color: "#3dffb5",
        size: 2 + Math.random() * 2.5,
      });
    }
    sparks.push({ x: fw.x, y: fw.y, life: 0.35 });
  }

  function update(dt) {
    const scroll = SCROLL_BASE + Math.min(220, distance * 0.04);
    distance += scroll * dt;

    // Gravity always drops the front; tap/hold raises it
    let torque = GRAVITY;
    if (holding) torque += TAP_UP * 1.45;

    bike.angVel += torque * dt;
    bike.angVel *= Math.pow(0.2, dt);
    bike.angle += bike.angVel * dt;

    // Cap the wheelie — no flip-back fail, only falling ends the run
    if (bike.angle > MAX_ANGLE) {
      bike.angle = MAX_ANGLE;
      if (bike.angVel < 0) bike.angVel = 0;
    }

    if (bike.angle <= MIN_ANGLE) {
      endGame("FELL DOWN");
      return;
    }

    // Spawn spikes ahead
    while (distance + W > nextSpikeAt) {
      spikes.push(makeSpike(nextSpikeAt));
      nextSpikeAt += 180 + Math.random() * 220 - Math.min(80, distance * 0.01);
    }

    const fw = frontWheelPos();
    const worldOffset = distance;

    for (const s of spikes) {
      const screenX = s.x - worldOffset + bike.x * 0.15;
      s.screenX = screenX;
      s.pulse += dt * 6;

      if (s.collected || s.missed) continue;

      const tipX = screenX;
      const tipY = groundY - s.height;
      const dx = fw.x - tipX;
      const dy = fw.y - tipY;
      const dist = Math.hypot(dx, dy);

      if (dist < bike.wheelR + 14) {
        collectSpike(s);
      } else if (screenX < fw.x - bike.wheelR * 2 && !s.collected) {
        // Passed without collecting — small near-miss if close vertically
        s.missed = true;
        if (Math.abs(fw.y - tipY) < 40) {
          score += NEAR_MISS;
          scoreEl.textContent = String(score);
        }
      }
    }

    spikes = spikes.filter((s) => (s.screenX ?? 0) > -80);

    for (const p of particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 420 * dt;
    }
    particles = particles.filter((p) => p.life > 0);

    for (const s of sparks) s.life -= dt;
    sparks = sparks.filter((s) => s.life > 0);

    flash = Math.max(0, flash - dt);
    shake *= Math.pow(0.05, dt);
  }

  function drawBackground(t) {
    // Sky wash already in CSS; add street depth
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, "rgba(12, 15, 20, 0)");
    grad.addColorStop(0.55, "rgba(12, 15, 20, 0)");
    grad.addColorStop(0.7, "rgba(18, 24, 34, 0.55)");
    grad.addColorStop(1, "rgba(8, 10, 14, 0.9)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Distant skyline
    ctx.fillStyle = "rgba(30, 38, 52, 0.85)";
    const base = groundY - 120;
    for (let i = 0; i < 18; i++) {
      const bx = ((i * 97 - distance * 0.08) % (W + 120)) - 60;
      const bh = 40 + ((i * 37) % 90);
      ctx.fillRect(bx, base - bh, 40 + (i % 3) * 12, bh + 20);
    }

    // Horizon haze
    const haze = ctx.createLinearGradient(0, groundY - 160, 0, groundY);
    haze.addColorStop(0, "rgba(255, 90, 31, 0)");
    haze.addColorStop(1, "rgba(255, 90, 31, 0.08)");
    ctx.fillStyle = haze;
    ctx.fillRect(0, groundY - 160, W, 160);
  }

  function drawGround() {
    // Asphalt
    ctx.fillStyle = "#12171f";
    ctx.fillRect(0, groundY, W, H - groundY);

    // Road surface stripe
    ctx.fillStyle = "#1a212c";
    ctx.fillRect(0, groundY, W, 18);

    // Lane dashes
    ctx.strokeStyle = "rgba(232, 238, 247, 0.22)";
    ctx.lineWidth = 3;
    ctx.setLineDash([28, 34]);
    ctx.lineDashOffset = -distance * 0.9;
    ctx.beginPath();
    ctx.moveTo(0, groundY + 38);
    ctx.lineTo(W, groundY + 38);
    ctx.stroke();
    ctx.setLineDash([]);

    // Ground edge
    ctx.strokeStyle = "rgba(255, 90, 31, 0.55)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, groundY);
    ctx.lineTo(W, groundY);
    ctx.stroke();

    // Moving grit
    ctx.fillStyle = "rgba(139, 151, 168, 0.25)";
    for (let i = 0; i < 40; i++) {
      const gx = ((i * 73 - distance * 1.2) % (W + 40)) - 20;
      const gy = groundY + 22 + ((i * 19) % (H - groundY - 30));
      ctx.fillRect(gx, gy, 2, 2);
    }
  }

  function drawSpikes() {
    for (const s of spikes) {
      const x = s.screenX;
      if (x < -40 || x > W + 40) continue;

      const tipY = groundY - s.height;
      const alpha = s.collected ? 0.2 : 1;

      ctx.save();
      ctx.globalAlpha = alpha;

      // Stem
      ctx.strokeStyle = s.collected ? "#3dffb5" : "#ff5a1f";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x, groundY);
      ctx.lineTo(x, tipY + 10);
      ctx.stroke();

      // Spike head
      const pulse = s.collected ? 1 : 1 + Math.sin(s.pulse) * 0.08;
      ctx.translate(x, tipY);
      ctx.scale(pulse, pulse);
      ctx.fillStyle = s.collected ? "#3dffb5" : "#ff7a3d";
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(12, 22);
      ctx.lineTo(-12, 22);
      ctx.closePath();
      ctx.fill();

      if (!s.collected) {
        ctx.fillStyle = "rgba(255, 255, 255, 0.35)";
        ctx.beginPath();
        ctx.moveTo(0, 4);
        ctx.lineTo(4, 14);
        ctx.lineTo(-1, 14);
        ctx.closePath();
        ctx.fill();
      }

      ctx.restore();
    }
  }

  function drawBike(t) {
    const rw = rearWheelPos();
    const fw = frontWheelPos();

    ctx.save();

    // Shadow
    ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
    ctx.beginPath();
    ctx.ellipse(rw.x + 20, groundY + 6, 54, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Swing arm / frame
    ctx.strokeStyle = "#c5d0e0";
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(rw.x, rw.y);
    ctx.lineTo(fw.x, fw.y);
    ctx.stroke();

    // Engine block
    const mx = (rw.x + fw.x) / 2;
    const my = (rw.y + fw.y) / 2;
    ctx.save();
    ctx.translate(mx, my);
    ctx.rotate(bike.angle);
    ctx.fillStyle = "#2a3140";
    ctx.fillRect(-18, -8, 36, 20);
    ctx.fillStyle = "#ff5a1f";
    ctx.fillRect(-10, -4, 14, 10);
    // Seat
    ctx.fillStyle = "#0c0f14";
    ctx.fillRect(-28, -16, 30, 8);
    // Rider
    ctx.strokeStyle = "#e8eef7";
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(-8, -16);
    ctx.lineTo(-2, -36);
    ctx.lineTo(10, -28);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -44, 7, 0, Math.PI * 2);
    ctx.fillStyle = "#e8eef7";
    ctx.fill();
    // Helmet stripe
    ctx.fillStyle = "#ff5a1f";
    ctx.fillRect(-6, -48, 12, 3);
    ctx.restore();

    drawWheel(rw.x, rw.y, bike.wheelR, t, true);
    drawWheel(fw.x, fw.y, bike.wheelR, t, false);

    // Front wheel hit cue
    ctx.strokeStyle = "rgba(61, 255, 181, 0.55)";
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(fw.x, fw.y, bike.wheelR + 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore();
  }

  function drawWheel(x, y, r, t, isRear) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(distance * (isRear ? 0.045 : 0.05) + bike.angle);

    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = "#0c0f14";
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#8b97a8";
    ctx.stroke();

    ctx.strokeStyle = "rgba(232, 238, 247, 0.35)";
    ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * (r - 4), Math.sin(a) * (r - 4));
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.fillStyle = "#ff5a1f";
    ctx.fill();
    ctx.restore();
  }

  function drawParticles() {
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    for (const s of sparks) {
      ctx.globalAlpha = s.life / 0.35;
      ctx.strokeStyle = "#3dffb5";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 18 * (1 - s.life / 0.35 + 0.2), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawTouchZones() {
    if (!running) return;
    ctx.fillStyle = "rgba(255, 90, 31, 0.035)";
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = "rgba(232, 238, 247, 0.2)";
    ctx.font = "600 12px DM Sans, sans-serif";
    ctx.textAlign = "right";
    ctx.fillText("TAP TO RAISE", W - 16, H - 18);
  }

  function drawBalanceMeter() {
    if (!running) return;
    const mx = 20;
    const my = H * 0.35;
    const mh = H * 0.3;
    const t = (bike.angle - MIN_ANGLE) / (MAX_ANGLE - MIN_ANGLE);

    ctx.fillStyle = "rgba(232, 238, 247, 0.08)";
    ctx.fillRect(mx, my, 6, mh);

    // Danger zone at the bottom (about to fall)
    ctx.fillStyle = "rgba(255, 59, 92, 0.22)";
    ctx.fillRect(mx - 2, my + mh * 0.72, 10, mh * 0.28);

    // Rideable band
    ctx.fillStyle = "rgba(61, 255, 181, 0.2)";
    ctx.fillRect(mx - 2, my + mh * 0.12, 10, mh * 0.55);

    const cy = my + (1 - t) * mh;
    ctx.fillStyle = t < 0.22 ? "#ff3b5c" : "#e8eef7";
    ctx.beginPath();
    ctx.moveTo(mx + 14, cy);
    ctx.lineTo(mx + 4, cy - 7);
    ctx.lineTo(mx + 4, cy + 7);
    ctx.closePath();
    ctx.fill();
  }

  function render(t) {
    ctx.clearRect(0, 0, W, H);

    ctx.save();
    if (shake > 0.2) {
      ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    }

    drawBackground(t);
    drawGround();
    drawSpikes();
    drawBike(t);
    drawParticles();
    drawTouchZones();
    drawBalanceMeter();

    if (flash > 0) {
      ctx.fillStyle = `rgba(61, 255, 181, ${flash * 0.25})`;
      ctx.fillRect(0, 0, W, H);
    }

    ctx.restore();
  }

  function loop(now) {
    const dt = Math.min(0.033, (now - lastT) / 1000);
    lastT = now;

    if (running) update(dt);
    render(now / 1000);

    if (running || particles.length || shake > 0.5) {
      requestAnimationFrame(loop);
    } else {
      render(now / 1000);
    }
  }

  function applyRaise() {
    if (!running) return;
    bike.angVel += TAP_UP;
    holding = true;
  }

  function onPointerDown(e) {
    e.preventDefault();
    applyRaise();
  }

  function onPointerUp() {
    holding = false;
  }

  function onKeyDown(e) {
    if (!running) {
      if (e.code === "Space" || e.code === "Enter") {
        if (!titleEl.classList.contains("hidden") || !gameoverEl.classList.contains("hidden")) {
          startGame();
        }
      }
      return;
    }
    if (
      e.code === "ArrowUp" ||
      e.code === "KeyW" ||
      e.code === "Space" ||
      e.code === "ArrowDown" ||
      e.code === "KeyS"
    ) {
      if (!e.repeat) bike.angVel += TAP_UP;
      holding = true;
      e.preventDefault();
    }
  }

  function onKeyUp(e) {
    if (
      e.code === "ArrowUp" ||
      e.code === "KeyW" ||
      e.code === "Space" ||
      e.code === "ArrowDown" ||
      e.code === "KeyS"
    ) {
      holding = false;
    }
  }

  startBtn.addEventListener("click", startGame);
  retryBtn.addEventListener("click", startGame);

  canvas.addEventListener("pointerdown", onPointerDown, { passive: false });
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("pointercancel", onPointerUp);
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("resize", resize);

  resize();
  resetGame();
  // Idle preview render
  requestAnimationFrame((now) => {
    lastT = now;
    render(now / 1000);
  });
})();
