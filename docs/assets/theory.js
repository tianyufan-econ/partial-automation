(async () => {
  await PA.init();

  // ------------------------------------------------------------------ picture 1: coreness
  function figCore() {
    const root = document.getElementById("fig-core"); root.replaceChildren();
    const W = root.clientWidth || 440, H = 240, m = { t: 10, r: 16, b: 34, l: 112 };
    const x = d3.scaleLinear().domain([1, 0]).range([m.l, W - m.r]);
    const y = d3.scaleLinear().domain([0, 2.7]).range([H - m.b, m.t]);
    const svg = d3.select(root).append("svg").attr("width", W).attr("height", H).attr("role", "img")
      .attr("aria-label", "Log productivity of a high- and a low-skilled worker across components; the gap widens toward the core");
    const xs = d3.range(0, 1.0001, 0.02);
    const hi = (v) => 0.2 + 2.3 * v, lo = (v) => 0.1 + 0.9 * v;
    svg.append("path").attr("d", d3.area().x((v) => x(v)).y0((v) => y(lo(v))).y1((v) => y(hi(v)))(xs)).attr("fill", PA.css("--core-wash"));
    svg.append("path").attr("d", d3.line().x((v) => x(v)).y((v) => y(hi(v)))(xs)).attr("stroke", PA.css("--ink")).attr("stroke-width", 2).attr("fill", "none");
    svg.append("path").attr("d", d3.line().x((v) => x(v)).y((v) => y(lo(v)))(xs)).attr("stroke", PA.css("--muted")).attr("stroke-width", 2).attr("fill", "none");
    svg.append("text").attr("x", x(1) - 8).attr("text-anchor", "end").attr("y", y(hi(1)) + 4).attr("font-size", 13).style("fill", PA.css("--ink")).text("High-skilled");
    svg.append("text").attr("x", x(1) - 8).attr("text-anchor", "end").attr("y", y(lo(1)) + 4).attr("font-size", 13).text("Low-skilled");
    svg.append("text").attr("x", x(0.78)).attr("y", y((hi(0.78) + lo(0.78)) / 2) + 4).attr("text-anchor", "middle").attr("font-size", 13).style("fill", PA.css("--ink-2")).style("font-weight", 600).text("skill gap");
    svg.append("line").attr("x1", m.l).attr("x2", W - m.r).attr("y1", H - m.b).attr("y2", H - m.b).attr("stroke", PA.css("--axis"));
    svg.append("line").attr("x1", m.l).attr("x2", m.l).attr("y1", m.t).attr("y2", H - m.b).attr("stroke", PA.css("--axis"));
    svg.append("text").attr("transform", `translate(14,${(m.t + H - m.b) / 2}) rotate(-90)`).attr("text-anchor", "middle").attr("font-size", 13).text("log productivity");
    PA.endLabel(svg, W - m.r, H - 10, "periphery", "peri", "end");
    PA.endLabel(svg, m.l, H - 10, "core", "core");
    svg.append("text").attr("x", (m.l + W - m.r) / 2).attr("y", H - 10).attr("text-anchor", "middle").attr("font-size", 13).text("components of the job");
  }

  // ------------------------------------------------------------------ the model (assets/model.js)
  const { NX, NA, A0, A1, AS, solve } = PAmodel;

  // ------------------------------------------------------------------ pictures 2 and 3
  const pct = (v) => 100 * (Math.exp(v) - 1);
  const fmtp = (v) => `${v > 1e-9 ? "+" : v < -1e-9 ? "−" : ""}${Math.abs(pct(v)).toFixed(1)}%`;
  const COLOR = { core: "--core", peri: "--peri" };

  function drawDeleg(type, sol) {
    const root = document.getElementById("deleg-" + type); root.replaceChildren();
    const W = root.clientWidth || 440, H = 230, m = { t: 8, r: 10, b: 34, l: 86 };
    const x = d3.scaleLinear().domain([1, 0]).range([m.l, W - m.r]);
    const y = d3.scaleLinear().domain([A0, A1]).range([H - m.b, m.t]);
    const svg = d3.select(root).append("svg").attr("width", W).attr("height", H).attr("role", "img").attr("aria-label", `Components handed over by workers of each skill under a ${type === "core" ? "core" : "peripheral"} technology`);
    const rowH = (y(A0) - y(A1)) / (NA - 1), color = PA.css(COLOR[type]);
    svg.append("rect").attr("x", x(sol.T.hi)).attr("width", x(sol.T.lo) - x(sol.T.hi)).attr("y", m.t).attr("height", H - m.b - m.t).attr("fill", PA.css("--surface-2"));
    sol.deleg.forEach((xs, i) => {
      if (!xs.length) return;
      const x0 = d3.min(xs) - 0.5 / NX, x1 = d3.max(xs) + 0.5 / NX;
      svg.append("rect").attr("x", x(x1)).attr("width", x(x0) - x(x1)).attr("y", y(AS[i]) - rowH / 2).attr("height", rowH + 0.5).attr("fill", color);
    });
    svg.append("line").attr("x1", m.l).attr("x2", W - m.r).attr("y1", H - m.b).attr("y2", H - m.b).attr("stroke", PA.css("--axis"));
    PA.endLabel(svg, W - m.r, H - 10, "periphery", "peri", "end");
    PA.endLabel(svg, m.l, H - 10, "core", "core");
    svg.append("text").attr("x", (m.l + W - m.r) / 2).attr("y", H - 10).attr("text-anchor", "middle").attr("font-size", 13).text("components");
    svg.append("text").attr("x", m.l - 8).attr("y", y(A1) + 10).attr("text-anchor", "end").attr("font-size", 13).text("most skilled");
    svg.append("text").attr("x", m.l - 8).attr("y", y(A0)).attr("text-anchor", "end").attr("font-size", 13).text("generalists");
    svg.append("text").attr("x", x((sol.T.lo + sol.T.hi) / 2)).attr("y", type === "core" ? m.t + 14 : H - m.b - 8).attr("text-anchor", "middle").attr("font-size", 13).style("fill", PA.css("--muted")).text("technology can reach");
  }

  function drawWage(type, sol, ydom) {
    const root = document.getElementById("wage-" + type); root.replaceChildren();
    const W = root.clientWidth || 440, H = 240, m = { t: 10, r: 12, b: 34, l: 46 };
    const x = d3.scaleLinear().domain([A0, A1]).range([m.l, W - m.r]);
    const y = d3.scaleLinear().domain(ydom).nice().range([H - m.b, m.t]);
    const color = PA.css(COLOR[type]);
    const svg = d3.select(root).append("svg").attr("width", W).attr("height", H).attr("role", "img").attr("aria-label", `Real wage change across skill under ${type === "core" ? "core" : "peripheral"} automation`);
    svg.append("g").selectAll("line").data(y.ticks(5)).join("line").attr("class", "gridline").attr("x1", m.l).attr("x2", W - m.r).attr("y1", y).attr("y2", y);
    svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickFormat((v) => v + "%").tickSizeOuter(0));
    svg.append("line").attr("x1", m.l).attr("x2", W - m.r).attr("y1", y(0)).attr("y2", y(0)).attr("stroke", PA.css("--axis")).attr("stroke-width", 1.5);
    svg.append("path").attr("d", d3.line().x((a) => x(a)).y((a, i) => y(pct(sol.Pi[i])))(AS)).attr("stroke", PA.css("--muted")).attr("stroke-width", 2).attr("stroke-dasharray", "6 4").attr("fill", "none");
    svg.append("path").attr("d", d3.line().x((a) => x(a)).y((a, i) => y(pct(sol.net[i])))(AS)).attr("stroke", color).attr("stroke-width", 3).attr("fill", "none");
    svg.append("circle").attr("cx", x(A1)).attr("cy", y(pct(sol.net[NA - 1]))).attr("r", 4.5).attr("fill", color).attr("stroke", PA.css("--surface")).attr("stroke-width", 2);
    svg.append("text").attr("x", m.l).attr("y", H - 10).attr("font-size", 13).text("generalists");
    svg.append("text").attr("x", W - m.r).attr("y", H - 10).attr("text-anchor", "end").attr("font-size", 13).text("most skilled");
    svg.append("text").attr("x", (m.l + W - m.r) / 2).attr("y", H - 10).attr("text-anchor", "middle").attr("font-size", 13).text("skill");
    const cross = svg.append("line").attr("stroke", PA.css("--axis")).attr("y1", m.t).attr("y2", H - m.b).attr("opacity", 0);
    svg.append("rect").attr("x", m.l).attr("y", m.t).attr("width", W - m.l - m.r).attr("height", H - m.t - m.b).attr("fill", "transparent")
      .on("pointermove", (ev) => {
        const [mx] = d3.pointer(ev); const i = Math.max(0, Math.min(NA - 1, Math.round((x.invert(mx) - A0) / (A1 - A0) * (NA - 1))));
        cross.attr("x1", x(AS[i])).attr("x2", x(AS[i])).attr("opacity", 1);
        PA.tip(ev, i === 0 ? "Generalists" : `Skill ${Math.round(100 * i / (NA - 1))}% of the way to the top`, [
          [color, fmtp(sol.net[i]), "real wage change"], [PA.css("--muted"), fmtp(sol.Pi[i]), "productivity gain at fixed prices"], [null, fmtp(sol.dlnp), "change in the job's price"]]);
      })
      .on("pointerleave", () => { cross.attr("opacity", 0); PA.untip(); });
    const trio = document.getElementById("trio-" + type); trio.replaceChildren();
    for (const [l, v] of [["Generalists' productivity", sol.Pi[0]], ["The job's price", sol.dlnp], ["Top incumbents' real wage", sol.net[NA - 1]]]) {
      const d = PA.el("div"); d.append(PA.el("span", { class: "l" }, l), PA.el("span", { class: "v" }, fmtp(v))); trio.appendChild(d);
    }
  }

  const cap = document.getElementById("cap");
  function update() {
    const sols = { core: solve("core", +cap.value), peri: solve("peri", +cap.value) };
    const vals = Object.values(sols).flatMap((s) => [...s.Pi, ...s.net]).map(pct);   // one vertical scale for both panels
    const ydom = [Math.min(-1, d3.min(vals)), Math.max(1, d3.max(vals))];
    for (const t of ["core", "peri"]) { drawDeleg(t, sols[t]); drawWage(t, sols[t], ydom); }
    const leg = document.getElementById("wage-legend"); leg.replaceChildren();
    for (const [style, l] of [["solid", "Real wage change, after the job's price adjusts"], ["dashed", "Productivity gain at fixed prices"]]) {
      const k = PA.el("span", { class: "key" }); const sw = PA.el("span", { class: "sw line" });
      sw.style.background = "none"; sw.style.height = "0"; sw.style.borderTop = `2px ${style} ${style === "solid" ? PA.css("--ink") : PA.css("--muted")}`;
      k.append(sw, l); leg.appendChild(k);
    }
  }
  // The same control sits above both figures; moving either moves both.
  const cap2 = document.getElementById("cap2");
  cap.addEventListener("input", () => { cap2.value = cap.value; update(); });
  cap2.addEventListener("input", () => { cap.value = cap2.value; update(); });
  const draw = () => { figCore(); update(); };
  draw();
  let t; window.addEventListener("resize", () => { clearTimeout(t); t = setTimeout(draw, 150); });
  document.addEventListener("pa-theme", draw);
  window.__paModel = { solve, AS };   // exposed for checking
})();
