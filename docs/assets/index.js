(async () => {
  await PA.init();
  const [occs, doc, res] = await Promise.all([PA.load("data/occupations.json"), PA.load("data/occ/27-3042.00.json"), PA.load("data/results.json")]);
  const byCode = Object.fromEntries(occs.map((o) => [o.code, o]));
  const tw = byCode["27-3042.00"];
  const past = tw.s[PA.LENS.past], ai = tw.s[PA.LENS.ai], K = tw.n;
  const nPast = PA.count(past), nAi = PA.count(ai);
  // Share of the job's weighted work the technology can do: the mean of core and peripheral exposure.
  const share = (k) => PA.fmt.pct((tw.e[k][0] + tw.e[k][1]) / 2);

  // Change in pay, lowest to highest paid, from the paper's estimates for earlier automation (Figure 13;
  // assets/model.js estimatedPay): gains point up from the line, losses point down.
  const PAY = PAmodel.estimatedPay(res);
  // One scale for every pay chart, so core losses and peripheral gains can be compared by eye.
  const PAY_Y = d3.extent([...PAY.core, ...PAY.peri, 0]);

  function payChart(root, type, height = 210) {
    root.replaceChildren();
    const W = root.clientWidth || 520, H = height, m = { t: 26, r: 6, b: 44, l: 6 };
    const data = PAY[type], color = PA.css(type === "core" ? "--core" : "--peri");
    const x = d3.scaleBand().domain(d3.range(data.length)).range([m.l, W - m.r]).paddingInner(0.34).paddingOuter(0.12);
    const y = d3.scaleLinear().domain(PAY_Y).range([H - m.b, m.t]);   // the same scale in every chart; no numbers shown
    const y0 = y(0);
    const svg = d3.select(root).append("svg").attr("width", W).attr("height", H).attr("role", "img")
      .attr("aria-label", type === "core"
        ? "Change in pay where earlier automation reached the core, relative to other jobs: the lowest paid lose a little, and losses grow toward the highest paid"
        : "Change in pay where earlier automation reached the periphery, relative to other jobs: the lowest paid lose, and gains grow toward the highest paid");
    // A bar that ends in an arrowhead: up for a gain, down for a loss.
    const arrow = (xl, w, v) => {
      const ye = y(v), dir = ye < y0 ? -1 : 1, len = Math.abs(ye - y0), xc = xl + w / 2;
      if (len < 3) return `M${xl},${y0 - 1.5}H${xl + w}V${y0 + 1.5}H${xl}Z`;                        // no visible change: a flat mark
      const head = Math.min(len, Math.max(8, w * 0.55)), ys = ye - dir * head, shaft = w * 0.5;      // ys: where the head starts
      return `M${xc - shaft / 2},${y0}V${ys}H${xl}L${xc},${ye}L${xl + w},${ys}H${xc + shaft / 2}V${y0}Z`;
    };
    data.forEach((v, i) => svg.append("path").attr("d", arrow(x(i), x.bandwidth(), v)).attr("fill", color));
    svg.append("line").attr("x1", m.l).attr("x2", W - m.r).attr("y1", y0).attr("y2", y0).attr("stroke", PA.css("--ink-2")).attr("stroke-width", 1.5);
    svg.append("text").attr("x", m.l).attr("y", H - 6).attr("font-size", 13).text("lowest paid");
    svg.append("text").attr("x", W - m.r).attr("y", H - 6).attr("text-anchor", "end").attr("font-size", 13).text("highest paid");
    const bold = (t) => t.attr("font-size", 13).style("font-weight", 600).style("fill", PA.css("--ink"));
    const n = data.length - 1, xr = x(n) + x.bandwidth();
    if (type === "core") {
      bold(svg.append("text").attr("x", xr).attr("y", y(data[n]) + 16).attr("text-anchor", "end")).text("the top loses most");
    } else {
      bold(svg.append("text").attr("x", xr).attr("y", y(data[n]) - 8).attr("text-anchor", "end")).text("the top pulls ahead");
      bold(svg.append("text").attr("x", x(0)).attr("y", y(data[0]) + 16)).text("the bottom loses");
    }
  }
  // The pay charts are past evidence, not the theory's prediction: each says so above it.
  function payLegend(type) {
    const d = PA.el("div", { class: "paylab" });
    d.append(PA.el("span", { style: "font-weight:600;color:var(--ink)" },
      `What happened 1980–2019 where earlier automation reached the ${type === "core" ? "core" : "periphery"}`), PA.el("span", {}, "pay inside the job, relative to other jobs; up: gain, down: loss"));
    return d;
  }

  const label = (rank) => doc.tasks[rank - 1] ? doc.tasks[rank - 1].l : "";
  // Plain short names for the technical writer's O*NET tasks, matched on the start of each task
  // statement so a change in the data falls back to the statement itself rather than a wrong name.
  const SHORT = [
    ["Organize material and complete writing", "Organize and write the material"],
    ["Study drawings, specifications", "Study drawings and specifications"],
    ["Develop or maintain online help", "Write online help"],
    ["Edit, standardize", "Edit other writers' material"],
    ["Interview production and engineering", "Interview engineers"],
    ["Confer with customer representatives", "Agree on specifications with clients"],
    ["Observe production", "Observe production"],
    ["Analyze developments", "Spot what needs revising"],
    ["Review manufacturer's and trade catalogs", "Review catalogs and drawings"],
    ["Review published materials", "Review published materials"],
    ["Select photographs", "Choose illustrations"],
    ["Draw sketches", "Draw sketches"],
    ["Assist in laying out", "Help lay out pages"],
    ["Maintain records", "Keep records and files"],
    ["Arrange for typing", "Arrange typing and distribution"],
  ];
  const short = (rank) => {
    const l = label(rank), hit = SHORT.find(([start]) => l.startsWith(start));
    return hit ? hit[1] : l.length > 40 ? l.slice(0, 38).replace(/\s+\S*$/, "") + "…" : l;
  };
  // The exposed tasks, named in the captions straight from the data.
  const named = (flags) => {
    const xs = [...flags].map((f, k) => (f === "1" ? short(k + 1) : null)).filter(Boolean)
      .map((t) => t.charAt(0).toLowerCase() + t.slice(1));
    return xs.length < 2 ? xs.join("") : xs.slice(0, -1).join(", ") + " and " + xs[xs.length - 1];
  };
  const STEPS = [
    { t: "A job is a bundle of tasks. Line them up by where skill matters most.", view: "row", flags: null, cap: "Point at a square for the full task." },
    { t: "Earlier automation can do the periphery. The theory predicts: winner-take-all.", view: "regime", type: "peri", flags: past,
      cap: `${nPast} of ${K} tasks, about ${share("past")} of the work: ${named(past)}. Writers spend their time on the core, where skill matters most, so the best pull ahead.` },
    { t: "AI can do the core. The theory predicts: commoditization.", view: "regime", type: "core", flags: ai,
      cap: `${nAi} of ${K} tasks, about ${share("ai")} of the work: ${named(ai)}. AI supplies the skill that set the best apart, so the rest catch up, more people can do the job, and its price falls.` },
    { t: "Opposite ends of the job. Opposite outcomes.", view: "both",
      cap: "What decides who gains is not how much of the job a technology can do, but which end it reaches." },
  ];
  let i = 0, played = false, measuring = false;
  const $ = (id) => document.getElementById(id);
  const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const SHUFFLE = [7, 2, 13, 9, 4, 15, 1, 11, 6, 3, 10, 14, 5, 12, 8].filter((rank) => rank <= K);
  // The named tasks in no particular order (the first picture of the story, before they are lined up).
  function tiles() {
    const g = PA.el("div", { class: "tasktiles" });
    SHUFFLE.forEach((rank) => g.appendChild(PA.el("span", {}, short(rank))));
    return g;
  }
  // First view only: the named tasks sit as a bundle, then each slides into its square in the ranked row.
  function slideIn(stage, row, st) {
    const g = tiles();
    row.style.display = "none";
    stage.appendChild(g);
    setTimeout(() => {
      if (i !== 0 || !g.isConnected) return;                       // the reader has moved on
      const from = [...g.children].map((el) => el.getBoundingClientRect());
      const tall = stage.offsetHeight;
      g.remove(); row.style.display = "";
      stage.style.minHeight = tall + "px";                           // the card keeps its height while the tiles travel
      // the end labels and task names wait until the tiles have landed, so nothing shows through them
      const rest = [...row.children].filter((el) => !el.contains(st) && el !== row.firstElementChild);
      rest.forEach((el) => { el.style.opacity = "0"; });
      const box = stage.getBoundingClientRect(), sqs = [...st.children];
      const layer = PA.el("div", { class: "slide-layer", "aria-hidden": "true" });
      stage.appendChild(layer);
      sqs.forEach((sq) => { sq.style.opacity = "0"; });
      let left = SHUFFLE.length;
      SHUFFLE.forEach((rank, j) => {
        const f = from[j], t = sqs[rank - 1].getBoundingClientRect();
        const ghost = PA.el("span", { style: `left:${f.left - box.left}px;top:${f.top - box.top}px;width:${f.width}px;height:${f.height}px` }, short(rank));
        layer.appendChild(ghost);
        const a = ghost.animate([
          { transform: "none", opacity: 1 },
          { transform: `translate(${t.left - f.left}px, ${t.top - f.top}px) scale(${t.width / f.width}, ${t.height / f.height})`, opacity: 0.35 },
        ], { duration: 850, delay: 300 + j * 35, easing: "cubic-bezier(.2,.7,.2,1)", fill: "forwards" });
        a.onfinish = () => {
          sqs[rank - 1].style.opacity = "";
          if (--left) return;
          layer.remove();
          rest.forEach((el) => el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400 }).onfinish = () => { el.style.opacity = ""; });
          const h = stage.offsetHeight; stage.style.minHeight = "";
          const end = stage.offsetHeight;
          if (h !== end) stage.animate([{ height: h + "px" }, { height: end + "px" }], { duration: 400, easing: "ease-out" });
        };
      });
    }, 1400);
  }

  function hover(root, flags) {
    [...root.children].forEach((sq, k) => {
      sq.addEventListener("pointermove", (e) => PA.tip(e, label(k + 1), [[null, `${k + 1} of ${K}`, "from core to periphery"], ...(flags ? [[null, flags[k] === "1" ? "Yes" : "No", "the technology can do it"]] : [])]));
      sq.addEventListener("pointerleave", PA.untip);
    });
  }
  function ends() {
    const d = PA.el("div", { class: "strip-ends" });
    d.append(PA.el("span", { class: "c" }, "Core: skill matters most"), PA.el("span", { class: "p" }, "Periphery: skill matters least"));
    return d;
  }
  function draw() {
    const s = STEPS[i], stage = $("stage");
    $("step-n").textContent = `Step ${i + 1} of ${STEPS.length}`;
    $("step-t").textContent = s.t;
    $("cap").textContent = s.cap;
    $("story-note").classList.toggle("hidden", s.view !== "regime" && s.view !== "both");
    stage.replaceChildren(); stage.style.minHeight = "";
    if (s.view === "row") {
      // Same strip size and place as the next two steps, so nothing jumps when the squares fill in.
      const st = PA.strip(PA.el("div"), "0".repeat(K), { size: 34 });
      hover(st, null);
      const ex = PA.el("div", { class: "ex" });
      for (const [cls, ranks] of [["c", [1, 2, 3]], ["p", [K - 2, K - 1, K]]]) {
        const ol = PA.el("ol", { class: cls });
        ranks.forEach((r) => ol.appendChild(PA.el("li", {}, short(r))));
        ex.appendChild(ol);
      }
      const row = PA.el("div");
      row.append(st, ends(), ex);
      if (!played && !measuring && !reduced) { played = true; slideIn(stage, row, st); }
      stage.appendChild(row);
    } else if (s.view === "regime") {
      const st = PA.strip(PA.el("div"), s.flags, { size: 34 });
      hover(st, s.flags);
      const chart = PA.el("div");
      stage.append(st, ends(), payLegend(s.type), chart);
      payChart(chart, s.type);
    } else {
      const two = PA.el("div", { class: "two" }), charts = [];
      for (const [type, name, flags] of [["peri", "Earlier automation", past], ["core", "AI", ai]]) {
        const col = PA.el("div");
        const h = PA.el("h3"); h.append(PA.el("span", { class: "rg " + type }, type === "core" ? "Core → commoditization" : "Periphery → winner-take-all"));
        const st = PA.strip(PA.el("div"), flags, { size: 22 });
        hover(st, flags);
        const chart = PA.el("div");
        col.append(h, st, payLegend(type), chart, PA.el("p", {}, `${name}: ${PA.VERDICT[type].detail}`));
        two.appendChild(col);
        charts.push([chart, type]);
      }
      stage.appendChild(two);                       // in the page first, so the charts can read their width
      charts.forEach(([chart, type]) => payChart(chart, type, 180));
    }
    const last = i === STEPS.length - 1;
    $("back").style.visibility = i ? "visible" : "hidden";
    if (last) $("next").replaceChildren(PA.el("span", { class: "wide" }, "Find your job on the map"), PA.el("span", { class: "narrow" }, "Find your job"));
    else $("next").textContent = "Next";
    const dots = $("dots"); dots.replaceChildren();
    STEPS.forEach((_, j) => dots.appendChild(PA.el("span", j === i ? { class: "on" } : {})));
  }
  $("back").addEventListener("click", () => { if (i > 0) { i--; draw(); } });
  $("next").addEventListener("click", () => {
    if (i < STEPS.length - 1) { i++; draw(); }
    else { document.getElementById("find").scrollIntoView({ behavior: "smooth" }); document.querySelector("#picker input").focus({ preventScroll: true }); }
  });
  document.addEventListener("keydown", (e) => {
    if (e.target.tagName === "INPUT") return;
    if (e.key === "ArrowRight" && i < STEPS.length - 1) { i++; draw(); }
    if (e.key === "ArrowLeft" && i > 0) { i--; draw(); }
  });
  // Reserve the height of the tallest title, so the strip sits at the same place in every step.
  // The buttons are above the picture (they never move), and each step takes only the room it needs.
  function fit() {
    const title = $("step-t"), keep = i;
    title.style.minHeight = "0";
    let titleH = 0;
    measuring = true;
    for (i = 0; i < STEPS.length; i++) { draw(); titleH = Math.max(titleH, title.offsetHeight); }
    measuring = false;
    title.style.minHeight = titleH + "px";
    i = keep;
    draw();
  }
  fit();
  document.addEventListener("pa-theme", draw);
  let rt; window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(fit, 150); });
})();
