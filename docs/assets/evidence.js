(async () => {
  const meta = await PA.init();
  const res = await PA.load("data/results.json");
  const pr = document.getElementById("paper-ref");
  if (meta && meta.paper_url) pr.appendChild(PA.el("a", { href: meta.paper_url }, "The paper"));
  else pr.textContent = "The paper: working paper, coming soon";
  const SPECS = [["C1", "None"], ["C2", "+ Sectoral demand"], ["C3", "+ China imports"], ["C4", "+ Manufacturing & high-skill services"]];
  const state = { spec: "C4", fr: "all", exp: "cp" };   // opens on all controls, the paper's column (4)
  const all = () => { profiles(); coefs(); };
  PA.seg(document.getElementById("seg-spec"), SPECS, state.spec, (v) => { state.spec = v; all(); });
  // Core and peripheral exposure entered together, or average exposure entered alone (same regressions otherwise).
  PA.seg(document.getElementById("seg-exp"), [["cp", "Core and periphery"], ["avg", "Average alone"]], state.exp, (v) => { state.exp = v; profiles(); });
  PA.seg(document.getElementById("seg-fr"), [["all", "Not separated"], ["fr", "Controlled for"]], state.fr, (v) => { state.fr = v; coefs(); });

  // ---------------------------------------------------------------- profiles
  function profiles() {
    // The occupation-level profiles of the paper's Figures 13 and 14 (changes in log wage levels).
    const rows = res.quantile.filter((r) => r.spec === state.spec).map((r) => ({ ...r }));
    rows.sort((a, b) => a.percentile - b.percentile);
    const avg = state.exp === "avg";
    // One scale for every control set and both views, so switching to average exposure shows the lines collapse.
    const ydomain = d3.extent(res.quantile.flatMap((r) => ["core", "peri", "avg"].flatMap((k) => [r["b_" + k] - 1.96 * r["se_" + k], r["b_" + k] + 1.96 * r["se_" + k]])));
    const series = avg ? [["avg", PA.css("--muted"), "Average exposure alone"]] : undefined;
    PAcharts.legend(document.getElementById("legend"), avg ? [["--muted", "Average exposure, entered alone"]] : undefined);
    PAcharts.profile(document.getElementById("profile"), rows, { ydomain, unit: "occupation", series,
      aria: avg ? "Change in log wages by percentile of the occupation's wage distribution, per unit of average exposure" : undefined });
    // The same estimates as a table, for screen readers and for anyone who wants the numbers.
    const tb = document.getElementById("profile-table"); tb.replaceChildren();
    const hr = document.createElement("tr");
    const heads = avg ? ["Percentile", "Average exposure", "(SE)"] : ["Percentile", "Core exposure", "(SE)", "Peripheral exposure", "(SE)"];
    for (const h of heads) hr.appendChild(PA.el("th", h === "Percentile" ? {} : { class: "num" }, h));
    tb.appendChild(hr);
    for (const r of rows) {
      const tr = document.createElement("tr");
      tr.appendChild(PA.el("td", {}, r.percentile + "th"));
      for (const v of (avg ? [r.b_avg, r.se_avg] : [r.b_core, r.se_core, r.b_peri, r.se_peri])) tr.appendChild(PA.el("td", { class: "num" }, v.toFixed(3)));
      tb.appendChild(tr);
    }
    const at = (p) => rows.find((r) => r.percentile === p);
    const lp = (v) => `${v >= 0 ? "+" : "−"}${Math.abs(100 * v).toFixed(0)}`;
    const b = (k, p) => lp(at(p)["b_" + k]);
    document.getElementById("claim").textContent = avg
      ? `Average exposure alone: ${b("avg", 5)} log points at the 5th percentile, ${b("avg", 95)} at the 95th. Nearly flat: it hides both forces.`
      : `Full core exposure: ${b("core", 5)} log points at the 5th percentile, ${b("core", 95)} at the 95th. Full peripheral exposure: ${b("peri", 5)} and ${b("peri", 95)}.`;
    document.getElementById("profile-note").textContent = (avg
      ? "Coefficients from regressions of the change in the log hourly wage at each percentile on average exposure to 1980–2020 automation (robots, equipment, software; no AI), entered alone. A job with every task exposed has average exposure 1. "
      : "Coefficients from regressions of the change in the log hourly wage at each percentile on core and peripheral exposure to 1980–2020 automation (robots, equipment, software; no AI), entered together. A job with every task exposed has the two averaging 1. ")
      + "306 occupations weighted by 1980 wage earners; robust standard errors.";
  }

  // ---------------------------------------------------------------- outcomes
  const ROWS = [
    ["occ_var", "change_var_lnwage", "Variance of log wages (occupations)"],
    ["grp", "change_var_lnwage", "Variance of log wages (cells)"],
    ["grp", "change_wage", "Log mean wage (cells)"],
    ["grp", "change_cell_p75", "Log 75th-percentile wage (cells)"],
    ["grp", "change_occ_pop", "Log private paid employment (cells)"],
  ];
  function coefs() {
    const src = state.fr === "fr" ? res.outcomes_fr : res.outcomes;
    const spec = state.spec;
    const data = ROWS
      .map(([panel, outcome, label]) => ({ label, r: src.find((d) => d.panel === panel && d.outcome === outcome && d.spec === spec) }));
    const root = document.getElementById("coef"); root.replaceChildren();
    // Two panels with their own scales: variances and log changes are not in the same units.
    const isVar = (d) => d.r.outcome === "change_var_lnwage";
    const groups = [[data.filter(isVar), "Change in the variance of log wages, per unit of exposure", (d) => d.outcome === "change_var_lnwage"],
                    [data.filter((d) => !isVar(d)), "Change in logs (log wage, log employment), per unit of exposure", (d) => d.outcome !== "change_var_lnwage"]];
    const all = [...res.outcomes, ...res.outcomes_fr];
    for (const [rows, title, same] of groups) {
      if (!rows.length) continue;
      root.appendChild(PA.el("p", { class: "chart-title", style: "margin:10px 0 0" }, title));
      const host = PA.el("div"); root.appendChild(host);
      const W = root.clientWidth || 800, narrow = W < 640, lw = narrow ? 0 : 270, rowH = narrow ? 64 : 48, m = { t: 8, r: 18, b: 34, l: narrow ? 12 : lw };
      const H = m.t + rows.length * rowH + m.b;
      const ext = d3.extent(all.filter(same).flatMap((d) => ["core", "peri"].flatMap((k) => [d["b_" + k] - 1.96 * d["se_" + k], d["b_" + k] + 1.96 * d["se_" + k]])));
      const x = d3.scaleLinear().domain([Math.min(0, ext[0]), Math.max(0, ext[1])]).nice().range([m.l, W - m.r]);
      const svg = d3.select(host).append("svg").attr("width", W).attr("height", H).attr("role", "img").attr("aria-label", `Coefficients on core and peripheral exposure: ${title.toLowerCase()}. The table below gives the values.`);
      svg.append("g").selectAll("line").data(x.ticks(6)).join("line").attr("class", "gridline").attr("x1", x).attr("x2", x).attr("y1", m.t).attr("y2", H - m.b);
      svg.append("line").attr("x1", x(0)).attr("x2", x(0)).attr("y1", m.t).attr("y2", H - m.b).attr("stroke", PA.css("--axis")).attr("stroke-width", 1.5);
      svg.append("g").attr("class", "axis").attr("transform", `translate(0,${H - m.b})`).call(d3.axisBottom(x).ticks(6).tickSizeOuter(0));
      const surface = PA.css("--surface");
      rows.forEach((d, i) => {
        const cy = m.t + i * rowH + rowH / 2 + (narrow ? 8 : 0);
        if (narrow) svg.append("text").attr("x", m.l).attr("y", cy - 22).attr("font-size", 13).style("fill", PA.css("--ink")).text(d.label);
        else svg.append("text").attr("x", m.l - 12).attr("y", cy + 4).attr("text-anchor", "end").attr("font-size", 13).style("fill", PA.css("--ink")).text(d.label);
        [["core", -7, "--core"], ["peri", 7, "--peri"]].forEach(([k, dy, cv]) => {
          const b = d.r["b_" + k], se = d.r["se_" + k], c = PA.css(cv);
          const tipf = (e) => PA.tip(e, d.label, [[c, `${b >= 0 ? "+" : ""}${b.toFixed(3)}`, `${k === "core" ? "core" : "peripheral"} exposure (SE ${se.toFixed(3)})`], [null, String(d.r.n), "observations"]]);
          svg.append("line").attr("x1", x(b - 1.96 * se)).attr("x2", x(b + 1.96 * se)).attr("y1", cy + dy).attr("y2", cy + dy).attr("stroke", c).attr("stroke-width", 2).attr("stroke-linecap", "round");
          svg.append("circle").attr("cx", x(b)).attr("cy", cy + dy).attr("r", 5).attr("fill", c).attr("stroke", surface).attr("stroke-width", 2);
          svg.append("circle").attr("cx", x(b)).attr("cy", cy + dy).attr("r", 12).attr("fill", "transparent").on("pointermove", tipf).on("pointerleave", PA.untip);
        });
      });
    }
    const t = document.getElementById("coef-table"); t.replaceChildren();
    const hr = document.createElement("tr");
    for (const h of ["Outcome, 1980 to 2017–19", "Core exposure", "Peripheral exposure", "N"]) hr.appendChild(PA.el("th", h.startsWith("Outcome") ? {} : { class: "num" }, h));
    if (state.fr === "fr") hr.insertBefore(PA.el("th", { class: "num" }, "Fully automated"), hr.lastChild);
    t.appendChild(hr);
    for (const d of data) {
      const tr = document.createElement("tr");
      tr.appendChild(PA.el("td", {}, d.label));
      for (const k of ["core", "peri"]) tr.appendChild(PA.el("td", { class: "num" }, `${d.r["b_" + k].toFixed(3)} (${d.r["se_" + k].toFixed(3)})`));
      if (state.fr === "fr") tr.appendChild(PA.el("td", { class: "num" }, `${d.r.b_fr.toFixed(3)} (${d.r.se_fr.toFixed(3)})`));
      tr.appendChild(PA.el("td", { class: "num" }, String(d.r.n)));
      t.appendChild(tr);
    }
    document.getElementById("fr-note").textContent = (state.fr === "fr"
      ? "With an indicator for fully automated occupations, the exposure coefficients come from occupations that were exposed but not fully automated. "
      : "") + "Cells split each occupation by gender and college, with fixed effects for the four groups and standard errors clustered by occupation.";
  }

  // ---------------------------------------------------------------- employment shares
  function shares() {
    const root = document.getElementById("shares"); root.replaceChildren();
    const W = root.clientWidth || 800, narrow = W < 600, lw = narrow ? 0 : 230, rowH = narrow ? 56 : 42, m = { t: 4, r: 10, b: 8, l: narrow ? 0 : lw };
    const keys = ["robeq", "soft", "ai", "aip"];
    const H = m.t + keys.length * rowH + m.b;
    const x = d3.scaleLinear().domain([0, 1]).range([m.l, W - m.r]);
    const svg = d3.select(root).append("svg").attr("width", W).attr("height", H).attr("role", "img").attr("aria-label", "Employment shares of core-tilted and periphery-tilted occupations by technology");
    keys.forEach((k, i) => {
      const s = res.shares[k], y0 = m.t + i * rowH + (narrow ? 20 : (rowH - 28) / 2);
      if (narrow) svg.append("text").attr("x", 0).attr("y", y0 - 6).attr("font-size", 13).style("fill", PA.css("--ink")).text(PA.TECH[k]);
      else svg.append("text").attr("x", m.l - 12).attr("y", y0 + 18).attr("text-anchor", "end").attr("font-size", 13).style("fill", PA.css("--ink")).text(PA.TECH[k]);
      // The bars carry their own percentage labels, which need 4.5:1: white on the darker blue, dark ink on orange.
      const parts = [[s.core, PA.css("--core-ink"), PA.css("--on-core"), "core-tilted (commoditization)"], [1 - s.core - s.peri, PA.css("--track"), PA.css("--ink-2"), "neither"], [s.peri, PA.css("--peri"), PA.css("--on-peri"), "periphery-tilted (winner-take-all)"]];
      let acc = 0;
      for (const [v, fill, ink, name] of parts) {
        const xa = x(acc) + (acc > 0 ? 1 : 0), xb = x(acc + v) - (acc + v < 1 ? 1 : 0);
        svg.append("rect").attr("x", xa).attr("y", y0).attr("width", Math.max(0, xb - xa)).attr("height", 28).attr("rx", 4).attr("fill", fill)
          .on("pointermove", (e) => PA.tip(e, PA.TECH[k], [[fill, PA.fmt.pct(v), `of employment in ${name} occupations`]])).on("pointerleave", PA.untip);
        if (xb - xa > 46) svg.append("text").attr("x", xa + 8).attr("y", y0 + 18).attr("font-size", 13).style("font-weight", 600).style("fill", ink).style("pointer-events", "none").text(PA.fmt.pct(v));
        acc += v;
      }
    });
    const leg = PA.el("div", { class: "legend", style: "margin-top:6px" });
    for (const [c, l] of [["--core-ink", "Core-tilted → commoditization"], ["--track", "Neither"], ["--peri", "Periphery-tilted → winner-take-all"]]) {
      const kk = PA.el("span", { class: "key" }); const sw = PA.el("span", { class: "sw" }); sw.style.background = `var(${c})`; kk.append(sw, l); leg.appendChild(kk);
    }
    root.appendChild(leg);
  }

  const draw = () => { profiles(); coefs(); shares(); };
  draw();
  let tm; window.addEventListener("resize", () => { clearTimeout(tm); tm = setTimeout(draw, 150); });
  document.addEventListener("pa-theme", draw);
})();
