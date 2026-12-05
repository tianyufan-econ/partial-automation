(async () => {
  await PA.init();
  const [occs, idx] = await Promise.all([PA.load("data/occupations.json"), PA.load("data/tasks_index.json")]);
  const title = Object.fromEntries(occs.map((o) => [o.code, o.title]));
  const ntask = Object.fromEntries(occs.map((o) => [o.code, o.n]));
  const lower = idx.map((r) => r[4].toLowerCase());
  const hp = PA.hashParams();
  // With no query in the address, open on a worked example rather than an empty page.
  const state = { q: hp.has("q") ? hp.get("q") : "write reports", tech: hp.get("tech") || "all" };
  const q = document.getElementById("q");
  q.value = state.q;
  PA.seg(document.getElementById("seg-tech"), [["all", "All tasks"], ["past", "Past automation"], ["ai", "AI"], ["aip", "Prospective AI"]], state.tech, (v) => { state.tech = v; run(); });
  const quick = document.getElementById("quick");
  quick.appendChild(PA.el("span", { class: "ctl-label" }, "Try"));
  for (const s of ["write reports", "prepare budgets", "schedule", "inspect", "train", "answer questions", "maintain records", "diagnose"]) {
    const a = PA.el("a", { href: "#q=" + encodeURIComponent(s), class: "chip" }, s);
    a.style.fontSize = "13px"; a.style.padding = "2px 9px";
    a.addEventListener("click", (e) => { e.preventDefault(); q.value = s; state.q = s; run(); });
    quick.appendChild(a);
  }
  let t;
  q.addEventListener("input", () => { clearTimeout(t); t = setTimeout(() => { state.q = q.value; run(); }, 180); });

  const techLabel = (f) => {
    const out = [];
    if (f & (PA.BIT.rob | PA.BIT.equip)) out.push("Robots/equipment");
    if (f & PA.BIT.soft) out.push("Software");
    if (f & PA.BIT.ai) out.push("AI");
    else if (f & PA.BIT.aip) out.push("Prospective AI");
    return out;
  };

  function run() {
    PA.setHash({ q: state.q, tech: state.tech });
    const terms = state.q.toLowerCase().split(/\s+/).filter((w) => w.length > 1);
    const out = document.getElementById("out");
    if (!terms.length && state.tech === "all") { out.classList.add("hidden"); return; }      // a technology alone lists its tasks
    let hits = [];
    for (let i = 0; i < idx.length; i++) {
      if (!terms.every((w) => lower[i].includes(w))) continue;
      if (state.tech !== "all" && !PA.exposed(idx[i][3], state.tech)) continue;
      hits.push(idx[i]);
    }
    out.classList.remove("hidden");
    hist(hits);
    document.getElementById("count").textContent = hits.length > 300
      ? `${hits.length.toLocaleString("en-US")} tasks match; showing 300, most core first. Narrow the search to see the rest.`
      : `${hits.length.toLocaleString("en-US")} tasks match, most core first.`;
    hits = hits.sort((a, b) => b[2] - a[2]).slice(0, 300);
    const tb = document.querySelector("#tbl tbody");
    tb.replaceChildren();
    for (const [code, rank, c, f, d] of hits) {
      const tr = document.createElement("tr");
      tr.appendChild(PA.el("td", {}, d));
      const td = PA.el("td"); td.appendChild(PA.el("a", { href: `job.html#code=${code}` }, title[code])); tr.appendChild(td);
      tr.appendChild(PA.el("td", { class: "num" }, `${rank} of ${ntask[code]}`));
      const cc = PA.el("td"); cc.style.minWidth = "110px";
      const wrap = PA.el("div", { style: "display:flex;align-items:center;gap:6px" });
      const track = PA.el("div", { style: "position:relative;width:70px;height:8px;border-radius:4px;background:var(--track)" });
      const dot = PA.el("div", { style: `position:absolute;top:-2px;width:12px;height:12px;border-radius:50%;border:2px solid var(--surface);left:calc(${(1 - c) * 100}% - 6px)` });
      dot.style.background = PA.corenessColor(c);
      track.appendChild(dot); wrap.append(track, PA.el("span", { class: "small" }, c.toFixed(2)));
      cc.appendChild(wrap); tr.appendChild(cc);
      tr.appendChild(PA.el("td", { class: "small" }, techLabel(f).join(", ") || "–"));
      tb.appendChild(tr);
    }
  }

  function hist(hits) {
    const root = document.getElementById("hist");
    root.replaceChildren();
    document.getElementById("hist-title").textContent = `Where "${state.q.trim()}" sits in its occupations (${hits.length.toLocaleString("en-US")} tasks)`;
    const W = root.clientWidth || 700, H = 190, m = { t: 8, r: 12, b: 40, l: 44 };
    const bins = d3.bin().domain([0, 1]).thresholds(d3.range(0.1, 1, 0.1))(hits.map((h) => h[2]));
    const x = d3.scaleLinear().domain([1, 0]).range([m.l, W - m.r]);          // core on the left, as on every page
    const y = d3.scaleLinear().domain([0, d3.max(bins, (b) => b.length) || 1]).nice().range([H - m.b, m.t]);
    const svg = d3.select(root).append("svg").attr("width", W).attr("height", H).attr("role", "img").attr("aria-label", "Histogram of coreness");
    svg.append("g").selectAll("line").data(y.ticks(4)).join("line").attr("class", "gridline").attr("x1", m.l).attr("x2", W - m.r).attr("y1", y).attr("y2", y);
    svg.append("g").attr("class", "axis").attr("transform", `translate(0,${H - m.b})`).call(d3.axisBottom(x).ticks(5).tickSizeOuter(0));
    svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(4).tickSizeOuter(0));
    PA.endLabel(svg, m.l, H - 6, "core of its job", "core");
    PA.endLabel(svg, W - m.r, H - 6, "periphery of its job", "peri", "end");
    const bw = Math.min(48, Math.abs(x(0.1) - x(0)) - 2);
    svg.append("g").selectAll("path").data(bins).join("path")
      .attr("d", (b) => {
        const cx = (x(b.x0) + x(b.x1)) / 2, x0 = cx - bw / 2, y0 = y(b.length), yb = y(0), rr = Math.min(4, (yb - y0) / 2);
        return b.length ? `M${x0},${yb}V${y0 + rr}Q${x0},${y0} ${x0 + rr},${y0}H${x0 + bw - rr}Q${x0 + bw},${y0} ${x0 + bw},${y0 + rr}V${yb}Z` : "";
      })
      .attr("fill", (b) => PA.corenessColor((b.x0 + b.x1) / 2))
      .on("pointermove", (e, b) => PA.tip(e, `Coreness ${b.x0.toFixed(1)}–${b.x1.toFixed(1)}`, [[null, String(b.length), "tasks"]]))
      .on("pointerleave", PA.untip);
  }
  run();
  document.addEventListener("pa-theme", run);
})();
