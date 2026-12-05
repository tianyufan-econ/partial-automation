(async () => {
  await PA.init();
  const [fams, idx] = await Promise.all([PA.load("data/families.json"), PA.load("data/tasks_index.json")]);
  const CLASS = { ROB: "Robotics", EQUIP: "Dedicated equipment", SOFT: "Deterministic software", AI: "Artificial intelligence" };
  // Core on the left, as on every page: the axis runs from high coreness to low, over the range of the dots
  // (families and technology groups) with a little room at each end.
  const lo = d3.min(fams, (f) => f.mc), hi = d3.max(fams, (f) => f.mc), pad = 0.04;
  const XDOM = [Math.min(1, Math.ceil((hi + pad) * 20) / 20), Math.max(0, Math.floor((lo - pad) * 20) / 20)];

  function axisRow(svg, x, y0, H, m, W) {
    svg.append("line").attr("x1", x(0.5)).attr("x2", x(0.5)).attr("y1", m.t).attr("y2", H - m.b).attr("stroke", PA.css("--axis")).attr("stroke-width", 1.5);
    svg.append("g").attr("class", "axis").attr("transform", `translate(0,${H - m.b})`).call(d3.axisBottom(x).ticks(6).tickSizeOuter(0));
    PA.endLabel(svg, x(XDOM[0]), H - 6, "core: commoditization", "core");
    PA.endLabel(svg, x(XDOM[1]), H - 6, "periphery: winner-take-all", "peri", "end");
  }

  function groups() {
    const root = document.getElementById("groups"); root.replaceChildren();
    const rows = Object.keys(PA.TECH).map((k) => {
      const cs = idx.filter((r) => PA.exposed(r[3], k)).map((r) => r[2]);
      return { k, label: PA.TECH[k], mc: d3.mean(cs), n: cs.length };
    });
    const W = root.clientWidth || 800, lw = Math.min(260, W * 0.36), rowH = 34, m = { t: 6, r: 20, b: 40, l: lw };
    const H = m.t + rows.length * rowH + m.b;
    const x = d3.scaleLinear().domain(XDOM).range([m.l, W - m.r]);
    const svg = d3.select(root).append("svg").attr("width", W).attr("height", H).attr("role", "img").attr("aria-label", "Mean coreness of exposed tasks by technology group");
    axisRow(svg, x, 0, H, m, W);
    const surface = PA.css("--surface");
    rows.forEach((r, i) => {
      const cy = m.t + i * rowH + rowH / 2;
      svg.append("line").attr("class", "gridline").attr("x1", m.l).attr("x2", W - m.r).attr("y1", cy).attr("y2", cy);
      svg.append("text").attr("x", m.l - 10).attr("y", cy + 4).attr("text-anchor", "end").attr("font-size", 13.5).style("fill", PA.css("--ink")).text(r.label);
      svg.append("circle").attr("cx", x(r.mc)).attr("cy", cy).attr("r", 7).attr("fill", PA.corenessColor(r.mc)).attr("stroke", surface).attr("stroke-width", 2);
      svg.append("text").attr("x", x(r.mc) + (r.mc > 0.5 ? -12 : 12)).attr("y", cy + 4).attr("text-anchor", r.mc > 0.5 ? "end" : "start").attr("font-size", 13).text(`${r.mc.toFixed(2)} (${r.n.toLocaleString("en-US")} tasks)`);
    });
  }

  function families() {
    const root = document.getElementById("fams"); root.replaceChildren();
    const W = root.clientWidth || 800, narrow = W < 640, lw = narrow ? 0 : Math.min(330, W * 0.4);
    const rowH = narrow ? 44 : 26, m = { t: 6, r: 20, b: 40, l: narrow ? 16 : lw };
    const order = ["ROB", "EQUIP", "SOFT", "AI"];
    const rows = [];
    for (const c of order) {
      rows.push({ head: CLASS[c] });
      fams.filter((f) => f.cls === c).sort((a, b) => a.mc - b.mc).forEach((f) => rows.push(f));
    }
    const H = m.t + rows.length * rowH + m.b;
    const x = d3.scaleLinear().domain(XDOM).range([m.l, W - m.r]);
    const r = d3.scaleSqrt().domain([0, d3.max(fams, (f) => f.n)]).range([3, 13]);
    const svg = d3.select(root).append("svg").attr("width", W).attr("height", H).attr("role", "img").attr("aria-label", "Mean coreness of tasks by technology family");
    axisRow(svg, x, 0, H, m, W);
    const surface = PA.css("--surface");
    rows.forEach((f, i) => {
      const cy = m.t + i * rowH + rowH / 2;
      if (f.head) {
        svg.append("text").attr("x", narrow ? m.l : 0).attr("y", cy + 5).attr("font-size", 13).style("font-weight", 600).style("fill", PA.css("--ink-2")).text(f.head);
        return;
      }
      svg.append("line").attr("class", "gridline").attr("x1", m.l).attr("x2", W - m.r).attr("y1", cy).attr("y2", cy);
      const label = f.label.length > 52 ? f.label.slice(0, 50) + "…" : f.label;
      if (narrow) svg.append("text").attr("x", m.l).attr("y", cy - 9).attr("font-size", 13).style("fill", PA.css("--ink")).text(label);
      else svg.append("text").attr("x", m.l - 10).attr("y", cy + 4).attr("text-anchor", "end").attr("font-size", 13).style("fill", PA.css("--ink")).text(label);
      const g = svg.append("g").style("cursor", "pointer");
      g.append("circle").attr("cx", x(f.mc)).attr("cy", cy).attr("r", Math.max(12, r(f.n) + 4)).attr("fill", "transparent");
      g.append("circle").attr("cx", x(f.mc)).attr("cy", cy).attr("r", r(f.n)).attr("fill", PA.corenessColor(f.mc)).attr("stroke", surface).attr("stroke-width", 2);
      g.on("pointermove", (e) => PA.tip(e, f.label, [
        [null, f.mc.toFixed(2), "mean coreness of its tasks"],
        [null, PA.fmt.pct(f.core_half), "of its tasks in the more core half"],
        [null, f.n.toLocaleString("en-US"), `tasks in ${f.nocc} occupations`],
        [null, `${f.emerged} / ${f.diffused}`, "emerged / diffused"],
      ], f.def)).on("pointerleave", PA.untip).on("click", () => showFamily(f.code));
    });
    // The same families as a table: full names and definitions, readable without hovering.
    const tb = document.getElementById("fam-table"); tb.replaceChildren();
    const hr = document.createElement("tr");
    for (const h of ["Family", "Definition", "Mean coreness", "Tasks", "Emerged / diffused"]) hr.appendChild(PA.el("th", ["Mean coreness", "Tasks"].includes(h) ? { class: "num" } : {}, h));
    tb.appendChild(hr);
    for (const f of rows.filter((f) => !f.head)) {
      const tr = document.createElement("tr"); tr.id = "fam-" + f.code;
      tr.append(PA.el("td", { style: "font-weight:600" }, f.label), PA.el("td", { class: "small" }, f.def),
                PA.el("td", { class: "num" }, f.mc.toFixed(2)), PA.el("td", { class: "num" }, f.n.toLocaleString("en-US")),
                PA.el("td", { class: "small" }, `${f.emerged} / ${f.diffused}`));
      tb.appendChild(tr);
    }
  }
  // Click a dot: open the table at that family.
  function showFamily(code) {
    const d = document.getElementById("fam-details"); d.open = true;
    const tr = document.getElementById("fam-" + code);
    document.querySelectorAll("#fam-table tr.hl").forEach((r) => r.classList.remove("hl"));
    tr.classList.add("hl"); tr.scrollIntoView({ behavior: "smooth", block: "center" });
  }
  const draw = () => { groups(); families(); };
  draw();
  let t; window.addEventListener("resize", () => { clearTimeout(t); t = setTimeout(draw, 150); });
  document.addEventListener("pa-theme", draw);
})();
