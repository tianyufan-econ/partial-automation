// The map of jobs: the paper's occupation map, one bubble per occupation, with a panel for the job you click.
(async () => {
  await PA.init();
  const [occs, res, layout] = await Promise.all([PA.load("data/occupations.json"), PA.load("data/results.json"), PA.load("data/map.json")]);
  const byCode = Object.fromEntries(occs.map((o) => [o.code, o]));
  const pts = occs.filter((o) => o.x != null);                       // all 923 occupations, as the paper's map places them
  const $ = (id) => document.getElementById(id);
  // On its own page the map reads and writes the address (#tech, #show, #code). Inside another page it does neither.
  const SYNC = $("map").dataset.sync !== "off";
  const hp = SYNC ? PA.hashParams() : new URLSearchParams();
  const setHash = (o) => { if (SYNC) PA.setHash(o); };
  const LENSES = ["ai", "aip", "past"], SHOWS = ["tilt", "core", "peri"];
  const state = {
    tech: LENSES.includes(hp.get("tech")) ? hp.get("tech") : "ai",
    show: SHOWS.includes(hp.get("show")) ? hp.get("show") : "tilt",
    code: byCode[hp.get("code")] && byCode[hp.get("code")].x != null ? hp.get("code") : null,
  };
  // A page can open the map on one job (the home page: the job of its story), without filling the search box.
  const preset = !state.code && byCode[$("map").dataset.select] ? $("map").dataset.select : null;
  let doc = null;                                                    // the selected job's tasks, loaded on demand

  PA.seg($("seg-tech"), LENSES.map((k) => [k, PA.LENS_NAME[k]]), state.tech, (v) => { state.tech = v; update(); });
  PA.seg($("seg-show"), [["tilt", "Core or periphery"], ["core", "Core exposure"], ["peri", "Peripheral exposure"]], state.show, (v) => { state.show = v; update(); });
  const picker = PA.combo($("picker"), occs, (code) => select(code, true), $("picker").dataset.placeholder || "Find a job on the map…");

  const low = (name) => name.replace(/^[A-Z](?=[a-z])/, (ch) => ch.toLowerCase());   // "Earlier automation" mid-sentence; "AI" stays

  // ---------------------------------------------------------------- colour
  // As in the paper's figures: blue where core exposure is larger, orange where peripheral exposure is,
  // fading to the unexposed gray as the gap closes; full strength at a gap of 0.6.
  const CAP = 0.6, GAMMA = 0.75, CAP_ONE = 1.0;
  let C = {};
  const colours = () => { C = { core: PA.css("--core"), peri: PA.css("--peri"), base: PA.css("--track"), ink: PA.css("--ink"), ink2: PA.css("--ink-2"), surface: PA.css("--surface") }; };
  const strength = (v, cap) => Math.pow(Math.max(0, Math.min(1, v / cap)), GAMMA);
  function fill(o) {
    const [c, p] = o.e[state.tech];
    if (state.show === "core") return d3.interpolateRgb(C.base, C.core)(strength(c, CAP_ONE));
    if (state.show === "peri") return d3.interpolateRgb(C.base, C.peri)(strength(p, CAP_ONE));
    return PA.tiltColor(c, p);                                   // the same rule as the scatter (common.js)
  }
  // Discs with more to show are drawn last.
  const weight = (o) => { const [c, p] = o.e[state.tech]; return state.show === "core" ? c : state.show === "peri" ? p : c + p; };

  // ---------------------------------------------------------------- the map
  const F = layout.frame, FW = F.x1 - F.x0, FH = F.y1 - F.y0, PAD = 0.02;
  let W = 0, H = 0, k0 = 1, ox = 0, oy = 0, T = d3.zoomIdentity;
  let svg, discs, groupsL, namesL, ringSel, ringHover, zoom;
  const sx = (x) => ox + (x - F.x0) * k0, sy = (y) => oy + (F.y1 - y) * k0;       // the layout's y points up
  const rpx = (o) => Math.max(1.6, o.r * k0);

  function build() {
    const root = $("map");
    root.replaceChildren();
    W = root.clientWidth || 800;
    H = Math.max(210, Math.min(660, W * (FH + 2 * PAD) / (FW + 2 * PAD)));
    k0 = Math.min(W / (FW + 2 * PAD), H / (FH + 2 * PAD));
    ox = (W - FW * k0) / 2; oy = (H - FH * k0) / 2;
    svg = d3.select(root).append("svg").attr("viewBox", `0 0 ${W} ${H}`).attr("height", H).attr("role", "img")
      .attr("aria-label", "Map of 923 occupations. Use the search box to pick a job by name.");
    const zoomed = svg.append("g");
    discs = zoomed.append("g").selectAll("circle").data(pts, (o) => o.code).join("circle")
      .attr("cx", (o) => sx(o.x)).attr("cy", (o) => sy(o.y)).attr("r", rpx)
      .attr("stroke-width", 0.6).attr("vector-effect", "non-scaling-stroke");
    // Names and rings sit above the zoomed layer and keep their size on screen.
    groupsL = svg.append("g").style("pointer-events", "none");
    namesL = svg.append("g").style("pointer-events", "none");
    ringHover = svg.append("circle").attr("fill", "none").attr("stroke-width", 1.5).attr("r", 0).style("pointer-events", "none");
    ringSel = svg.append("circle").attr("fill", "none").attr("stroke-width", 2.5).attr("r", 0).style("pointer-events", "none");

    zoom = d3.zoom().scaleExtent([1, 14]).translateExtent([[0, 0], [W, H]]).extent([[0, 0], [W, H]])
      // The page keeps the plain scroll wheel and, until the map is zoomed in, a one-finger drag.
      .filter((e) => {
        if (e.type === "wheel") return e.ctrlKey || e.metaKey;
        if (e.type === "touchstart" && e.touches.length === 1) return T.k > 1;
        return !e.button;
      })
      .on("zoom", (e) => { T = e.transform; zoomed.attr("transform", T); svg.classed("zoomed", T.k > 1).style("touch-action", T.k > 1 ? "none" : "pan-y"); ringHover.attr("r", 0); PA.untip(); overlay(); });
    svg.call(zoom).on("dblclick.zoom", null).style("touch-action", "pan-y");

    const at = (e) => {                                   // the disc under the pointer, with a few pixels of tolerance
      const [mx, my] = T.invert(d3.pointer(e, svg.node()));
      let best = null, bd = Infinity;
      for (const o of pts) { const d = Math.hypot(sx(o.x) - mx, sy(o.y) - my) - rpx(o); if (d < bd) { bd = d; best = o; } }
      return bd <= 4 / T.k ? best : null;
    };
    svg.on("pointermove", (e) => {
      const o = e.pointerType === "touch" ? null : at(e);
      if (!o) { ringHover.attr("r", 0); PA.untip(); return; }
      ringHover.attr("cx", T.applyX(sx(o.x))).attr("cy", T.applyY(sy(o.y))).attr("r", rpx(o) * T.k + 2).attr("stroke", C.ink);
      const [c, p] = o.e[state.tech];
      PA.tip(e, o.title, [[C.core, PA.fmt.x2(c), "core exposure"], [C.peri, PA.fmt.x2(p), "peripheral exposure"], [null, PA.fmt.compact(o.emp), "workers"]], "Click for its tasks");
    }).on("pointerleave", () => { ringHover.attr("r", 0); PA.untip(); })
      .on("click", (e) => { const o = at(e); if (o) select(o.code, false); });

    const ctl = PA.el("div", { class: "zoomctl" });
    for (const [label, name, f] of [["+", "Zoom in", () => svg.transition().duration(250).call(zoom.scaleBy, 1.7)],
      ["−", "Zoom out", () => svg.transition().duration(250).call(zoom.scaleBy, 1 / 1.7)],
      ["⟲", "Reset the view", () => svg.transition().duration(300).call(zoom.transform, d3.zoomIdentity)]]) {
      const b = PA.el("button", { type: "button", "aria-label": name, title: name }, label);
      b.addEventListener("click", f); ctl.appendChild(b);
    }
    root.appendChild(ctl);
    T = d3.zoomIdentity;
    paint();
  }

  function paint() {
    discs.attr("fill", fill).attr("stroke", C.surface).sort((a, b) => weight(a) - weight(b));
    overlay();
  }

  // A job's title on up to three lines inside its bubble, or null when it does not fit whole.
  function fitLines(title, r, fs) {
    const per = Math.floor((1.7 * r) / (fs * 0.56)), max = r >= 44 ? 3 : 2, lines = [];
    let cur = "";
    for (const w of title.split(" ")) {
      if (w.length > per) return null;
      if (!cur) cur = w;
      else if ((cur + " " + w).length <= per) cur += " " + w;
      else { lines.push(cur); cur = w; }
    }
    lines.push(cur);
    return lines.length <= max ? lines : null;
  }

  // Group names, the names of bubbles large enough to hold one, and the ring on the selected job.
  function overlay() {
    const small = W < 560, gfs = small ? 11 : 13, fs = 12;
    // Group names stay inside the frame; on a narrow map a name that would sit on another waits for a zoom.
    const boxes = [];
    for (const g of layout.groups) {
      const hw = g.name.length * gfs * 0.29 + 4, hh = gfs * 0.75;
      const x = Math.max(hw, Math.min(W - hw, T.applyX(sx(g.x)))), y = T.applyY(sy(g.y));
      if (y < -hh || y > H + hh || T.applyX(sx(g.x)) < -hw || T.applyX(sx(g.x)) > W + hw) continue;
      if (boxes.some((b) => Math.abs(b.x - x) < b.hw + hw - 2 && Math.abs(b.y - y) < b.hh + hh - 2)) continue;
      boxes.push({ g, x, y, hw, hh });
    }
    groupsL.selectAll("text").data(boxes, (b) => b.g.name).join("text")
      .attr("x", (b) => b.x).attr("y", (b) => b.y).attr("text-anchor", "middle").attr("dominant-baseline", "middle")
      .attr("font-size", gfs).attr("font-style", "italic").attr("font-weight", 600)
      .style("fill", C.ink).style("paint-order", "stroke").style("stroke", C.surface).style("stroke-width", 3.5).style("stroke-linejoin", "round")
      .text((b) => b.g.name);
    // A bubble gets its name once the whole name fits inside it; group names win where the two would overlap.
    const named = [];
    for (const o of pts) {
      const r = rpx(o) * T.k;
      if (r < 24) continue;
      const x = T.applyX(sx(o.x)), y = T.applyY(sy(o.y));
      if (x < -r || x > W + r || y < -r || y > H + r) continue;
      const lines = fitLines(o.title, r, fs);
      if (!lines) continue;
      const hw = d3.max(lines, (l) => l.length) * fs * 0.28, hh = lines.length * fs * 0.6;
      if (boxes.some((g) => Math.abs(g.x - x) < g.hw + hw && Math.abs(g.y - y) < g.hh + hh)) continue;
      named.push({ o, x, y, lines });
    }
    const lh = fs * 1.15;
    namesL.selectAll("text").data(named, (d) => d.o.code).join("text")
      .attr("text-anchor", "middle").attr("font-size", fs)
      .style("fill", C.ink).style("paint-order", "stroke").style("stroke", C.surface).style("stroke-width", 2.5).style("stroke-linejoin", "round").style("stroke-opacity", 0.85)
      .each(function (d) {
        d3.select(this).selectAll("tspan").data(d.lines).join("tspan")
          .attr("x", d.x).attr("y", (l, i) => d.y + (i - (d.lines.length - 1) / 2) * lh + fs * 0.35).text((l) => l);
      });
    const s = state.code && byCode[state.code];
    if (s) ringSel.attr("cx", T.applyX(sx(s.x))).attr("cy", T.applyY(sy(s.y))).attr("r", rpx(s) * T.k + 3.5).attr("stroke", C.ink);
    else ringSel.attr("r", 0);
  }

  // ---------------------------------------------------------------- legend and the one-line readout
  function legend() {
    const L = $("legend"), name = PA.LENS_NAME[state.tech];
    L.replaceChildren();
    const key = (color, text, outline) => {
      const k = PA.el("span", { class: "key" }), sw = PA.el("span", { class: "sw dot" });
      sw.style.background = color; if (outline) sw.style.boxShadow = "inset 0 0 0 1px var(--axis)";
      k.append(sw, text); return k;
    };
    if (state.show === "tilt") {
      L.append(key(C.core, PA.VERDICT.core.pair), key(C.peri, PA.VERDICT.peri.pair), key(C.base, "Gray: no task exposed, or core and periphery about equally exposed", true),
        PA.el("span", { class: "muted" }, "Stronger color: a bigger gap between core and peripheral exposure."));
    } else {
      const side = state.show === "core" ? "core" : "peri", ramp = PA.el("span", { class: "ramp" });
      ramp.style.background = `linear-gradient(90deg, ${[0, 0.25, 0.5, 0.75, 1].map((v) => d3.interpolateRgb(C.base, C[side])(strength(v, CAP_ONE))).join(",")})`;
      ramp.style.boxShadow = "inset 0 0 0 1px var(--border)";
      const k = PA.el("span", { class: "key" });
      k.append(`${state.show === "core" ? "Core" : "Peripheral"} exposure to ${low(name)}: 0 `, ramp, " 1 or more");
      L.append(k);
    }
    const s = res.shares[state.tech], pc = (v) => Math.round(100 * v) + "%";
    $("readout").textContent = `${name}: ${pc(s.core)} of US workers are in jobs where it reaches mostly the core, ${pc(s.peri)} mostly the periphery.`;
  }

  // ---------------------------------------------------------------- the panel for the selected job
  const EXAMPLES = ["15-1252.00", "41-2011.00", "23-2011.00", "29-1224.00", "43-3031.00"].filter((c) => byCode[c] && byCode[c].x != null);
  const SHORT = { "15-1252.00": "Software developers", "41-2011.00": "Cashiers", "23-2011.00": "Paralegals", "29-1224.00": "Radiologists", "43-3031.00": "Bookkeeping clerks" };
  function panel() {
    const P = $("panel"), o = state.code && byCode[state.code], k = state.tech, name = PA.LENS_NAME[k];
    P.replaceChildren();
    if (!o) {
      P.append(PA.el("p", { class: "pt" }, "Click a bubble"), PA.el("p", { class: "small" }, "See the job’s most core and most peripheral tasks, and how far each technology reaches into them."));
      const chips = PA.el("div", { class: "chips" });
      for (const c of EXAMPLES) { const b = PA.el("button", { type: "button" }, SHORT[c]); b.addEventListener("click", () => select(c, true)); chips.appendChild(b); }
      P.append(PA.el("p", { class: "pm", style: "margin-top:14px" }, "Or start with one of these"), chips);
      return;
    }
    const v = o.v[PA.LENS[k]], flags = o.s[PA.LENS[k]], n = PA.count(flags);
    P.append(PA.el("p", { class: "pm" }, `${PA.group(o.code)}, ${PA.fmt.compact(o.emp)} workers`), PA.el("p", { class: "pt" }, o.title));
    const pv = PA.el("p", { class: "pv" }); pv.append(PA.el("span", { class: "vdot " + v }), PA.VERDICT[v].head(name)); P.appendChild(pv);
    P.appendChild(PA.strip(PA.el("div"), flags, { size: 18 }));
    const ends = PA.el("div", { class: "strip-ends" }); ends.append(PA.el("span", { class: "c" }, "Core"), PA.el("span", { class: "p" }, "Periphery")); P.appendChild(ends);
    const work = PA.fmt.pct((o.e[k][0] + o.e[k][1]) / 2);
    P.appendChild(PA.el("p", { class: "small", style: "margin:6px 0 0" }, n ? `${name} can do ${n} of its ${o.n} tasks, ${work} of the work.` : `${name} can do none of its ${o.n} tasks.`));

    const tb = PA.el("table"), hr = PA.el("tr");
    hr.append(PA.el("th", {}, ""), PA.el("th", {}, "Core exposure"), PA.el("th", {}, "Peripheral exposure")); tb.appendChild(hr);
    for (const key of LENSES) {
      const tr = PA.el("tr", key === k ? { class: "cur" } : {});
      tr.append(PA.el("td", {}, PA.LENS_NAME[key]), PA.el("td", {}, PA.fmt.x2(o.e[key][0])), PA.el("td", {}, PA.fmt.x2(o.e[key][1])));
      tb.appendChild(tr);
    }
    P.appendChild(tb);

    const tasks = PA.el("div"); P.appendChild(tasks);
    if (doc && doc.code === o.code) {
      const m = Math.min(3, Math.floor(doc.tasks.length / 2));
      for (const [cls, head, list] of [["c", "Most core tasks", doc.tasks.slice(0, m)], ["p", "Most peripheral tasks", doc.tasks.slice(-m)]]) {
        tasks.appendChild(PA.el("h3", { class: cls }, head));
        const ol = PA.el("ol");
        for (const t of list) {
          const li = PA.el("li"), mk = PA.el("span", { class: "mk" }), on = PA.exposed(t.f, k);
          if (on) { mk.classList.add("on"); mk.style.background = PA.squareColor(t.c); }
          mk.setAttribute("role", "img"); mk.setAttribute("aria-label", on ? `${name} can do it` : `${name} cannot do it`);
          li.append(mk, PA.el("span", {}, t.l || t.d)); ol.appendChild(li);
        }
        tasks.appendChild(ol);
      }
      tasks.appendChild(PA.el("p", { class: "small muted", style: "margin:8px 0 0" }, `A filled square: ${low(name)} can do the task.`));
    } else tasks.appendChild(PA.el("p", { class: "small muted", style: "margin-top:14px" }, "Loading tasks…"));
    const more = PA.el("p", { style: "margin:14px 0 0" });
    more.appendChild(PA.el("a", { class: "btn", href: `job.html#code=${o.code}&tech=${k}` }, `All ${o.n} tasks`)); P.appendChild(more);
  }

  async function select(code, centre, quiet = false) {
    const o = byCode[code];
    if (!o) return;
    if (o.x == null) {                                    // a job without a bubble (none since every job is placed): say so, and offer the job card
      state.code = null; overlay();
      const P = $("panel"); P.replaceChildren(
        PA.el("p", { class: "pt" }, o.title),
        PA.el("p", { class: "small" }, "This job has no bubble: O*NET lacks the ratings the map’s layout needs. Its tasks and exposures are on its own page."),
        PA.el("p", { style: "margin:14px 0 0" }, ""));
      P.lastChild.appendChild(PA.el("a", { class: "btn", href: `job.html#code=${code}&tech=${state.tech}` }, "Open its job card"));
      picker.set(o.title);
      return;
    }
    state.code = code;
    setHash({ code });
    if (!quiet) picker.set(o.title);
    if (centre && T.k > 1) {                              // when zoomed in, bring a job picked by name into view
      const x = T.applyX(sx(o.x)), y = T.applyY(sy(o.y));
      if (x < 30 || x > W - 30 || y < 30 || y > H - 30) svg.transition().duration(300).call(zoom.translateTo, sx(o.x), sy(o.y));
    }
    overlay(); panel();
    const d = await PA.load(`data/occ/${code}.json`);
    if (state.code === code) { doc = d; panel(); }
  }

  function update() {
    setHash({ tech: state.tech, show: state.show });
    legend(); paint(); panel();
  }

  colours(); build(); legend(); panel();
  if (state.code) select(state.code, false);
  else if (preset) select(preset, false, true);
  let timer;
  window.addEventListener("resize", () => { clearTimeout(timer); timer = setTimeout(() => { if (($("map").clientWidth || 800) !== W) build(); }, 150); });
  document.addEventListener("pa-theme", () => { colours(); legend(); paint(); panel(); });
  if (SYNC) window.addEventListener("hashchange", () => location.reload());   // a link to another job or view while this page is open
})();
