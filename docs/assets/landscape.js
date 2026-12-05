(async () => {
  await PA.init();
  const occs = await PA.load("data/occupations.json");
  const res = await PA.load("data/results.json");
  const byCode = Object.fromEntries(occs.map((o) => [o.code, o]));
  const hp = PA.hashParams();
  const KEYS = Object.keys(PA.TECH);
  const state = {
    tech: KEYS.includes(hp.get("tech")) ? hp.get("tech") : "ai",
    code: hp.get("code") || null,
    ai: hp.get("ai") === "aip" ? "aip" : "ai",
  };
  PA.seg(document.getElementById("seg-tech"), KEYS.map((k) => [k, PA.TECH_SHORT[k]]), state.tech, (v) => { state.tech = v; draw(); });
  PA.seg(document.getElementById("seg-ai"), [["ai", "Current AI"], ["aip", "Prospective AI"]], state.ai, (v) => { state.ai = v; drawShift(); });
  const picker = PA.combo(document.getElementById("picker"), occs, (code) => { state.code = code; draw(); drawShift(); }, "Highlight an occupation…");
  if (state.code && byCode[state.code]) picker.set(byCode[state.code].title);

  const LABELS = {
    past: ["43-3031.00", "53-7051.00", "41-2011.00", "13-1051.00", "11-1021.00"],
    robeq: ["53-7051.00", "35-9021.00", "51-6011.00", "53-3033.00"],
    soft: ["13-1051.00", "43-3031.00", "41-2011.00", "31-9092.00"],
    ai: ["15-1252.00", "43-4051.00", "23-2011.00", "11-3031.00", "29-1224.00", "27-3042.00"],
    aip: ["15-1252.00", "23-2011.00", "41-2011.00", "29-1224.00", "27-3042.00"],
  };

  function shares() {
    const s = res.shares[state.tech];
    const root = document.getElementById("shares");
    root.replaceChildren();
    const tile = (label, color, v) => {
      const d = PA.el("div", { class: "stat" });
      const l = PA.el("div", { class: "label" }); const sw = PA.el("span", { class: "sw" }); sw.style.background = color; l.append(sw, label);
      d.append(l, PA.el("div", { class: "value" }, PA.fmt.pct(v)), PA.el("div", { class: "sub" }, "of employment"));
      root.appendChild(d);
    };
    tile("Core-tilted: commoditization", PA.css("--core"), s.core);
    tile("Periphery-tilted: winner-take-all", PA.css("--peri"), s.peri);
    tile("Neither (no task exposed)", PA.css("--track"), 1 - s.core - s.peri);
  }

  function scatter(root, pts, opt) {
    root.replaceChildren();
    const W = root.clientWidth || 800, H = Math.min(620, Math.max(360, W * 0.72));
    const m = { t: 12, r: 16, b: 46, l: 54 };
    const svg = d3.select(root).append("svg").attr("width", W).attr("height", H).attr("role", "img").attr("aria-label", opt.aria);
    const x = d3.scaleLinear().domain(opt.xdom).range([m.l, W - m.r]);
    const y = d3.scaleLinear().domain(opt.ydom).range([H - m.b, m.t]);
    if (opt.axes !== false) {
      svg.append("g").selectAll("line").data(y.ticks(6)).join("line").attr("class", "gridline").attr("x1", m.l).attr("x2", W - m.r).attr("y1", y).attr("y2", y);
      svg.append("g").attr("class", "axis").attr("transform", `translate(0,${H - m.b})`).call(d3.axisBottom(x).ticks(6).tickSizeOuter(0));
      svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(6).tickSizeOuter(0));
      svg.append("text").attr("x", (m.l + W - m.r) / 2).attr("y", H - 8).attr("text-anchor", "middle").attr("font-size", 13).text(opt.xlab);
      svg.append("text").attr("transform", `translate(14,${(m.t + H - m.b) / 2}) rotate(-90)`).attr("text-anchor", "middle").attr("font-size", 13).text(opt.ylab);
    }
    if (opt.ref) opt.ref(svg, x, y, W, H, m);
    const emax = d3.max(pts, (p) => p.o.emp);
    const r = d3.scaleSqrt().domain([0, emax]).range([0, Math.min(18, W / 45)]);
    const sorted = pts.slice().sort((a, b) => b.o.emp - a.o.emp);
    const surface = PA.css("--surface");
    svg.append("g").selectAll("circle").data(sorted).join("circle")
      .attr("cx", (p) => x(p.x)).attr("cy", (p) => y(p.y)).attr("r", (p) => Math.max(2.2, r(p.o.emp)))
      .attr("fill", (p) => p.color).attr("stroke", surface).attr("stroke-width", 1)
      .attr("opacity", state.code ? 0.35 : 0.92);
    // Labels: a few named occupations, plus the highlighted one.
    const named = new Set(opt.labels || []);
    if (state.code) named.add(state.code);
    // The highlighted job is labelled first; other labels that would overprint a placed one are skipped.
    const lab = pts.filter((p) => named.has(p.o.code)).sort((a, b) => (b.o.code === state.code) - (a.o.code === state.code));
    const g = svg.append("g"), placed = [];
    const hits = (b) => placed.some((q) => b.x < q.x + q.width + 2 && q.x < b.x + b.width + 2 && b.y < q.y + q.height && q.y < b.y + b.height);
    for (const p of lab) {
      const hl = p.o.code === state.code;
      if (hl) g.append("circle").attr("cx", x(p.x)).attr("cy", y(p.y)).attr("r", Math.max(5, r(p.o.emp)) + 3).attr("fill", "none").attr("stroke", PA.css("--ink")).attr("stroke-width", 2);
      const right = x(p.x) < W * 0.7;
      g.append("text").attr("x", x(p.x) + (right ? 1 : -1) * (Math.max(4, r(p.o.emp)) + 5)).attr("y", y(p.y) + 4)
        .attr("text-anchor", right ? "start" : "end").attr("font-size", hl ? 14 : 13).attr("font-weight", hl ? 600 : 400)
        .style("fill", hl ? PA.css("--ink") : PA.css("--ink-2")).style("paint-order", "stroke").style("stroke", surface).style("stroke-width", 3)
        .text(p.o.title.length > 38 ? p.o.title.slice(0, 36) + "…" : p.o.title);
      const t = g.node().lastChild, b = t.getBBox();
      if (!hl && hits(b)) t.remove(); else placed.push(b);
    }
    // Nearest-point hover layer.
    const del = d3.Delaunay.from(pts, (p) => x(p.x), (p) => y(p.y));
    const ring = svg.append("circle").attr("fill", "none").attr("stroke", PA.css("--ink")).attr("stroke-width", 1.5).attr("r", 0);
    svg.append("rect").attr("x", 0).attr("y", 0).attr("width", W).attr("height", H).attr("fill", "transparent").style("cursor", "pointer")
      .on("pointermove", (e) => {
        const [mx, my] = d3.pointer(e); const i = del.find(mx, my); const p = pts[i];
        if (Math.hypot(x(p.x) - mx, y(p.y) - my) > 40) { ring.attr("r", 0); PA.untip(); return; }
        ring.attr("cx", x(p.x)).attr("cy", y(p.y)).attr("r", Math.max(5, r(p.o.emp)) + 2);
        PA.tip(e, p.o.title, opt.tipRows(p), "Click to open the job");
      })
      .on("pointerleave", () => { ring.attr("r", 0); PA.untip(); })
      .on("click", (e) => {
        const [mx, my] = d3.pointer(e); const p = pts[del.find(mx, my)];
        if (Math.hypot(x(p.x) - mx, y(p.y) - my) > 40) return;          // a click on empty space opens nothing
        location.href = `job.html#code=${p.o.code}`;
      });
  }

  function draw() {
    PA.setHash({ tech: state.tech, ai: state.ai, ...(state.code ? { code: state.code } : {}) });
    shares();
    const k = state.tech;
    const root = document.getElementById("chart");
    const tipRows = (p) => [[PA.css("--core"), PA.fmt.x2(p.o.e[k][0]), "core exposure"], [PA.css("--peri"), PA.fmt.x2(p.o.e[k][1]), "peripheral exposure"], [null, PA.fmt.int(p.o.emp), "workers"]];
    document.getElementById("chart-title").textContent = `${PA.TECH[k]}: core against peripheral exposure`;
    document.getElementById("chart-sub").textContent = "923 O*NET occupations. The diagonal marks equal core and peripheral exposure.";
    const pts = occs.map((o) => ({ o, x: o.e[k][0], y: o.e[k][1], color: PA.tiltColor(o.e[k][0], o.e[k][1]) }));
    const mx = Math.max(1.0, d3.max(pts, (p) => Math.max(p.x, p.y))) * 1.03;
    scatter(root, pts, {
      xdom: [0, mx], ydom: [0, mx], xlab: "Core exposure", ylab: "Peripheral exposure", labels: LABELS[k], tipRows,
      aria: `Scatter of core against peripheral exposure to ${PA.TECH[k]}`,
      ref: (svg, x, y) => {
        svg.append("line").attr("x1", x(0)).attr("y1", y(0)).attr("x2", x(mx)).attr("y2", y(mx)).attr("stroke", PA.css("--axis")).attr("stroke-width", 1.5);
        PA.endLabel(svg, x(mx * 0.2), y(mx * 0.93), "Periphery exposed → winner-take-all", "peri");
        PA.endLabel(svg, x(mx * 0.97), y(mx * 0.06), "Core exposed → commoditization", "core", "end");
      },
    });
  }

  function drawShift() {
    PA.setHash({ ai: state.ai });
    const a = state.ai;
    const pts = occs.map((o) => ({ o, x: o.e.past[0] - o.e.past[1], y: o.e[a][0] - o.e[a][1], color: PA.tiltColor(o.e[a][0], o.e[a][1]) }));
    const lim = d3.max(pts, (p) => Math.max(Math.abs(p.x), Math.abs(p.y))) * 1.04;
    scatter(document.getElementById("shift"), pts, {
      xdom: [-lim, lim], ydom: [-lim, lim], xlab: "Past automation: core minus peripheral exposure", ylab: `${PA.TECH[a]}: core minus peripheral`,
      labels: ["27-3042.00", "15-1252.00", "23-2011.00", "43-3031.00", "11-3031.00", "13-1111.00"],
      aria: "Tilt under past automation against tilt under AI",
      tipRows: (p) => [[null, (p.x >= 0 ? "+" : "") + p.x.toFixed(2), "past tilt"], [null, (p.y >= 0 ? "+" : "") + p.y.toFixed(2), "AI tilt"]],
      ref: (svg, x, y, W, H, m) => {
        const ax = PA.css("--axis");
        svg.append("line").attr("x1", x(0)).attr("x2", x(0)).attr("y1", m.t).attr("y2", H - m.b).attr("stroke", ax).attr("stroke-width", 1.5);
        svg.append("line").attr("y1", y(0)).attr("y2", y(0)).attr("x1", m.l).attr("x2", W - m.r).attr("stroke", ax).attr("stroke-width", 1.5);
        const q = (tx, ty, anchor, text) => svg.append("text").attr("x", x(tx)).attr("y", y(ty)).attr("text-anchor", anchor).attr("font-size", 13).style("font-weight", 600).style("fill", PA.css("--ink-2")).text(text);
        q(-lim * 0.96, lim * 0.92, "start", "Winner-take-all then, commoditization now");
        q(lim * 0.96, lim * 0.92, "end", "Commoditization then and now");
        q(-lim * 0.96, -lim * 0.95, "start", "Winner-take-all then and now");
        q(lim * 0.96, -lim * 0.95, "end", "Commoditization then, winner-take-all now");
      },
    });
  }

  draw(); drawShift();
  let t; window.addEventListener("resize", () => { clearTimeout(t); t = setTimeout(() => { draw(); drawShift(); }, 150); });
  document.addEventListener("pa-theme", () => { draw(); drawShift(); });
})();
