(async () => {
  await PA.init();
  const [occs, fams, census] = await Promise.all([PA.load("data/occupations.json"), PA.load("data/families.json"), PA.load("data/census.json")]);
  const byCode = Object.fromEntries(occs.map((o) => [o.code, o]));
  const famLabel = Object.fromEntries(fams.map((f) => [f.code, f.label]));
  const censusTitle = Object.fromEntries(census.occs.map((o) => [o.occ, o.title]));
  const $ = (id) => document.getElementById(id);
  const hp0 = PA.hashParams();
  const state = { code: hp0.get("code") || "27-3042.00", open: null,
                  tech: ["ai", "aip", "past"].includes(hp0.get("tech")) ? hp0.get("tech") : "ai" };
  PA.seg($("seg-tech"), [["ai", "AI"], ["aip", "Prospective AI"], ["past", "Earlier automation"]], state.tech,
         (v) => { state.tech = v; PA.setHash({ code: state.code, tech: v }); render(); });
  let doc = null;

  const picker = PA.combo($("picker"), occs, (code) => { state.code = code; state.open = null; show(); }, "Look up another job…");
  $("share").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(location.href); $("share").textContent = "Link copied"; }
    catch (e) { $("share").textContent = "Copy the address bar"; }
    setTimeout(() => { $("share").textContent = "Copy link"; }, 1800);
  });
  window.addEventListener("hashchange", () => { const c = PA.hashParams().get("code"); if (c && c !== state.code) { state.code = c; state.open = null; show(); } });

  async function show() {
    const o = byCode[state.code];
    if (!o) return;
    doc = await PA.load(`data/occ/${o.code}.json`);
    PA.setHash({ code: o.code, tech: state.tech });
    document.title = `${o.title} · Partial Automation`;
    $("card").classList.remove("hidden");
    $("meta").textContent = `${PA.group(o.code)}, ${PA.fmt.compact(o.emp)} workers`;
    $("jtitle").textContent = o.title;
    render();
  }

  function render() {
    const o = byCode[state.code];
    const vAi = o.v[PA.LENS.ai], vPast = o.v[PA.LENS.past];
    const vSel = o.v[PA.LENS[state.tech]], V = $("verdict");
    V.replaceChildren(PA.el("span", { class: "vdot " + vSel }), PA.VERDICT[vSel].head(PA.LENS_NAME[state.tech]));
    const where = { core: "mostly at the core", peri: "mostly at the periphery", mixed: "at both ends", none: "" };
    const line = (lens) => {
      const n = PA.count(o.s[PA.LENS[lens]]), v = o.v[PA.LENS[lens]];
      const work = PA.fmt.pct((o.e[lens][0] + o.e[lens][1]) / 2);                  // share of the job's weighted work
      return n ? `${n} of ${o.n} tasks, ${work} of the work${where[v] ? ", " + where[v] : ""}` : `none of ${o.n} tasks`;
    };
    $("n-ai").textContent = line("ai");
    $("n-aip").textContent = line("aip");
    $("n-past").textContent = line("past");
    for (const [id, lens] of [["strip-ai", "ai"], ["strip-aip", "aip"], ["strip-past", "past"]]) {
      const st = PA.strip($(id), o.s[PA.LENS[lens]], { size: 30 });
      [...st.children].forEach((sq, k) => {
        const t = doc.tasks[k];
        sq.style.cursor = "pointer";
        sq.addEventListener("pointermove", (e) => PA.tip(e, t.l, [[null, `${k + 1} of ${o.n}`, "from core to periphery"]]));
        sq.addEventListener("pointerleave", PA.untip);
        sq.addEventListener("click", () => { state.open = t.n; matrix(); document.getElementById("row-" + t.n).scrollIntoView({ behavior: "smooth", block: "center" }); });
      });
    }
    // What the theory says, for AI and for earlier automation.
    const th = $("theory"); th.replaceChildren();
    // One box per prediction: technologies with the same verdict share a box.
    const groups = new Map();
    for (const [name, v] of [["AI", vAi], ["Prospective AI", o.v[PA.LENS.aip]], ["Earlier automation", vPast]]) {
      if (!groups.has(v)) groups.set(v, []);
      groups.get(v).push(name);
    }
    for (const [v, names] of groups) {
      const lc = (n) => (n === "AI" ? n : n.charAt(0).toLowerCase() + n.slice(1));
      const ns = [names[0], ...names.slice(1).map(lc)];
      const who = ns.length === 1 ? ns[0] : ns.slice(0, -1).join(", ") + " and " + ns[ns.length - 1];
      const b = PA.el("div", { class: "vbox " + v });
      b.append(PA.el("b", {}, `${who}: ${PA.VERDICT[v].theory.toLowerCase()}`), PA.VERDICT[v].detail);
      th.appendChild(b);
    }
    $("tasks-h").textContent = `All ${o.n} tasks, from core to periphery`;
    $("compare").href = `jobs.html#lens=${state.tech}`;
    $("map-btn").classList.toggle("hidden", o.x == null);                 // every occupation is on the map; kept for safety
    $("map-btn").href = `map.html#code=${o.code}&tech=${state.tech}`;
    $("map-link").href = `map.html#code=${o.code}&tech=${state.tech}`;
    matrix();
    numbers();
  }

  function cell(t, tech) {
    const c = PA.el("div", { class: "cl" });
    const on = PA.exposed(t.f, tech);
    if (on) { c.classList.add("on"); c.style.background = PA.squareColor(t.c); }
    c.setAttribute("aria-label", `${PA.LENS_NAME[tech]}: ${on ? "can do it" : "cannot do it"}`);
    return c;
  }
  // A column heading with a shorter form for phones; the full name stays available to screen readers.
  function mh(full, short) {
    const h = PA.el("div", { class: "mh", title: full });
    h.append(PA.el("span", { class: "full" }, full), PA.el("span", { class: "short", "aria-hidden": "true" }, short));
    return h;
  }
  function matrix() {
    const M = $("matrix"); M.replaceChildren();
    M.append(PA.el("div"), PA.el("div", { class: "end c", style: "grid-column:auto" }, "Core: skill matters most"), PA.el("div", { class: "mh" }, "AI"), mh("Prospective AI", "Pros­pective"), mh("Earlier automation", "Earlier"));
    for (const t of doc.tasks) {
      M.appendChild(PA.el("div", { class: "rk" }, String(t.r)));
      // A native button: Enter and Space work, and screen readers hear whether the details are open.
      const tk = PA.el("button", { class: "tk", type: "button", id: "row-" + t.n, "aria-expanded": String(state.open === t.n) }, t.l || t.d);
      if (state.open === t.n) tk.setAttribute("aria-controls", "dt-" + t.n);
      const toggle = () => { state.open = state.open === t.n ? null : t.n; matrix(); $("row-" + t.n).focus(); };
      tk.addEventListener("click", toggle);
      M.append(tk, cell(t, "ai"), cell(t, "aip"), cell(t, "past"));
      if (state.open === t.n) M.appendChild(detail(t));
    }
    M.appendChild(PA.el("div", { class: "end p" }, "Periphery: skill matters least"));
  }
  function detail(t) {
    const d = PA.el("div", { class: "dt", id: "dt-" + t.n });
    d.appendChild(PA.el("p", { style: "color:var(--ink)" }, t.d));
    const p1 = PA.el("p"); p1.append(PA.el("strong", {}, "Why this rank. "), t.cr); d.appendChild(p1);
    const p2 = PA.el("p");
    const f = t.fam.map((x) => famLabel[x] || x);
    if (f.length) {
      p2.append(PA.el("strong", {}, "What can do it. "), f.join("; ") + (t.f & PA.BIT.full ? ". The whole task." : ". A major part of it."));
      if (t.tr) p2.append(" " + t.tr);
    } else {
      p2.append(PA.el("strong", {}, "Why technology can’t do it yet. "), (PA.BOTTLENECK[t.b] || "–") + "." + (t.f & PA.BIT.aip ? " Counts toward prospective AI." : ""));
    }
    d.appendChild(p2);
    d.appendChild(PA.el("p", { class: "muted" }, `Share of the job’s work: ${PA.fmt.pct(t.w, 1)}. O*NET importance ${t.im ?? "–"} of 5${t.t ? "; O*NET’s own label: " + t.t.toLowerCase() : ""}.`));
    return d;
  }
  function numbers() {
    const o = byCode[state.code], t = $("numbers"); t.replaceChildren();
    const hr = document.createElement("tr");
    for (const h of ["Technology", "Core exposure", "Peripheral exposure", "Share of work exposed", "Tasks"]) hr.appendChild(PA.el("th", h === "Technology" ? {} : { class: "num" }, h));
    t.appendChild(hr);
    for (const k of Object.keys(PA.TECH)) {
      const [C, P] = o.e[k], tr = document.createElement("tr");
      tr.appendChild(PA.el("td", {}, PA.TECH[k]));
      tr.appendChild(PA.el("td", { class: "num" }, PA.fmt.x2(C)));
      tr.appendChild(PA.el("td", { class: "num" }, PA.fmt.x2(P)));
      tr.appendChild(PA.el("td", { class: "num" }, PA.fmt.pct((C + P) / 2)));
      tr.appendChild(PA.el("td", { class: "num" }, `${doc.tasks.filter((x) => PA.exposed(x.f, k)).length} of ${o.n}`));
      t.appendChild(tr);
    }
    const cz = o.census.map((c) => censusTitle[c]).filter(Boolean);
    $("scarce").textContent = `O*NET-SOC ${o.code}.${cz.length ? " Census occupation: " + cz.join("; ") + "." : ""} Mean wage ${PA.fmt.money(o.wage)} (May 2025 OEWS). What the job is distinctively paid for, in the model’s words: ${doc.scarce}`;
  }

  document.addEventListener("pa-theme", () => doc && render());
  show();
})();
