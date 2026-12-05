// The idea in 90 seconds: eight scenes on one timeline, captions only.
// Every scene is a function of time, so play, pause and the slider all draw the same frames.
(async () => {
  await PA.init();
  const [occs, res] = await Promise.all([PA.load("data/occupations.json"), PA.load("data/results.json")]);
  const byCode = Object.fromEntries(occs.map((o) => [o.code, o]));
  const tw = byCode["27-3042.00"], K = tw.n;                       // technical writers, as in the home-page story
  const FLAGS = { peri: tw.s[PA.LENS.past], core: tw.s[PA.LENS.ai] };
  const PAY = PAmodel.estimatedPay(res);                           // the same pay changes the story draws (Figure 13)
  const W = 1280, H = 720;
  // Scene 7's jobs: core-tilted, periphery-tilted and in between under current AI.
  const TODAY = ["43-4051.00", "41-2031.00", "15-1252.00", "29-1141.00", "23-2011.00", "43-3031.00"];
  const svg = d3.select("#stage").insert("svg", ":first-child").attr("viewBox", `0 0 ${W} ${H}`).attr("role", "img")
    .attr("aria-label", "Animated explainer. The caption below the picture carries the same content.");
  const g = svg.append("g");
  const clamp = (v) => Math.max(0, Math.min(1, v));
  const ph = (t, a, b) => d3.easeCubicInOut(clamp((t - a) / (b - a)));   // progress of a move that runs from second a to b
  let C = {};
  const colours = () => {
    C = { ink: PA.css("--ink"), ink2: PA.css("--ink-2"), muted: PA.css("--muted"), core: PA.css("--core"), peri: PA.css("--peri"),
          axis: PA.css("--axis"), grid: PA.css("--grid"), surface2: PA.css("--surface-2"), bg: PA.css("--bg"),
          coreInk: PA.css("--core-ink"), periInk: PA.css("--peri-ink"), onCore: PA.css("--on-core"), onPeri: PA.css("--on-peri") };
  };

  // ------------------------------------------------------------------ drawing helpers
  function label(sel, x, y, s, size, o = {}) {
    // Big labels are set slightly smaller than their nominal size and tightened so they fit the frame.
    return sel.append("text").attr("x", x).attr("y", y).attr("text-anchor", o.anchor || "middle").attr("font-size", o.display ? size * 0.86 : size)
      .style("font-family", "var(--font)").style("font-weight", o.weight || (o.display ? 600 : 400))
      .style("letter-spacing", o.display ? "-0.035em" : null).style("fill", o.fill || C.ink).text(s);
  }
  function pill(sel, cx, cy, s, fill, size = 26) {
    // Label colors with 4.5:1 contrast in both themes: white or dark on the darker blue, dark ink on orange.
    const core = fill === C.core, bg = core ? C.coreInk : fill, ink = core ? C.onCore : C.onPeri;
    const gg = sel.append("g");
    const t = label(gg, cx, cy + size * 0.35, s, size, { weight: 600, fill: ink });
    const w = t.node().getComputedTextLength() + size * 1.5;
    gg.insert("rect", "text").attr("x", cx - w / 2).attr("y", cy - size * 0.85).attr("width", w).attr("height", size * 1.7).attr("rx", size * 0.85).attr("fill", bg);
    return gg;
  }
  // A bar from y0 to ye that ends in an arrowhead (up for a gain, down for a loss).
  function arrow(xl, w, y0, ye) {
    const dir = ye < y0 ? -1 : 1, len = Math.abs(ye - y0), xc = xl + w / 2;
    if (len < 3) return `M${xl},${y0 - 2}H${xl + w}V${y0 + 2}H${xl}Z`;
    const head = Math.min(len, w * 0.6), ys = ye - dir * head, shaft = w * 0.5;
    return `M${xc - shaft / 2},${y0}V${ys}H${xl}L${xc},${ye}L${xl + w},${ys}H${xc + shaft / 2}V${y0}Z`;
  }
  const squareFill = (i, n) => PA.squareColor(n > 1 ? 1 - i / (n - 1) : 1);

  // ------------------------------------------------------------------ scene 1: the hook
  function hook(g) {
    const t1 = label(g, 640, 215, "AI can do part of a job.", 56, { display: true });
    const t2 = label(g, 640, 295, "Which part matters more than how much.", 40, { display: true, fill: C.ink2 });
    const rows = g.append("g");
    ["27-3042.00", "23-1011.00", "15-1252.00"].map((c) => byCode[c]).filter(Boolean).forEach((o, r) => {
      const y = 410 + r * 70, x0 = 430, x1 = 1060, step = (x1 - x0) / o.n, f = o.s[PA.LENS.ai];
      label(rows, x0 - 20, y + 27, o.title, 24, { anchor: "end", fill: C.ink2 });
      for (let i = 0; i < o.n; i++) {
        rows.append("rect").attr("x", x0 + i * step).attr("y", y).attr("width", step - 4).attr("height", 38).attr("rx", 5)
          .attr("fill", f[i] === "1" ? squareFill(i, o.n) : "none").attr("stroke", C.axis).attr("class", f[i] === "1" ? "on" : "off");
      }
    });
    const on = rows.selectAll("rect.on");
    return (t) => {
      t1.attr("opacity", ph(t, 0, 0.7)); t2.attr("opacity", ph(t, 1.2, 1.9)); rows.attr("opacity", ph(t, 2.3, 3.1));
      const p = ph(t, 3.1, 4.5); on.attr("fill-opacity", p).attr("stroke-opacity", 1 - p);
    };
  }

  // ------------------------------------------------------------------ scene 2: a bundle of tasks, lined up
  const SLOT = [7, 2, 13, 9, 4, 15, 1, 11, 6, 3, 10, 14, 5, 12, 8];     // the rank sitting in each bundle slot
  // How far ahead the best workers are at each task: the ranking is by this gap, so it falls from the
  // core to the periphery. The heights are illustrative and fall evenly with rank.
  const gapHeight = (i, hmax) => 40 + (hmax - 40) * (K > 1 ? 1 - i / (K - 1) : 1);
  const GAP_TITLE = "How far ahead the best workers are, task by task";
  const gapHead = (sel, x0, xEnd, y) => {                              // the title, and a tag saying the heights are not data
    label(sel, x0, y, GAP_TITLE, 24, { anchor: "start", weight: 600 });
    label(sel, xEnd, y, "Illustration", 20, { anchor: "end", fill: C.muted });
  };

  function lineUp(g) {
    const title = label(g, 640, 70, "A technical writer’s 15 tasks", 42, { display: true });
    const size = 62, step = 72, x0 = (W - (K * step - (step - size))) / 2, yRow = 200, xEnd = x0 + K * step - (step - size);
    const slot = (rank) => (K === 15 ? SLOT.indexOf(rank) : rank - 1);
    const sq = d3.range(1, K + 1).map((rank) => {
      const s = slot(rank);
      return { b: [640 + (s % 5 - 2) * 80 - size / 2, 230 + Math.floor(s / 5) * 80], r: [x0 + (rank - 1) * step, yRow] };
    });
    const rects = g.append("g").selectAll("rect").data(sq).join("rect").attr("width", size).attr("height", size).attr("rx", 8)
      .attr("fill", C.surface2).attr("stroke", C.axis).attr("stroke-width", 1.5);
    const ends = g.append("g");
    label(ends, x0, yRow + size + 40, "Core: skill matters most", 28, { anchor: "start", weight: 600, fill: C.coreInk });     // text shades: the orange mark fails contrast as lettering
    label(ends, xEnd, yRow + size + 40, "Periphery: skill matters least", 28, { anchor: "end", weight: 600, fill: C.periInk });
    const ex = g.append("g");
    for (const [x, anchor, s] of [[x0 + size / 2, "start", "Organizing and writing the material"], [xEnd - size / 2, "end", "Typing and distribution"]]) {
      label(ex, x + (anchor === "start" ? -12 : 12), yRow - 58, s, 24, { anchor, fill: C.ink2 });
      ex.append("line").attr("x1", x).attr("x2", x).attr("y1", yRow - 46).attr("y2", yRow - 8).attr("stroke", C.axis).attr("stroke-width", 2);
    }
    // The skill gap, task by task: tall at the core, short at the periphery.
    const base = 630, hmax = 190, gap = g.append("g");
    gapHead(gap, x0, xEnd, base - hmax - 26);
    gap.append("line").attr("x1", x0 - 10).attr("x2", xEnd + 10).attr("y1", base).attr("y2", base).attr("stroke", C.axis).attr("stroke-width", 2);
    const bars = g.append("g").selectAll("rect").data(d3.range(K)).join("rect").attr("x", (i) => x0 + i * step).attr("width", size).attr("rx", 5).attr("fill", C.ink2);
    return (t) => {
      const p = ph(t, 2.4, 4.2);
      title.attr("opacity", ph(t, 0, 0.6));
      rects.attr("x", (d) => d.b[0] + (d.r[0] - d.b[0]) * p).attr("y", (d) => d.b[1] + (d.r[1] - d.b[1]) * p);
      ends.attr("opacity", ph(t, 4.3, 4.8)); ex.attr("opacity", ph(t, 5.0, 5.5));
      gap.attr("opacity", ph(t, 7.0, 7.5));
      bars.attr("height", (i) => gapHeight(i, hmax) * ph(t, 7.3 + i * 0.07, 8.2 + i * 0.07))
        .attr("y", (i) => base - gapHeight(i, hmax) * ph(t, 7.3 + i * 0.07, 8.2 + i * 0.07));
    };
  }

  // ------------------------------------------------------------------ scenes 3 and 4: where it lands, who gains, what the theory predicts
  function regime(type) {
    return (g) => {
      const flags = FLAGS[type], up = type === "peri", color = up ? C.peri : C.core;
      const size = 54, step = 64, x0 = (W - (K * step - (step - size))) / 2, xEnd = x0 + K * step - (step - size), yRow = 100;
      const n = PA.count(flags);
      label(g, x0, yRow - 24, up ? "Earlier automation" : "AI", 32, { anchor: "start", weight: 600 });
      const count = label(g, xEnd, yRow - 24, `${n} of ${K} tasks`, 26, { anchor: "end", fill: C.ink2 });
      g.append("g").selectAll("rect").data(d3.range(K)).join("rect").attr("x", (i) => x0 + i * step).attr("y", yRow).attr("width", size).attr("height", size)
        .attr("rx", 7).attr("fill", C.surface2).attr("stroke", C.axis).attr("stroke-width", 1.5);
      const exposed = d3.range(K).filter((i) => flags[i] === "1"), isExposed = new Set(exposed);
      const on = g.append("g").selectAll("rect").data(exposed).join("rect").attr("x", (i) => x0 + i * step).attr("y", yRow).attr("width", size).attr("height", size)
        .attr("rx", 7).attr("fill", (i) => squareFill(i, K));
      label(g, x0, yRow + size + 34, "Core: skill matters most", 22, { anchor: "start", weight: 600, fill: C.coreInk });
      label(g, xEnd, yRow + size + 34, "Periphery: skill matters least", 22, { anchor: "end", weight: 600, fill: C.periInk });

      // Timeline. s1: part one starts (who gains in productivity). sb: the bridge from productivity to pay
      // (core only: the pay arrows that follow point down). s2: part two starts (pay).
      const s1 = up ? 3.0 : 2.2, sb = up ? null : 7.3, s2 = up ? 8.6 : 12.0;

      // Part one: why the gains are uneven. The skill gap under each task; where the technology works, the gap is gone.
      const base = 520, hmax = 220, A = g.append("g");
      gapHead(A, x0, xEnd, 236);
      A.append("line").attr("x1", x0 - 10).attr("x2", xEnd + 10).attr("y1", base).attr("y2", base).attr("stroke", C.axis).attr("stroke-width", 2);
      // A dashed outline stays where each automated task's gap was, so the bar reads as a gap closed, not output lost.
      const ghosts = A.append("g").selectAll("rect").data(exposed).join("rect").attr("x", (i) => x0 + i * step).attr("width", size).attr("rx", 5)
        .attr("y", (i) => base - gapHeight(i, hmax)).attr("height", (i) => gapHeight(i, hmax))
        .attr("fill", "none").attr("stroke", C.muted).attr("stroke-width", 1.5).attr("stroke-dasharray", "6 5");
      const bars = A.append("g").selectAll("rect").data(d3.range(K)).join("rect").attr("x", (i) => x0 + i * step).attr("width", size).attr("rx", 5);
      const tech = label(A, up ? xEnd : x0, base + 32, "done by the technology: the same for everyone", 22, { anchor: up ? "end" : "start", fill: C.ink2 });
      const move = A.append("g");
      if (up) {                                              // with the periphery handed off, working time goes to the core
        const yA = 288, xa = x0 + 10.6 * step, xb = x0 + 4.2 * step;
        move.append("line").attr("x1", xa).attr("x2", xb + 14).attr("y1", yA).attr("y2", yA).attr("stroke", C.ink).attr("stroke-width", 3);
        move.append("path").attr("d", `M${xb},${yA}l16,-9v18z`).attr("fill", C.ink);
        label(move, xa + 14, yA + 8, "workers’ time moves to the core", 22, { anchor: "start" });
      }
      // The takeaway is about productivity; pay comes in part two, after the price of the job's output adjusts.
      const l2 = label(A, 640, up ? 630 : 612, up ? "Productivity rises most for the most skilled." : "Productivity rises most for the least skilled.", 34, { weight: 600 });
      const l3 = label(A, 640, 668, up ? "" : "But more output can lower the job’s price.", 28, { fill: C.ink2 });

      // Part two: change in pay, lowest to highest paid, from the paper's estimates for earlier automation.
      const data = PAY[type], bw = 54, ax0 = 240, ax1 = 1040 - bw, gap = (ax1 - ax0) / (data.length - 1);
      const span = 215, maxAbs = d3.max(data, Math.abs), y0 = up ? 600 : 362, yEnd = (v) => y0 - (v / maxAbs) * span;
      const frame = g.append("g");
      label(frame, ax0 - 30, up ? y0 - span - 62 : y0 - 76, `What happened 1980–2019 where earlier automation reached the ${up ? "periphery" : "core"}: pay relative to other jobs`, 22, { anchor: "start", weight: 600 });
      frame.append("line").attr("x1", ax0 - 30).attr("x2", ax1 + bw + 30).attr("y1", y0).attr("y2", y0).attr("stroke", C.ink2).attr("stroke-width", 2.5);
      label(frame, ax0 - 44, y0 + 8, "lowest paid", 22, { anchor: "end", fill: C.ink2 });      // at the two ends of the zero line
      label(frame, ax1 + bw + 44, y0 + 8, "highest paid", 22, { anchor: "start", fill: C.ink2 });
      const arrows = g.append("g").selectAll("path").data(data).join("path").attr("fill", color);
      const notes = g.append("g"), last = data.length - 1;
      if (up) {
        label(notes, ax1 + bw, yEnd(data[last]) - 16, "the top pulls ahead", 26, { anchor: "end", weight: 600 });
        label(notes, ax0 + bw + 14, y0 + 40, "the bottom loses", 24, { anchor: "start", weight: 600 });
      } else label(notes, ax1 + bw, yEnd(data[last]) + 38, "the top loses most", 26, { anchor: "end", weight: 600 });
      const tag = pill(g, 640, up ? 262 : 668, PA.VERDICT[type].pair, color, 30);
      return (t) => {
        on.attr("opacity", (i, k) => ph(t, 0.4 + k * 0.25, 0.9 + k * 0.25));
        count.attr("opacity", ph(t, 1.6, 2.1));
        // part one: the takeaway stays up for about three seconds
        A.attr("opacity", ph(t, 0, 0.5) * (1 - ph(t, s2 - 0.5, s2)));
        const f = ph(t, s1, s1 + 1.0);
        const hh = (i) => { const h = gapHeight(i, hmax); return isExposed.has(i) ? h + (8 - h) * f : h; };
        bars.attr("height", hh).attr("y", (i) => base - hh(i)).attr("fill", (i) => (isExposed.has(i) ? d3.interpolateRgb(C.ink2, color)(f) : C.ink2));
        ghosts.attr("opacity", f);
        tech.attr("opacity", ph(t, s1 + 0.6, s1 + 1.2)); move.attr("opacity", ph(t, s1 + 1.0, s1 + 1.6));
        l2.attr("opacity", ph(t, s1 + 1.7, s1 + 2.3));
        l3.attr("opacity", sb === null ? 0 : ph(t, sb, sb + 0.5));
        // part two
        frame.attr("opacity", ph(t, s2, s2 + 0.5));
        arrows.attr("d", (v, j) => arrow(ax0 + j * gap, bw, y0, y0 + (yEnd(v) - y0) * ph(t, s2 + 0.5 + j * 0.12, s2 + 1.7 + j * 0.12)))
          .attr("opacity", ph(t, s2 + 0.3, s2 + 0.7));
        notes.attr("opacity", ph(t, s2 + 3.0, s2 + 3.5));
        tag.attr("opacity", ph(t, s2 + 3.6, s2 + 4.1));
      };
    };
  }

  // ------------------------------------------------------------------ scene 5: why
  function why(g) {
    const parts = [];
    for (const [type, cx] of [["core", 340], ["peri", 940]]) {
      const core = type === "core", color = core ? C.core : C.peri, gg = g.append("g");
      const head = pill(gg, cx, 80, core ? "Core automated" : "Periphery automated", color, 28);
      const box = gg.append("g");
      label(box, cx, 172, "the job", 22, { fill: C.muted });
      box.append("rect").attr("x", cx - 140).attr("y", 186).attr("width", 280).attr("height", 190).attr("rx", 14).attr("fill", C.surface2).attr("stroke", C.axis).attr("stroke-width", 2);
      // Six specialists stay put; eight less skilled workers either come in (core) or go out (periphery).
      d3.range(6).forEach((k) => box.append("circle").attr("cx", cx - 100 + k * 40).attr("cy", 226).attr("r", 12).attr("fill", C.ink));
      const inside = (k) => [cx - 105 + (k % 4) * 70, 286 + Math.floor(k / 4) * 46];
      const away = (k) => [cx + (core ? -1 : 1) * (215 + (k % 2) * 46), 270 + k * 16];
      const movers = d3.range(8).map((k) => {
        const moves = core ? k >= 4 : k < 5;                         // core: four more enter; periphery: five of eight leave
        return { a: moves && core ? away(k) : inside(k), b: moves && !core ? away(k) : inside(k) };
      });
      const dots = box.append("g").selectAll("circle").data(movers).join("circle").attr("r", 12).attr("fill", C.muted);
      const l1 = label(gg, cx, 432, core ? "Less skilled workers gain, so they compete" : "Less skilled workers gain nothing, so they leave", 26);
      const price = gg.append("g");
      label(price, cx - 20, 512, "Price of the job", 26, { anchor: "end", fill: C.ink2 });
      const mark = price.append("path").attr("fill", color);
      label(price, cx + 70, 512, core ? "falls" : "holds", 26, { anchor: "start", weight: 600 });
      const l2 = label(gg, cx, 592, core ? "The best gained little, and lose" : "The best keep their gains", 30, { weight: 600 });
      parts.push((t) => {
        head.attr("opacity", ph(t, 0, 0.6)); box.attr("opacity", ph(t, 0.4, 1.0)); l1.attr("opacity", ph(t, 1.4, 2.1));
        const p = ph(t, 1.8, 4.4);
        dots.attr("cx", (d) => d.a[0] + (d.b[0] - d.a[0]) * p).attr("cy", (d) => d.a[1] + (d.b[1] - d.a[1]) * p);
        price.attr("opacity", ph(t, 4.6, 5.3));
        mark.attr("d", core ? arrow(cx + 6, 34, 482, 482 + 44 * ph(t, 5.0, 6.2)) : `M${cx + 4},${500}h38v8h-38z`);
        l2.attr("opacity", ph(t, 6.8, 7.8));
      });
    }
    const key = g.append("g");
    key.append("circle").attr("cx", 400).attr("cy", 670).attr("r", 10).attr("fill", C.ink);
    label(key, 418, 678, "skilled incumbents, locked in", 22, { anchor: "start", fill: C.ink2 });
    key.append("circle").attr("cx", 760).attr("cy", 670).attr("r", 10).attr("fill", C.muted);
    label(key, 778, 678, "less skilled workers, mobile", 22, { anchor: "start", fill: C.ink2 });
    return (t) => { parts.forEach((f) => f(t)); key.attr("opacity", ph(t, 0.8, 1.4)); };
  }

  // ------------------------------------------------------------------ scene 6: the evidence
  function evidence(g) {
    const rows = res.quantile.filter((r) => r.spec === "C1").sort((a, b) => a.percentile - b.percentile);
    const m = { l: 170, r: 900, t: 170, b: 560 };
    const x = d3.scaleLinear().domain([5, 95]).range([m.l, m.r]);
    const y = d3.scaleLinear().domain(d3.extent(rows.flatMap((r) => [r.b_core - 1.96 * r.se_core, r.b_peri + 1.96 * r.se_peri]))).nice().range([m.b, m.t]);
    const title = label(g, 640, 90, "306 occupations, 1980 to 2017–19", 42, { display: true });
    const axes = g.append("g");
    for (const v of y.ticks(5)) {
      axes.append("line").attr("x1", m.l).attr("x2", m.r).attr("y1", y(v)).attr("y2", y(v)).attr("stroke", v === 0 ? C.ink2 : C.grid).attr("stroke-width", v === 0 ? 2.5 : 1);
      label(axes, m.l - 14, y(v) + 7, (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(1), 20, { anchor: "end", fill: C.muted });
    }
    for (const [p, s] of [[5, "5th"], [50, "50th"], [95, "95th"]]) label(axes, x(p), m.b + 38, s, 22, { fill: C.muted });
    label(axes, (m.l + m.r) / 2, m.b + 78, "percentile of pay within the occupation", 22, { fill: C.ink2 });
    label(axes, m.l, m.t - 24, "Change in log wages per unit of exposure, relative to unexposed jobs", 22, { anchor: "start", fill: C.ink2 });
    label(axes, (m.l + m.r) / 2, m.b + 112, "shaded: 95% confidence interval", 18, { fill: C.muted });
    const clip = g.append("clipPath").attr("id", "reveal").append("rect").attr("x", m.l - 8).attr("y", 0).attr("height", H).attr("width", 0);
    const plot = g.append("g").attr("clip-path", "url(#reveal)");
    const ends = g.append("g");
    for (const [k, color, s] of [["core", C.core, "Core: commoditization"], ["peri", C.peri, "Periphery: winner-take-all"]]) {
      plot.append("path").attr("d", d3.area().x((r) => x(r.percentile)).y0((r) => y(r["b_" + k] - 1.96 * r["se_" + k])).y1((r) => y(r["b_" + k] + 1.96 * r["se_" + k]))(rows))
        .attr("fill", color).attr("opacity", 0.14);
      plot.append("path").attr("d", d3.line().x((r) => x(r.percentile)).y((r) => y(r["b_" + k]))(rows)).attr("fill", "none").attr("stroke", color)
        .attr("stroke-width", 5).attr("stroke-linejoin", "round").attr("stroke-linecap", "round");
      const lastRow = rows[rows.length - 1];
      ends.append("circle").attr("cx", x(95)).attr("cy", y(lastRow["b_" + k])).attr("r", 9).attr("fill", color);
      label(ends, x(95) + 22, y(lastRow["b_" + k]) + 9, s, 26, { anchor: "start", weight: 600 });
    }
    return (t) => {
      title.attr("opacity", ph(t, 0, 0.6)); axes.attr("opacity", ph(t, 0.4, 1.0));
      clip.attr("width", (m.r - m.l + 16) * ph(t, 1.2, 4.8));
      ends.attr("opacity", ph(t, 4.8, 5.4));
    };
  }

  // ------------------------------------------------------------------ scene 7: AI today
  function today(g) {
    // Six familiar jobs, large enough to read on a phone.
    const top = TODAY.map((c) => byCode[c]).filter(Boolean);
    const head = label(g, 50, 78, "Six jobs: the tasks AI can do today", 30, { anchor: "start", weight: 600 });
    const cw = 720, cells = top.map((o, k) => {
      const gx = 50, gy = 140 + k * 88, cell = g.append("g"), sw = cw / o.n, f = o.s[PA.LENS.ai];
      label(cell, gx, gy, o.title.length > 44 ? o.title.slice(0, 43) + "…" : o.title, 24, { anchor: "start", fill: C.ink2 });
      for (let i = 0; i < o.n; i++) {
        cell.append("rect").attr("x", gx + i * sw).attr("y", gy + 12).attr("width", Math.max(2, sw - 3)).attr("height", 34).attr("rx", 4)
          .attr("fill", f[i] === "1" ? squareFill(i, o.n) : "none").attr("stroke", f[i] === "1" ? "none" : C.axis);
      }
      return cell;
    });
    const X = 850, full = 330, groups = [];
    const intro = g.append("g");
    label(intro, X, 196, "Share of US workers in jobs", 24, { anchor: "start", fill: C.ink2 });
    label(intro, X, 228, "where it reaches mostly…", 24, { anchor: "start", fill: C.ink2 });
    for (const [k, name, y] of [["ai", "AI today", 300], ["aip", "Prospective AI", 480]]) {
      const s = res.shares[k], gg = g.append("g");
      label(gg, X, y, name, 28, { anchor: "start", weight: 600 });
      const bars = [["core", C.core, "the core"], ["peri", C.peri, "the periphery"]].map(([side, color, what], j) => {
        const by = y + 22 + j * 52;
        gg.append("rect").attr("x", X).attr("y", by).attr("width", full * s[side]).attr("height", 36).attr("rx", 5).attr("fill", color);
        label(gg, X + full * s[side] + 12, by + 26, `${Math.round(100 * s[side])}% ${what}`, 22, { anchor: "start" });
        return null;
      });
      groups.push({ gg, bars });
    }
    return (t) => {
      head.attr("opacity", ph(t, 0, 0.5));
      cells.forEach((c, k) => c.attr("opacity", ph(t, 0.2 + k * 0.2, 0.7 + k * 0.2)));
      intro.attr("opacity", ph(t, 1.9, 2.5));
      groups.forEach(({ gg }, i) => { const a = i === 0 ? 2.4 : 5.5; gg.attr("opacity", ph(t, a, a + 0.7)); });
    };
  }

  // ------------------------------------------------------------------ scene 8: the close
  function close(g) {
    const a = label(g, 640, 235, "Will AI commoditize your job,", 60, { display: true });
    const b = label(g, 640, 312, "or make it winner-take-all?", 60, { display: true });
    const tags = g.append("g");
    pill(tags, 410, 420, PA.VERDICT.core.pair, C.core, 28); pill(tags, 860, 420, PA.VERDICT.peri.pair, C.peri, 28);
    const cta = g.append("a").attr("href", "jobs.html").attr("aria-label", "Look up your job").style("cursor", "pointer").style("text-decoration", "none");
    cta.on("click", (e) => e.stopPropagation());              // the stage's own click plays and pauses
    cta.append("rect").attr("x", 640 - 190).attr("y", 498).attr("width", 380).attr("height", 76).attr("rx", 38).attr("fill", C.ink);
    label(cta, 640, 549, "Look up your job", 36, { weight: 600, fill: C.bg });
    const by = label(g, 640, 650, "Tianyu Fan and Pascual Restrepo · A Theory of Partial Automation", 24, { fill: C.muted });
    return (t) => { a.attr("opacity", ph(t, 0, 0.6)); b.attr("opacity", ph(t, 0.4, 1.0)); tags.attr("opacity", ph(t, 1.2, 1.8)); cta.attr("opacity", ph(t, 2.0, 2.6)).style("pointer-events", t > 2.2 ? "auto" : "none"); by.attr("opacity", ph(t, 2.5, 3.2)); };
  }

  // ------------------------------------------------------------------ timeline and captions
  // Captions are timed to be read while the picture moves: about 16 characters a second at most.
  const SCENES = [
    { dur: 6, build: hook, caps: [[0, "AI can do part of a job. Which part matters more than how much."]] },
    { dur: 12, build: lineUp, caps: [[0, "A job is a bundle of tasks."], [2.4, "Line them up by where skill matters most. That end is the core."],
      [7.0, "At the core, the best are far ahead. At the periphery, skill matters little."]] },
    { dur: 16, build: regime("peri"), caps: [[0, "Earlier automation can do the periphery."],
      [3.0, "Workers shift to the core. Productivity rises most for the most skilled."],
      [8.6, "The theory predicts winner-take-all: the best pull ahead."]] },
    { dur: 19, build: regime("core"), caps: [[0, "AI can do the core."],
      [1.8, "AI closes the gap on those tasks. Productivity rises most for the least skilled."],
      [7.3, "More output can lower the job’s price, so pay need not rise."],
      [11.8, "The theory predicts commoditization: pay levels out, and the best lose their edge."]] },
    { dur: 11, build: why, caps: [[0, "Why? It depends on the workers who can move between jobs."], [4.4, "If they gain, competition lowers the price. If not, they leave, and the best keep their gains."]] },
    { dur: 10, build: evidence, caps: [[0, "It happened before, from 1980 to 2017–19."], [2.6, "Where automation reached the core, top wages grew least, relative to other jobs. At the periphery, they grew most."]] },
    { dur: 11, build: today, caps: [[0, "Today, more workers are in jobs where AI reaches the core than the periphery."], [5.5, "If AI overcomes its capability limits, the gap grows much wider."]] },
    { dur: 5, build: close, caps: [[0, "Will AI commoditize your job, or make it winner-take-all? Look up your job."]] },
  ];
  let total = 0;
  for (const s of SCENES) { s.start = total; total += s.dur; }
  const TOTAL = total;

  // A transcript: every caption, plus the numbers the charts show, for readers who cannot watch.
  (function transcript() {
    const root = document.getElementById("transcript");
    if (!root) return;
    const C1 = res.quantile.filter((r) => r.spec === "C1");
    const at = (p) => C1.find((r) => r.percentile === p);
    const lp = (v) => `${v >= 0 ? "+" : "−"}${Math.abs(100 * v).toFixed(0)}`;
    const pct = (v) => `${Math.round(100 * v)}%`;
    const extra = {
      evidence: `Chart: change in log wages per unit of exposure, 1980 to 2017–19, no controls. Core exposure: ${lp(at(5).b_core)} log points at the 5th percentile, ${lp(at(95).b_core)} at the 95th. `
        + `Peripheral exposure: ${lp(at(5).b_peri)} at the 5th, ${lp(at(95).b_peri)} at the 95th.`,
      today: `Chart: share of US workers in jobs where AI reaches mostly the core or mostly the periphery. AI today: ${pct(res.shares.ai.core)} core, ${pct(res.shares.ai.peri)} periphery. `
        + `Prospective AI: ${pct(res.shares.aip.core)} core, ${pct(res.shares.aip.peri)} periphery.`,
    };
    const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
    for (const s of SCENES) {
      const p = document.createElement("p");
      const tm = document.createElement("span"); tm.className = "muted"; tm.textContent = mmss(s.start) + "  ";
      p.append(tm, s.caps.map((c) => c[1]).join(" "));
      if (extra[s.build.name]) { const e = document.createElement("span"); e.className = "muted"; e.textContent = " " + extra[s.build.name]; p.append(e); }
      root.appendChild(p);
    }
  })();

  const capEl = document.getElementById("caption"), seek = document.getElementById("seek"), timeEl = document.getElementById("time");
  const playBtn = document.getElementById("play"), big = document.getElementById("bigplay"), stage = document.getElementById("stage");
  seek.max = TOTAL;
  const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  let t = 0, playing = false, last = 0, cur = -1, upd = null, capText = null;

  function render() {
    // Before the first play, show the finished opening frame rather than an empty stage.
    const at = !playing && t === 0 ? SCENES[0].dur - 0.01 : t;
    let i = SCENES.findIndex((s) => at < s.start + s.dur);
    if (i < 0) i = SCENES.length - 1;
    if (i !== cur) { cur = i; g.selectAll("*").remove(); upd = SCENES[i].build(g); }
    const lt = Math.min(at - SCENES[i].start, SCENES[i].dur);
    upd(lt);
    const cap = SCENES[i].caps.filter((c) => lt >= c[0]).pop()[1];
    if (cap !== capText) { capText = cap; capEl.textContent = cap; }
    seek.value = t;
    timeEl.textContent = `${clock(t)} / ${clock(TOTAL)}`;
  }
  function setPlaying(p) {
    playing = p;
    playBtn.textContent = p ? "Pause" : t >= TOTAL ? "Replay" : "Play";
    big.classList.toggle("hidden", p || t > 0);
    if (p) { last = performance.now(); schedule(); }
    render();
  }
  // Animation frames stop when the tab is hidden; the timer keeps the clock moving there.
  let raf = 0, timer = 0;
  function schedule() { raf = requestAnimationFrame(tick); timer = setTimeout(tick, 150); }
  function tick() {
    cancelAnimationFrame(raf); clearTimeout(timer);
    if (!playing) return;
    const now = performance.now();
    t = Math.min(TOTAL, t + (now - last) / 1000); last = now;
    render();
    if (t >= TOTAL) setPlaying(false); else schedule();
  }
  function toggle() { if (!playing && t >= TOTAL) t = 0; setPlaying(!playing); }
  function jump(to) { t = Math.max(0, Math.min(TOTAL, to)); last = performance.now(); render(); if (!playing) setPlaying(false); }

  playBtn.addEventListener("click", toggle);
  big.addEventListener("click", (e) => { e.stopPropagation(); toggle(); });
  stage.addEventListener("click", toggle);
  seek.addEventListener("input", () => jump(+seek.value));
  document.addEventListener("keydown", (e) => {
    if (["INPUT", "BUTTON", "A"].includes(e.target.tagName)) return;
    if (e.key === " " || e.key === "k") { e.preventDefault(); toggle(); }
    if (e.key === "ArrowRight") jump(t + 5);
    if (e.key === "ArrowLeft") jump(t - 5);
  });
  document.addEventListener("pa-theme", () => { colours(); cur = -1; render(); });
  colours();
  setPlaying(false);
  const t0 = +PA.hashParams().get("t");                 // watch.html#t=28 opens paused at that second
  if (t0 > 0) jump(t0);
  window.__paVideo = { jump, total: TOTAL, scenes: SCENES.map((s) => s.start) };   // exposed for checking
})();
