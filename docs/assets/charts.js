// Shared chart: wage-change coefficients by percentile, core and peripheral exposure in one plot
// (opt.series: other [key, color, name] lines, e.g. average exposure alone).
const PAcharts = {
  profile(root, rows, opt = {}) {
    root.replaceChildren();
    const W = root.clientWidth || 760, H = opt.height || Math.min(420, Math.max(300, W * 0.5)), m = { t: 14, r: 200, b: 42, l: 56 };
    if (W < 560) m.r = 16;
    const x = d3.scaleLinear().domain([5, 95]).range([m.l, W - m.r]);
    const S = opt.series || [["core", PA.css("--core"), "Core: commoditization"], ["peri", PA.css("--peri"), "Periphery: winner-take-all"]];
    const ext = opt.ydomain || d3.extent(rows.flatMap((r) => S.map((s) => s[0]).flatMap((k) => [r["b_" + k] - 1.96 * r["se_" + k], r["b_" + k] + 1.96 * r["se_" + k]])));
    const y = d3.scaleLinear().domain([Math.min(0, ext[0]), Math.max(0, ext[1])]).nice().range([H - m.b, m.t]);
    const svg = d3.select(root).append("svg").attr("width", W).attr("height", H).attr("role", "img")
      .attr("aria-label", opt.aria || "Change in log wages by percentile of the occupation's wage distribution, per unit of core and of peripheral exposure");
    svg.append("g").selectAll("line").data(y.ticks(6)).join("line").attr("class", "gridline").attr("x1", m.l).attr("x2", W - m.r).attr("y1", y).attr("y2", y);
    svg.append("line").attr("x1", m.l).attr("x2", W - m.r).attr("y1", y(0)).attr("y2", y(0)).attr("stroke", PA.css("--axis")).attr("stroke-width", 1.5);
    svg.append("g").attr("class", "axis").attr("transform", `translate(0,${H - m.b})`).call(d3.axisBottom(x).tickValues([5, 25, 50, 75, 95]).tickFormat((v) => v + "th").tickSizeOuter(0));
    svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(6).tickSizeOuter(0));
    svg.append("text").attr("x", (m.l + W - m.r) / 2).attr("y", H - 6).attr("text-anchor", "middle").attr("font-size", 13).text(W < 560 ? `Wage percentile within the ${opt.unit || "occupation"}`   // phones: the long label is wider than the chart
      : `Percentile of the ${opt.unit || "occupation"}'s wage distribution`);
    svg.append("text").attr("transform", `translate(14,${(m.t + H - m.b) / 2}) rotate(-90)`).attr("text-anchor", "middle").attr("font-size", 13).text(opt.ylabel || "Change in log wage per unit of exposure");
    const surface = PA.css("--surface");
    for (const [k, color, name] of S) {
      const area = d3.area().x((r) => x(r.percentile)).y0((r) => y(r["b_" + k] - 1.96 * r["se_" + k])).y1((r) => y(r["b_" + k] + 1.96 * r["se_" + k]));
      svg.append("path").attr("d", area(rows)).attr("fill", color).attr("opacity", 0.12);
      svg.append("path").attr("d", d3.line().x((r) => x(r.percentile)).y((r) => y(r["b_" + k]))(rows)).attr("fill", "none").attr("stroke", color).attr("stroke-width", 3).attr("stroke-linejoin", "round");
      const last = rows[rows.length - 1];
      if (rows.length < 10) svg.append("g").selectAll("circle").data(rows.slice(0, -1)).join("circle").attr("cx", (r) => x(r.percentile)).attr("cy", (r) => y(r["b_" + k])).attr("r", 3.5).attr("fill", color).attr("stroke", surface).attr("stroke-width", 1.5);
      svg.append("circle").attr("cx", x(last.percentile)).attr("cy", y(last["b_" + k])).attr("r", 4.5).attr("fill", color).attr("stroke", surface).attr("stroke-width", 2);
      if (W >= 560) svg.append("text").attr("x", x(last.percentile) + 10).attr("y", y(last["b_" + k]) + 4).attr("font-size", 13).style("fill", PA.css("--ink")).style("font-weight", 600).text(name);
    }
    const cross = svg.append("line").attr("stroke", PA.css("--axis")).attr("y1", m.t).attr("y2", H - m.b).attr("opacity", 0);
    svg.append("rect").attr("x", m.l).attr("y", m.t).attr("width", W - m.l - m.r).attr("height", H - m.t - m.b).attr("fill", "transparent")
      .on("pointermove", (e) => {
        const [mx] = d3.pointer(e); const px = x.invert(mx);
        const r = rows.reduce((a, d) => (Math.abs(d.percentile - px) < Math.abs(a.percentile - px) ? d : a), rows[0]); const p = r.percentile;
        cross.attr("x1", x(p)).attr("x2", x(p)).attr("opacity", 1);
        PA.tip(e, `${p}th percentile`, S.map(([k, color, name]) => [color, `${r["b_" + k] >= 0 ? "+" : ""}${r["b_" + k].toFixed(3)}`, `${name.toLowerCase()} (SE ${r["se_" + k].toFixed(3)})`]));
      })
      .on("pointerleave", () => { cross.attr("opacity", 0); PA.untip(); });
  },
  legend(root, items = [["--core", "Core exposure → commoditization"], ["--peri", "Peripheral exposure → winner-take-all"]]) {
    root.replaceChildren();
    root.className = "legend";
    for (const [c, l] of items) {
      const k = PA.el("span", { class: "key" }); const sw = PA.el("span", { class: "sw line" }); sw.style.background = `var(${c})`; k.append(sw, l); root.appendChild(k);
    }
    root.appendChild(PA.el("span", { class: "muted" }, "Bands: pointwise 95% confidence intervals."));
  },
};
