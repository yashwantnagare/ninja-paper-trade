// Ninja chart: fast canvas candles. Drag to pan (candles follow your finger, both ways),
// wheel / pinch to zoom, drag the price scale to stretch it, double-click to reset.
// Lines (entry / SL / TP / pending) sit exactly at their price and can be dragged.
(function () {
  // Replay control icons. Drawn as SVG (not emoji) so they look the same, and stay sharp, on every phone and browser.
  const sv = (d) => `<svg class="pico" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">${d}</svg>`;
  window.NIco = {
    play: sv('<path d="M7 4.5v15l13-7.5z" fill="currentColor"/>'),
    pause: sv('<rect x="6" y="4.5" width="4.5" height="15" rx="1.2" fill="currentColor"/><rect x="13.5" y="4.5" width="4.5" height="15" rx="1.2" fill="currentColor"/>'),
    next: sv('<path d="M4.5 5v14l10-7z" fill="currentColor"/><rect x="16" y="5" width="3.5" height="14" rx="1" fill="currentColor"/>'),
    stop: sv('<rect x="5.5" y="5.5" width="13" height="13" rx="2" fill="currentColor"/>'),
  };
  const C = { bg: "#0a0e15", grid: "rgba(31,42,58,.55)", text: "#8b95a7", up: "#22c55e", dn: "#f05252", cross: "rgba(230,233,239,.35)", axis: "#0f1520" };
  const AXW = 66, TAXH = 22;

  class NChart {
    constructor(host, opts = {}) {
      this.host = host; this.o = opts;
      host.classList.add("nchart");
      this.cv = document.createElement("canvas"); host.appendChild(this.cv);
      this.ctx = this.cv.getContext("2d");
      this.bars = []; this.lines = []; this.markers = []; this.ov = { ema: [], vwap: false, st: false, rsi: false, vol: true };
      this.bw = opts.bw || 8; this.right = 0; this.auto = true; this.ymin = 0; this.ymax = 1;
      // setting dirty = true schedules exactly one redraw on the next frame; nothing runs while the chart is still
      let dirty = false; this.raf = 0;
      Object.defineProperty(this, "dirty", { configurable: true, get: () => dirty, set: (v) => { dirty = v;
        if (v && !this.raf && !this.dead) this.raf = requestAnimationFrame(() => { this.raf = 0; if (this.dead || !dirty) return; dirty = false; this.draw(); }); } });
      this.mouse = null; this.drag = null; this.dirty = true; this.calc = null; this.intraday = true;
      this.ptrs = new Map(); this.tool = null; this.draws = []; this.draft = null;
      if (opts.tools !== false) this._tools();
      this._bind();
      this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(host);
      this.resize();
    }
    // price rounding / labels: per chart (FX needs 5 decimals), default the app's NSE tick and ₹ format
    tk(p) { return this.o.tick ? this.o.tick(p) : N.tick(p); }
    fp(v) { return this.o.fmt ? this.o.fmt(v) : N.px(v); }
    destroy() { this.dead = true; cancelAnimationFrame(this.raf); this.ro.disconnect(); this.cv.remove(); }
    resize() { const r = this.host.getBoundingClientRect(), d = window.devicePixelRatio || 1;
      this.W = Math.max(50, r.width); this.H = Math.max(50, r.height); this.cv.width = this.W * d; this.cv.height = this.H * d;
      this.cv.style.width = this.W + "px"; this.cv.style.height = this.H + "px"; this.ctx.setTransform(d, 0, 0, d, 0, 0); this.dirty = true; }

    // ---- data ----
    setBars(bars, keepView) {
      const prevN = this._n || 0, follow = !keepView || this.right >= prevN - 1.5;
      const grew = bars.length - prevN; this._n = bars.length;
      this.bars = bars; this.calc = null;
      if (!keepView) { this.right = bars.length - 1 + 6; this.auto = true; }
      else if (follow && grew > 0) this.right += grew;
      this.intraday = bars.length > 1 && bars[1].t - bars[0].t < 864e5 * 0.9;
      this.dirty = true;
    }
    updateLast(bar) { if (!this.bars.length) return; this.bars[this.bars.length - 1] = bar; this.calc = null; this.dirty = true; }
    setOverlays(ov) { Object.assign(this.ov, ov); this.calc = null; this.dirty = true; }
    setLines(lines) { if (this.drag && this.drag.kind === "line") return; this.lines = lines || []; this.dirty = true; }
    setMarkers(m) { this.markers = m || []; this.dirty = true; }
    reset() { this.right = this.bars.length - 1 + 6; this.auto = true; this.dirty = true; }
    _calc() {
      if (this.calc) return this.calc;
      const b = this.bars, c = b.map((x) => x.c), I = N.ind, o = { ema: [] };
      for (const n of this.ov.ema) o.ema.push({ n, v: I.ema(c, n) });
      if (this.ov.vwap) o.vwap = this.intraday ? I.vwap(b) : I.rvwap(b, 20);
      if (this.ov.st) o.st = I.supertrend(b, 10, 3);
      if (this.ov.rsi) o.rsi = I.rsi(c, 14);
      return (this.calc = o);
    }

    // ---- geometry ----
    get pw() { return this.W - AXW; }
    get rsiH() { return this.ov.rsi ? Math.max(60, Math.round(this.H * 0.2)) : 0; }
    get mh() { return this.H - TAXH - this.rsiH; }
    xOf(i) { return this.pw - (this.right - i) * this.bw - this.bw / 2; }
    iOf(x) { return this.right - (this.pw - x - this.bw / 2) / this.bw; }
    yOf(p) { return 8 + ((this.ymax - p) / (this.ymax - this.ymin)) * (this.mh - 16); }
    pOf(y) { return this.ymax - ((y - 8) / (this.mh - 16)) * (this.ymax - this.ymin); }
    vis() { const a = Math.max(0, Math.floor(this.iOf(0)) - 1), b = Math.min(this.bars.length - 1, Math.ceil(this.iOf(this.pw)) + 1); return [a, b]; }
    autoRange() {
      const [a, b] = this.vis(); let lo = Infinity, hi = -Infinity;
      for (let i = a; i <= b; i++) { const x = this.bars[i]; if (x.l < lo) lo = x.l; if (x.h > hi) hi = x.h; }
      if (!isFinite(lo)) { const l = this.bars[this.bars.length - 1]; lo = l ? l.l : 0; hi = l ? l.h : 1; }
      const pad = (hi - lo || hi * 0.01 || 1) * 0.08; this.ymin = lo - pad; this.ymax = hi + pad;
    }
    clampRight() { const n = this.bars.length, vis = this.pw / this.bw; this.right = Math.min(Math.max(this.right, Math.min(vis * 0.3, n)), n - 1 + vis * 0.6); }

    // ---- input ----
    _bind() {
      const cv = this.cv, pos = (e) => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
      cv.addEventListener("pointerdown", (e) => {
        cv.setPointerCapture(e.pointerId); const p = pos(e); this.ptrs.set(e.pointerId, p);
        if (this.ptrs.size === 2) { const [a, b] = [...this.ptrs.values()]; this.drag = { kind: "pinch", d0: Math.hypot(a.x - b.x, a.y - b.y), bw0: this.bw }; return; }
        if (this.tool && p.x < this.pw && p.y < this.mh) { this._toolDown(p); return; }
        const hit = this.hitLine(p);
        if (p.x > this.pw && !hit && !this.auto && p.y > this.mh - 22 + this.rsiH) { this.reset(); return; }
        if (p.x > this.pw && !hit) { this.auto = false; this.drag = { kind: "yscale", y0: p.y, min0: this.ymin, max0: this.ymax }; }
        else if (hit) { this.frozen = true; this.drag = { kind: "line", line: hit, y0: p.y, p0: hit.price, moved: false, ghost: null }; }
        else this.drag = { kind: "pan", x0: p.x, y0: p.y, r0: this.right, min0: this.ymin, max0: this.ymax, moved: false, vert: false };
        this.mouse = p; this.dirty = true;
      });
      cv.addEventListener("pointermove", (e) => {
        const p = pos(e); this.mouse = p; this.dirty = true;
        if (this.ptrs.has(e.pointerId)) this.ptrs.set(e.pointerId, p);
        const d = this.drag;
        if (d && d.kind === "draw") { this.draft.b = this._tp(p); return; }
        if (!d) { const h = this.hitLine(p); cv.style.cursor = h ? "ns-resize" : p.x > this.pw ? "ns-resize" : "crosshair"; return; }
        if (d.kind === "pinch" && this.ptrs.size === 2) { const [a, b] = [...this.ptrs.values()]; const dd = Math.hypot(a.x - b.x, a.y - b.y);
          this.bw = Math.min(60, Math.max(1.2, d.bw0 * (dd / d.d0))); this.clampRight(); return; }
        if (d.kind === "yscale") { const f = Math.exp((p.y - d.y0) * 0.006), mid = (d.min0 + d.max0) / 2, half = ((d.max0 - d.min0) / 2) * f;
          this.ymin = mid - half; this.ymax = mid + half; return; }
        if (d.kind === "line") { const price = this.tk(this.pOf(p.y)); if (Math.abs(p.y - d.y0) > 2) d.moved = true;
          if (d.line.bracket) d.ghost = price; else d.line.price = price; return; }
        if (d.kind === "pan") {
          const dx = p.x - d.x0, dy = p.y - d.y0; if (Math.abs(dx) + Math.abs(dy) > 4) d.moved = true;
          this.right = d.r0 - dx / this.bw; this.clampRight();
          if (Math.abs(dy) > 12 || d.vert) { // candles follow the finger vertically too
            if (!d.vert) { d.vert = true; if (this.auto) { this.auto = false; d.min0 = this.ymin; d.max0 = this.ymax; d.y0 = p.y; } }
            const per = (d.max0 - d.min0) / (this.mh - 16), sh = (p.y - d.y0) * per; this.ymin = d.min0 + sh; this.ymax = d.max0 + sh;
          }
        }
      });
      const up = (e) => {
        this.ptrs.delete(e.pointerId); const d = this.drag; if (!d) return;
        if (this.ptrs.size > 0 && d.kind === "pinch") return;
        this.drag = null; this.frozen = false; this.dirty = true;
        if (d.kind === "draw") { const dr = this.draft; this.draft = null; if (dr && (Math.abs(dr.a.t - dr.b.t) > 0 || Math.abs(dr.a.p - dr.b.p) > 0)) { this.draws.push(dr); this._saveDraws(); } this._setTool(null); return; }
        if (d.kind === "line") {
          if (d.moved && ((d.line.bracket && d.ghost != null) || !d.line.bracket)) this._confirmMove(d);
          else if (!d.moved && d.line.bracket) this.o.onLineTap && this.o.onLineTap(d.line);
        }
        if (d.kind === "pan" && !d.moved && this.o.onTap) { const p = pos(e); this.o.onTap(this.tk(this.pOf(p.y)), p); }
      };
      cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
      cv.addEventListener("pointerleave", () => { if (!this.drag) { this.mouse = null; this.dirty = true; } });
      cv.addEventListener("wheel", (e) => {
        e.preventDefault(); const p = pos(e);
        if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) { this.right += e.deltaX / this.bw; this.clampRight(); this.dirty = true; return; }
        if (p.x > this.pw) { this.auto = false; const f = Math.exp(e.deltaY * 0.0015), mid = (this.ymin + this.ymax) / 2, half = ((this.ymax - this.ymin) / 2) * f; this.ymin = mid - half; this.ymax = mid + half; this.dirty = true; return; }
        const i = this.iOf(p.x), nb = Math.min(60, Math.max(1.2, this.bw * Math.exp(-e.deltaY * 0.0015)));
        this.bw = nb; this.right = i + (this.pw - p.x - nb / 2) / nb; this.clampRight(); this.dirty = true;
      }, { passive: false });
      cv.addEventListener("dblclick", () => this.reset());
    }
    hitLine(p) {
      if (p.x > this.W) return null; let best = null, bd = 8;
      for (const l of this.lines) { if (!l.draggable && !l.bracket) continue;
        let y = this.yOf(l.price); y = Math.max(10, Math.min(this.mh - 10, y));
        const d = Math.abs(p.y - y); if (d < bd) { bd = d; best = l; } }
      return best;
    }

    // ---- draw ----
    draw() {
      const g = this.ctx, W = this.W, H = this.H, pw = this.pw, mh = this.mh, b = this.bars;
      g.fillStyle = C.bg; g.fillRect(0, 0, W, H);
      if (!b.length) return;
      if (this.auto && !this.frozen) this.autoRange();
      const [a, z] = this.vis(), calc = this._calc(), bw = this.bw;
      // grid + price labels
      const step = niceStep((this.ymax - this.ymin) / Math.max(3, mh / 60));
      g.font = "11px ui-sans-serif,system-ui,Segoe UI,Arial"; g.textBaseline = "middle";
      g.fillStyle = C.axis; g.fillRect(pw, 0, AXW, H);
      for (let p = Math.ceil(this.ymin / step) * step; p <= this.ymax; p += step) { const y = Math.round(this.yOf(p)) + 0.5;
        g.strokeStyle = C.grid; g.beginPath(); g.moveTo(0, y); g.lineTo(pw, y); g.stroke(); g.fillStyle = C.text; g.fillText(this.fp(p), pw + 6, y); }
      // time labels
      const tstep = Math.max(1, Math.round(90 / bw)); g.textBaseline = "top"; let pd = null;
      for (let i = Math.ceil(a / tstep) * tstep; i <= z; i += tstep) { const x = Math.round(this.xOf(i)) + 0.5; const t = b[i].t, day = Math.floor(t / 864e5);
        const newDay = this.intraday && pd !== null && day !== pd; pd = day; if (x < 0 || x > pw) continue;
        g.strokeStyle = newDay ? "rgba(56,189,248,.25)" : C.grid; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, mh); g.stroke();
        g.fillStyle = newDay ? "#e6e9ef" : C.text; g.fillText(this.intraday ? (newDay ? N.fmtDay(t) : N.fmtTime(t)) : N.fmtDay(t), x - 16, mh + 5 + this.rsiH); }
      g.save(); g.beginPath(); g.rect(0, 0, pw, mh); g.clip();
      // volume
      if (this.ov.vol && !this.intraday) { let mv = 0; for (let i = a; i <= z; i++) mv = Math.max(mv, b[i].v || 0);
        if (mv > 0) for (let i = a; i <= z; i++) { const v = b[i].v || 0, hh = (v / mv) * mh * 0.16, x = this.xOf(i);
          g.fillStyle = b[i].c >= b[i].o ? "rgba(34,197,94,.18)" : "rgba(240,82,82,.18)"; g.fillRect(x - bw * 0.35, mh - hh, Math.max(1, bw * 0.7), hh); } }
      // candles
      const body = Math.max(1, bw * 0.68);
      for (let i = a; i <= z; i++) { const k = b[i], x = this.xOf(i), up = k.c >= k.o; g.fillStyle = g.strokeStyle = up ? C.up : C.dn;
        const yo = this.yOf(k.o), yc = this.yOf(k.c), yh = this.yOf(k.h), yl = this.yOf(k.l);
        if (bw < 3) { g.fillRect(Math.round(x), yh, 1, Math.max(1, yl - yh)); continue; }
        g.fillRect(Math.round(x), yh, 1, Math.max(1, yl - yh));
        g.fillRect(Math.round(x - body / 2), Math.min(yo, yc), Math.round(body), Math.max(1, Math.abs(yc - yo))); }
      // overlays
      const path = (arr, col, w = 1.6) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); let on = false;
        for (let i = a; i <= z; i++) { const v = arr[i]; if (v == null) { on = false; continue; } const x = this.xOf(i), y = this.yOf(v); on ? g.lineTo(x, y) : g.moveTo(x, y); on = true; } g.stroke(); g.lineWidth = 1; };
      const EC = ["#38bdf8", "#f5a524", "#a78bfa", "#f472b6"];
      calc.ema.forEach((e, k) => path(e.v, EC[k % 4]));
      if (calc.vwap) path(calc.vwap, "#e879f9", 1.8);
      if (calc.st) { const { line, dir } = calc.st; for (let i = Math.max(a, 1); i <= z; i++) { if (line[i] == null || line[i - 1] == null || dir[i] !== dir[i - 1]) continue;
          g.strokeStyle = dir[i] > 0 ? "rgba(34,197,94,.9)" : "rgba(240,82,82,.9)"; g.lineWidth = 2; g.beginPath(); g.moveTo(this.xOf(i - 1), this.yOf(line[i - 1])); g.lineTo(this.xOf(i), this.yOf(line[i])); g.stroke(); } g.lineWidth = 1; }
      // markers
      for (const m of this.markers) { const i = m.i; if (i < a || i > z) continue; const x = this.xOf(i), up = m.side === "B";
        const y = up ? this.yOf(b[i].l) + 12 : this.yOf(b[i].h) - 12; g.fillStyle = m.color || (up ? C.up : C.dn);
        g.beginPath(); if (up) { g.moveTo(x, y - 7); g.lineTo(x - 6, y + 4); g.lineTo(x + 6, y + 4); } else { g.moveTo(x, y + 7); g.lineTo(x - 6, y - 4); g.lineTo(x + 6, y - 4); } g.fill();
        if (m.text) { g.font = "10px ui-sans-serif,system-ui"; g.textBaseline = "middle"; g.fillText(m.text, x - g.measureText(m.text).width / 2, up ? y + 13 : y - 13); } }
      this._drawDrawings(g);
      g.restore();
      // RSI pane
      if (this.ov.rsi && calc.rsi) { const top = mh, hh = this.rsiH, ry = (v) => top + 6 + (1 - v / 100) * (hh - 12);
        g.fillStyle = "#0c1119"; g.fillRect(0, top, pw, hh); g.strokeStyle = C.grid; g.beginPath(); g.moveTo(0, top + 0.5); g.lineTo(W, top + 0.5); g.stroke();
        g.fillStyle = "rgba(167,139,250,.08)"; g.fillRect(0, ry(70), pw, ry(30) - ry(70));
        g.setLineDash([3, 3]); [30, 70].forEach((v) => { g.strokeStyle = "rgba(139,149,167,.4)"; g.beginPath(); g.moveTo(0, ry(v)); g.lineTo(pw, ry(v)); g.stroke(); g.fillStyle = C.text; g.textBaseline = "middle"; g.fillText(v, pw + 6, ry(v)); }); g.setLineDash([]);
        g.save(); g.beginPath(); g.rect(0, top, pw, hh); g.clip(); g.strokeStyle = "#a78bfa"; g.lineWidth = 1.5; g.beginPath(); let on = false;
        for (let i = a; i <= z; i++) { const v = calc.rsi[i]; if (v == null) continue; const x = this.xOf(i), y = ry(v); on ? g.lineTo(x, y) : g.moveTo(x, y); on = true; } g.stroke(); g.restore(); g.lineWidth = 1;
        const lv = calc.rsi[Math.min(z, b.length - 1)]; g.fillStyle = "#a78bfa"; g.textBaseline = "top"; g.fillText("RSI 14  " + (lv ? lv.toFixed(1) : ""), 8, top + 4); }
      // last price line
      const last = b[b.length - 1], ly = this.yOf(last.c), lc = last.c >= last.o ? C.up : C.dn;
      if (ly > 0 && ly < mh) { g.setLineDash([2, 3]); g.strokeStyle = lc; g.beginPath(); g.moveTo(0, ly); g.lineTo(pw, ly); g.stroke(); g.setLineDash([]); }
      this.tag(Math.max(9, Math.min(mh - 9, ly)), this.fp(last.c), lc, "#fff");
      // trade lines
      for (const l of this.lines) this.drawLine(l);
      if (this.drag && this.drag.kind === "line" && this.drag.ghost != null) this.drawGhost(this.drag.line, this.drag.ghost);
      if (this.pend && this.pend.ghost != null) this.drawGhost(this.pend.line, this.pend.ghost);
      if (this.pend && !this.pend.line.bracket) this.drawLine({ ...this.pend.line, price: this.pend.price, dash: true });
      // legend
      const hi = this.mouse && this.mouse.x < pw ? Math.round(this.iOf(this.mouse.x)) : b.length - 1, k = b[Math.max(0, Math.min(b.length - 1, hi))];
      g.textBaseline = "top"; g.font = "12px ui-sans-serif,system-ui,Segoe UI"; let lx = 8;
      const leg = [[this.o.title || "", "#e6e9ef"], ["O " + this.fp(k.o), C.text], ["H " + this.fp(k.h), C.text], ["L " + this.fp(k.l), C.text], ["C " + this.fp(k.c), k.c >= k.o ? C.up : C.dn]];
      for (const [t, c] of leg) { if (!t) continue; g.fillStyle = c; g.fillText(t, lx, 6); lx += g.measureText(t).width + 10; }
      let ly2 = 22; const legs = []; calc.ema.forEach((e, i) => legs.push(["EMA " + e.n, EC[i % 4], e.v])); if (calc.vwap) legs.push([this.intraday ? "VWAP" : "VWAP 20", "#e879f9", calc.vwap]);
      if (calc.st) legs.push(["Supertrend 10,3", "#22c55e", calc.st.line]);
      g.font = "11px ui-sans-serif,system-ui"; for (const [t, c, arr] of legs) { const v = arr[Math.max(0, Math.min(b.length - 1, hi))]; g.fillStyle = c; g.fillText(t + "  " + (v ? this.fp(v) : ""), 8, ly2); ly2 += 15; }
      // crosshair
      if (this.mouse && !this.drag && this.mouse.x < pw && this.mouse.y < mh) { const { x, y } = this.mouse, xi = this.xOf(hi);
        g.setLineDash([4, 4]); g.strokeStyle = C.cross; g.beginPath(); g.moveTo(0, Math.round(y) + 0.5); g.lineTo(pw, Math.round(y) + 0.5); g.moveTo(Math.round(xi) + 0.5, 0); g.lineTo(Math.round(xi) + 0.5, mh); g.stroke(); g.setLineDash([]);
        this.tag(y, this.fp(this.pOf(y)), "#334155", "#fff");
        const tl = this.intraday ? N.fmtDay(k.t) + " " + N.fmtTime(k.t) : N.fmtDate(k.t, true); g.font = "11px ui-sans-serif,system-ui"; const tw = g.measureText(tl).width + 12;
        g.fillStyle = "#334155"; g.fillRect(xi - tw / 2, mh + this.rsiH + 1, tw, 19); g.fillStyle = "#fff"; g.textBaseline = "middle"; g.fillText(tl, xi - tw / 2 + 6, mh + this.rsiH + 11); }
      if (!this.auto) { g.fillStyle = "rgba(56,189,248,.9)"; g.font = "10px ui-sans-serif,system-ui"; g.textBaseline = "top"; g.fillText("AUTO ⟲", pw + 8, mh - 16 + this.rsiH); }
    }

    // ---- confirm before a stop loss / target / order line is moved ----
    _confirmMove(d) {
      const br = d.line.bracket, price = br ? d.ghost : d.line.price;
      const side = br && this.o.ghostSide ? this.o.ghostSide(d.line, price) : null;
      const id = br ? (side && side.kind) || "" : d.line.id || "";
      const what = /tp/.test(id) ? "target" : /sl/.test(id) ? "stop loss" : "order";
      const col = /tp/.test(id) ? "#22c55e" : /sl/.test(id) ? "#f05252" : "#facc15";
      if (!br) d.line.price = d.p0; // stays put until confirmed
      this.pend = { line: d.line, ghost: br ? price : null, price };
      const done = (ok) => { box.remove(); this.pend = null; this.dirty = true;
        if (!ok) return;
        if (br) this.o.onBracket && this.o.onBracket(d.line, price);
        else { d.line.price = price; this.o.onLineDrag && this.o.onLineDrag(d.line, price); } };
      this.host.querySelectorAll(".cask").forEach((x) => x.remove());
      const y = Math.max(40, Math.min(this.mh - 40, this.yOf(price)));
      const box = document.createElement("div"); box.className = "cask";
      box.innerHTML = `<span>Move ${what} to <b style="color:${col}">${this.fp(price)}</b>?</span><button class="y">Yes</button><button class="n">No</button>`;
      box.style.top = (y - 46) + "px"; box.style.right = (AXW + 10) + "px";
      box.querySelector(".y").onclick = () => done(true); box.querySelector(".n").onclick = () => done(false);
      this.host.appendChild(box); this.dirty = true;
    }

    // ---- drawing tools: trend line, level, demand zone, supply zone, eraser, full screen ----
    _tools() {
      const bar = document.createElement("div"); bar.className = "ctools";
      bar.innerHTML = [["trend", "╱", "Trend line"], ["hline", "─", "Horizontal level"], ["demand", "D", "Demand zone (drag a box)"], ["supply", "S", "Supply zone (drag a box)"],
        ["erase", "⌫", "Eraser: tap a drawing"], ["clear", "✕", "Clear all drawings"], ["date", "📅", "Go to a date"], ["fs", "⛶", "Full screen"]]
        .map(([k, i, t]) => `<button data-k="${k}" title="${t}" class="ct-${k}">${i}</button>`).join("");
      bar.addEventListener("pointerdown", (e) => e.stopPropagation());
      bar.onclick = (e) => { const b = e.target.closest("button"); if (!b) return; const k = b.dataset.k;
        if (k === "clear") { if (this.draws.length) { this.draws = []; this._saveDraws(); } return; }
        if (k === "fs") return this.fullscreen();
        if (k === "date") return this.pickDate();
        this._setTool(this.tool === k ? null : k); };
      this.host.appendChild(bar); this.toolbar = bar;
      this.host.addEventListener("keydown", (e) => e.key === "Escape" && this._setTool(null));
    }
    _setTool(k) { this.tool = k; if (this.toolbar) this.toolbar.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.k === k)); this.cv.style.cursor = k ? (k === "erase" ? "pointer" : "crosshair") : ""; this.dirty = true; }
    // 📅 jump to any date: scrolls there if it's loaded, or asks the screen to load it (opts.onDate)
    pickDate() {
      const old = this.host.querySelector(".cdate"); if (old) { old.remove(); return; }
      const B = this.bars, first = B.length ? N.ymd(B[0].t) : "", last = B.length ? N.ymd(B[B.length - 1].t) : "";
      const box = document.createElement("div"); box.className = "cdate";
      box.innerHTML = `<label>Go to date</label><input type="date" ${this.o.minDate || first ? `min="${this.o.minDate || first}"` : ""} ${this.o.maxDate || last ? `max="${this.o.maxDate || last}"` : ""} value="${last}"><button class="btn sm primary">Go</button><button class="btn sm ghost" data-x="1">✕</button>`;
      box.addEventListener("pointerdown", (e) => e.stopPropagation()); this.host.appendChild(box);
      const inp = box.querySelector("input"); setTimeout(() => { try { inp.showPicker && inp.showPicker(); } catch (e) {} inp.focus(); }, 30);
      box.querySelector("[data-x]").onclick = () => box.remove();
      box.querySelector(".primary").onclick = async () => { const v = inp.value; if (!v) return; box.remove();
        if (this.o.onDate && (v < first || !B.length)) { const ok = await this.o.onDate(v); if (ok !== false) this.goDate(v); return; }
        this.goDate(v); };
    }
    goDate(ymd) {
      const B = this.bars; if (!B.length) return; const t = N.dayMs(ymd); let i = B.findIndex((b) => b.t >= t); if (i < 0) i = B.length - 1;
      if (t < B[0].t - 864e5) N.toast(`This chart starts on ${N.fmtDate(B[0].t, true)}. Showing the earliest candles.`);
      const vis = this.pw / this.bw; this.right = Math.min(B.length - 1 + vis * 0.6, i + vis * 0.75); this.auto = true; this.clampRight(); this.dirty = true;
    }
    fullscreen() {
      const el = this.host.closest(".chartbox") || this.host, doc = document;
      const on = doc.fullscreenElement || el.classList.contains("cfs");
      if (on) { if (doc.fullscreenElement) doc.exitFullscreen(); el.classList.remove("cfs"); document.body.classList.remove("nofs-scroll"); return; }
      this.fsUpd && setTimeout(this.fsUpd, 50);
      if (el.requestFullscreen) el.requestFullscreen().catch(() => { el.classList.add("cfs"); document.body.classList.add("nofs-scroll"); });
      else { el.classList.add("cfs"); document.body.classList.add("nofs-scroll"); }
    }
    // Buy / lots / Sell bar that shows only while the chart is full screen. api: {info(lots)->{label, need, unit}, buy(lots), sell(lots)}
    setFsTrade(api) {
      this.fsApi = api; const box = this.host.closest(".chartbox") || this.host;
      if (!this.fsBar) { const b = document.createElement("div"); b.className = "fstrade";
        b.innerHTML = `<div class="fs-row"><button class="btn sell" data-a="S">SELL</button><div class="fs-q"><button data-q="-">−</button><span><b id="fsN">1</b><small id="fsU">lot</small></span><button data-q="+">+</button></div><button class="btn buy" data-a="B">BUY</button></div><div class="fs-play"><button class="btn fsp" data-a="P">${NIco.play}<span>PLAY</span></button><button class="btn fsn" data-a="N">${NIco.next}<span>NEXT</span></button></div><div class="fs-need" id="fsNeed"></div>`;
        b.addEventListener("pointerdown", (e) => e.stopPropagation()); box.appendChild(b); this.fsBar = b; this.fsLots = 1;
        const upd = () => { if (!this.fsApi) return; const i = this.fsApi.info(this.fsLots), pl = b.querySelector(".fs-play"), P = this.fsApi.play;
          pl.style.display = P ? "" : "none"; if (P) { const on = P.on(), x = pl.querySelector(".fsp"); if (x.dataset.on !== String(on)) { x.dataset.on = String(on); x.innerHTML = (on ? NIco.pause : NIco.play) + `<span>${on ? "PAUSE" : "PLAY"}</span>`; x.classList.toggle("on", on); } } b.querySelector("#fsN").textContent = this.fsLots; b.querySelector("#fsU").textContent = i.unit;
          if (!b.querySelector("#fsNeed").classList.contains("fs-ok")) b.querySelector("#fsNeed").textContent = `Money required ${N.rs(i.need)}${i.label ? " · " + i.label : ""}`; };
        b.onclick = (e) => { const x = e.target.closest("button"); if (!x) return;
          if (x.dataset.a === "P" || x.dataset.a === "N") { const P = this.fsApi.play; if (P) x.dataset.a === "P" ? P.toggle() : P.next(); return upd(); }
          if (x.dataset.q) { this.fsLots = Math.max(1, Math.min(500, this.fsLots + (x.dataset.q === "+" ? 1 : -1))); return upd(); }
          const msg = x.dataset.a === "B" ? this.fsApi.buy(this.fsLots) : x.dataset.a === "S" ? this.fsApi.sell(this.fsLots) : null; upd();
          // toasts and pop-ups sit outside a full-screen chart: say it here, and leave full screen if a pop-up needs an answer
          if (msg) { const n = b.querySelector("#fsNeed"); n.textContent = msg; n.classList.add("fs-ok"); clearTimeout(this.fsT); this.fsT = setTimeout(() => { n.classList.remove("fs-ok"); upd(); }, 2500); }
          setTimeout(() => { if (document.querySelector(".modal-wrap") && document.fullscreenElement) document.exitFullscreen(); }, 60); };
        this.fsUpd = upd; setInterval(() => { if (document.fullscreenElement === box || box.classList.contains("cfs")) upd(); }, 1000); }
      this.fsUpd();
    }
    setDrawKey(key) { this.drawKey = key; this.draws = key ? N.load("dr:" + key, []) : []; this.dirty = true; }
    _saveDraws() { if (this.drawKey) N.save("dr:" + this.drawKey, this.draws.slice(-60)); this.dirty = true; }
    // time <-> fractional bar index, so drawings stay put when the timeframe changes
    _iOfT(t) { const b = this.bars, n = b.length; if (!n) return 0; if (t <= b[0].t) return 0;
      if (t >= b[n - 1].t) { const dt = n > 1 ? b[n - 1].t - b[n - 2].t : 6e4; return n - 1 + (t - b[n - 1].t) / dt; }
      let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (b[m].t <= t) lo = m; else hi = m; }
      return lo + (t - b[lo].t) / ((b[hi].t - b[lo].t) || 1); }
    _tOfI(i) { const b = this.bars, n = b.length; if (!n) return 0; if (i <= 0) return b[0].t;
      if (i >= n - 1) { const dt = n > 1 ? b[n - 1].t - b[n - 2].t : 6e4; return b[n - 1].t + (i - (n - 1)) * dt; }
      const f = Math.floor(i); return b[f].t + (i - f) * (b[f + 1].t - b[f].t); }
    _tp(p) { return { t: this._tOfI(this.iOf(p.x)), p: this.tk(this.pOf(p.y)) }; }
    _toolDown(p) {
      const k = this.tool, pt = this._tp(p);
      if (k === "hline") { this.draws.push({ k, a: pt, b: pt }); this._saveDraws(); this._setTool(null); return; }
      if (k === "erase") { const i = this._hitDraw(p); if (i >= 0) { this.draws.splice(i, 1); this._saveDraws(); } return; }
      this.draft = { k, a: pt, b: pt }; this.drag = { kind: "draw" };
    }
    _hitDraw(p) {
      let best = -1, bd = 10;
      this.draws.forEach((d, i) => {
        const x1 = this.xOf(this._iOfT(d.a.t)), y1 = this.yOf(d.a.p), x2 = this.xOf(this._iOfT(d.b.t)), y2 = this.yOf(d.b.p); let dist;
        if (d.k === "hline") dist = Math.abs(p.y - y1);
        else if (d.k === "trend") { const dx = x2 - x1, dy = y2 - y1, L = dx * dx + dy * dy || 1, u = Math.max(0, Math.min(1, ((p.x - x1) * dx + (p.y - y1) * dy) / L)); dist = Math.hypot(p.x - (x1 + u * dx), p.y - (y1 + u * dy)); }
        else dist = p.x >= Math.min(x1, x2) && p.y >= Math.min(y1, y2) && p.y <= Math.max(y1, y2) ? 0 : 99;
        if (dist < bd) { bd = dist; best = i; } });
      return best;
    }
    _drawDrawings(g) {
      const all = this.draft ? this.draws.concat([this.draft]) : this.draws; if (!all.length) return;
      const pw = this.pw;
      for (const d of all) {
        const x1 = this.xOf(this._iOfT(d.a.t)), y1 = this.yOf(d.a.p), x2 = this.xOf(this._iOfT(d.b.t)), y2 = this.yOf(d.b.p);
        g.setLineDash([]); g.lineWidth = 1.6;
        if (d.k === "trend") { g.strokeStyle = "#e2e8f0"; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
          g.fillStyle = "#e2e8f0"; [[x1, y1], [x2, y2]].forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 3, 0, 6.3); g.fill(); }); }
        else if (d.k === "hline") { g.strokeStyle = "#a78bfa"; g.beginPath(); g.moveTo(0, Math.round(y1) + 0.5); g.lineTo(pw, Math.round(y1) + 0.5); g.stroke();
          g.font = "600 10px ui-sans-serif,system-ui"; g.fillStyle = "#a78bfa"; g.textBaseline = "bottom"; g.fillText(this.fp(d.a.p), 6, y1 - 3); }
        else { const dem = d.k === "demand", top = Math.min(y1, y2), hh = Math.abs(y2 - y1), x0 = Math.min(x1, x2);
          g.fillStyle = dem ? "rgba(34,197,94,.14)" : "rgba(240,82,82,.14)"; g.fillRect(x0, top, pw - x0, hh);
          g.strokeStyle = dem ? "rgba(34,197,94,.75)" : "rgba(240,82,82,.75)"; g.lineWidth = 1; g.strokeRect(Math.round(x0) + 0.5, Math.round(top) + 0.5, pw - x0, hh);
          g.font = "700 10px ui-sans-serif,system-ui"; g.fillStyle = dem ? "#4ade80" : "#f87171"; g.textBaseline = "top"; g.fillText(dem ? "DEMAND" : "SUPPLY", x0 + 5, top + 3); }
      }
    }
    tag(y, text, bg, fg) { const g = this.ctx; g.font = "11px ui-sans-serif,system-ui"; g.fillStyle = bg; g.fillRect(this.pw, y - 9, AXW, 18); g.fillStyle = fg; g.textBaseline = "middle"; g.fillText(text, this.pw + 5, y); }
    drawLine(l) {
      const g = this.ctx, pw = this.pw, mh = this.mh; let y = this.yOf(l.price); const off = y < 10 ? -1 : y > mh - 10 ? 1 : 0; y = Math.max(10, Math.min(mh - 10, y));
      // the label is an outlined box with no fill, so candles behind it stay visible; the line stops at the box edges
      const txt = (off ? (off < 0 ? "▲ " : "▼ ") : "") + (l.label || ""); g.font = "600 11px ui-sans-serif,system-ui"; const tw = g.measureText(txt).width + 26, x = pw - tw - 8, yy = Math.round(y) + 0.5;
      g.strokeStyle = l.color; g.lineWidth = l.bold ? 2 : 1.3; g.setLineDash(l.dash ? [6, 4] : []);
      if (!off) { g.beginPath(); g.moveTo(0, yy); g.lineTo(x - 2, yy); g.moveTo(x + tw + 2, yy); g.lineTo(pw, yy); g.stroke(); }
      g.setLineDash([]); g.lineWidth = 1.2; roundRect(g, x + 0.5, Math.round(y - 10) + 0.5, tw, 20, 5); g.stroke(); g.lineWidth = 1;
      g.save(); g.shadowColor = "rgba(0,0,0,.95)"; g.shadowBlur = 3; g.fillStyle = l.color; g.textBaseline = "middle"; g.fillText(txt, x + 18, y); g.restore();
      if (l.draggable || l.bracket) { g.fillStyle = l.color; g.globalAlpha = 0.8; for (let k = 0; k < 3; k++) { g.fillRect(x + 6, y - 5 + k * 4, 7, 1.6); } g.globalAlpha = 1; }
      this.tag(y, this.fp(l.price), l.color, "#0a0e15");
    }
    drawGhost(l, price) {
      const side = this.o.ghostSide ? this.o.ghostSide(l, price) : null; if (!side) return;
      this.drawLine({ price, color: side.color, label: side.label, dash: true });
    }
  }
  function niceStep(r) { const p = Math.pow(10, Math.floor(Math.log10(r))), n = r / p; return (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * p; }
  function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  window.NChart = NChart;

  // Shared bracket logic (used by Trade and Practice): lines for a position + drag rules
  window.Bracket = {
    // money: optional formatter for the ₹ amounts on the lines (crypto shows them in $)
    lines(pos, ltp, money) {
      if (!pos) return [];
      const M = money || N.srs, L = [], q = pos.qty, s = pos.side === "B" ? 1 : -1, pnl = (p) => (p - pos.avg) * q * s * (pos.mult || 1);
      L.push({ id: "entry", price: pos.avg, color: "#facc15", bracket: true, bold: true, label: `${pos.side === "B" ? "BUY" : "SELL"} ${q} @ ${N.px(pos.avg)}  ${M(pnl(ltp))}  · drag for SL/TP` });
      if (pos.sl != null) L.push({ id: "sl", price: pos.sl, color: "#f05252", draggable: true, label: `SL ${M(pnl(pos.sl))}` });
      if (pos.tp != null) L.push({ id: "tp", price: pos.tp, color: "#22c55e", draggable: true, label: `Target ${M(pnl(pos.tp))}` });
      return L;
    },
    // dragging out of entry: towards profit = target, towards loss = stop
    ghost(pos, price, money) { if (!pos) return null; const M = money || N.srs, s = pos.side === "B" ? 1 : -1, prof = (price - pos.avg) * s > 0, pl = (price - pos.avg) * s * pos.qty * (pos.mult || 1);
      return prof ? { kind: "tp", color: "#22c55e", label: `Target ${M(pl)}` } : { kind: "sl", color: "#f05252", label: `SL ${M(pl)}` }; },
    // validate a new SL/TP price against the current price; returns error text or null
    check(pos, kind, price, ltp) {
      const long = pos.side === "B";
      if (kind === "sl" && (long ? price >= ltp : price <= ltp)) return `Stop loss must be ${long ? "below" : "above"} the current price ${N.px(ltp)}`;
      if (kind === "tp" && (long ? price <= ltp : price >= ltp)) return `Target must be ${long ? "above" : "below"} the current price ${N.px(ltp)}`;
      return null;
    },
  };
})();
