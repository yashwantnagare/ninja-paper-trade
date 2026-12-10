// 3D candle landscape (canvas, no libraries) used by the intro and the home background
(function () {
  function Scene(canvas, opts = {}) {
    const g = canvas.getContext("2d"); let W = 0, H = 0, dead = false, t0 = performance.now(), raf;
    const rnd = mulberry(opts.seed || 7);
    // build a few rows of candles that look like a real price path
    const rows = opts.rows || 5, cols = opts.cols || 36, cs = [];
    for (let r = 0; r < rows; r++) { let p = 50 + r * 3;
      for (let c = 0; c < cols; c++) { const o = p, d = (rnd() - 0.47) * 6; p = Math.max(15, p + d); const hi = Math.max(o, p) + rnd() * 3, lo = Math.min(o, p) - rnd() * 3;
        cs.push({ x: (c - cols / 2) * 2.2, z: r * 7 + 4, o, c: p, h: hi, l: lo, delay: c * 0.035 + r * 0.12 }); } }
    const nums = Array.from({ length: opts.nums || 26 }, () => ({ x: rnd(), y: rnd(), v: (rnd() * 4 - 1.6).toFixed(2), s: 0.3 + rnd() * 0.7, p: rnd() * 6 }));
    let settled = false;
    function resize() { if (dead) return; const r = canvas.getBoundingClientRect(); if (!r.width || (r.width === W && r.height === H)) return; // hidden, or same size: keep the picture
      settled = false; if (!raf && opts.settle) raf = requestAnimationFrame(frame); const d = Math.min(innerWidth < 700 ? 1.25 : 1.5, window.devicePixelRatio || 1); W = r.width; H = r.height; canvas.width = W * d; canvas.height = H * d; g.setTransform(d, 0, 0, d, 0, 0); }
    resize(); const ro = new ResizeObserver(resize); ro.observe(canvas);
    function frame(now) {
      if (dead) return; const t = (now - t0) / 1000; raf = (opts.settle && settled) ? 0 : requestAnimationFrame(frame);
      if (opts.paused && opts.paused()) return;
      if (opts.settle && t > opts.settle) { if (settled) return; settled = true; t0 = now - opts.settle * 1000; } // one last frame, then rest (CSS drifts it on the GPU)
      g.clearRect(0, 0, W, H);
      const yaw = Math.sin(t * 0.18) * 0.35 + (opts.yaw || 0), camZ = -26 + Math.sin(t * 0.25) * 3, camY = 46 + Math.sin(t * 0.3) * 2, f = Math.min(W, H) * 1.1;
      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      const proj = (x, y, z) => { const X = x * cy - z * sy, Z = x * sy + z * cy - camZ; if (Z < 1) return null; return [W / 2 + (X * f) / Z / 2.2, H * 0.62 - ((y - camY) * f) / Z / 2.2, Z]; };
      // floor grid
      g.strokeStyle = "rgba(56,189,248,.10)"; g.lineWidth = 1;
      for (let i = -20; i <= 20; i++) { line(proj(i * 3, 20, 0), proj(i * 3, 20, 60)); }
      for (let j = 0; j <= 12; j++) { line(proj(-60, 20, j * 5), proj(60, 20, j * 5)); }
      function line(a, b) { if (!a || !b) return; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); }
      // floating numbers
      g.font = "600 12px ui-monospace,Consolas,monospace";
      for (const n of nums) { const y = ((n.y * H - t * 18 * n.s) % H + H) % H, a = 0.12 + 0.18 * Math.sin(t + n.p);
        g.fillStyle = n.v >= 0 ? `rgba(34,197,94,${a})` : `rgba(240,82,82,${a})`; g.fillText((n.v >= 0 ? "+" : "") + n.v + "%", n.x * W, y); }
      // candles, far to near
      const items = [];
      for (const k of cs) { const grow = Math.min(1, Math.max(0, (t - k.delay) / 0.6)); if (grow <= 0) continue; const e = 1 - Math.pow(1 - grow, 3);
        const mid = (k.o + k.c) / 2, top = mid + (Math.max(k.o, k.c) - mid) * e + 0.3, bot = mid - (mid - Math.min(k.o, k.c)) * e - 0.3;
        const c = proj(k.x, mid, k.z); if (!c) continue; items.push({ k, top, bot, e, z: c[2] }); }
      items.sort((a, b) => b.z - a.z);
      for (const it of items) { const k = it.k, up = k.c >= k.o, w = 0.7, d = 0.7, fog = Math.max(0.15, 1 - (it.z - 10) / 55);
        const wt = proj(k.x, (k.h - (k.o + k.c) / 2) * it.e + (k.o + k.c) / 2, k.z), wb = proj(k.x, (k.o + k.c) / 2 - ((k.o + k.c) / 2 - k.l) * it.e, k.z);
        g.strokeStyle = up ? `rgba(34,197,94,${fog})` : `rgba(240,82,82,${fog})`; line(wt, wb);
        const v = [[-w, it.bot, -d], [w, it.bot, -d], [w, it.top, -d], [-w, it.top, -d], [-w, it.bot, d], [w, it.bot, d], [w, it.top, d], [-w, it.top, d]].map(([x, y, z]) => proj(k.x + x, y, k.z + z));
        if (v.some((p) => !p)) continue;
        const base = up ? [34, 197, 94] : [240, 82, 82];
        const face = (ids, sh) => { g.beginPath(); ids.forEach((i, j) => (j ? g.lineTo(v[i][0], v[i][1]) : g.moveTo(v[i][0], v[i][1]))); g.closePath();
          g.fillStyle = `rgba(${base.map((c) => Math.round(c * sh)).join(",")},${fog})`; g.fill(); };
        face([0, 1, 2, 3], 0.85); face(sy > 0 ? [1, 5, 6, 2] : [4, 0, 3, 7], 0.55); face([3, 2, 6, 7], 1.15); }
      opts.after && opts.after(g, t, W, H);
    }
    raf = requestAnimationFrame(frame);
    return { stop() { dead = true; cancelAnimationFrame(raf); ro.disconnect(); } };
  }
  function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  window.Intro = {
    Scene,
    play(done) {
      // about 5 s, tap to skip: candles rise on their own first, then NINJA / TRADE, then the two lines
      const name = N.load("name", ""), dur = 5200, T0 = 2.0;
      const word = (w, d0) => w.split("").map((c, i) => c === " " ? `<span class="sp"></span>` : `<b style="animation-delay:${d0 + i * 0.07}s">${c}</b>`).join("");
      const el = N.h(`<div class="intro"><canvas></canvas><div class="intro-logo">
        <div class="ilogo l1">${word("NINJA", T0)}</div><div class="ilogo l2">${word("PAPER TRADE", T0 + 0.35)}</div>
        <div class="isub" style="animation-delay:${T0 + 1.1}s">${name ? "WELCOME BACK, " + N.esc(name).toUpperCase() : "OPTIONS · STOCKS · PAPER TRADING"}</div>
        <div class="itag" style="animation-delay:${T0 + 1.6}s">Backtest first. Lose paper, not money.</div></div><div class="iskip">Tap to skip</div></div>`);
      document.body.appendChild(el);
      const sc = Scene(el.querySelector("canvas"), { rows: 6, cols: 40, nums: 40 });
      let fin = false; const end = () => { if (fin) return; fin = true; el.classList.add("out"); N.save("introSeen", 1); setTimeout(() => { sc.stop(); el.remove(); }, 600); done && done(); };
      el.addEventListener("pointerdown", end); setTimeout(end, dur);
    },
  };
})();
