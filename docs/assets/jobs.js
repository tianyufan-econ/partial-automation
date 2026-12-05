(async () => {
  await PA.init();
  const occs = await PA.load("data/occupations.json");
  const hp = PA.hashParams();
  const state = {
    q: hp.get("q") || "", lens: ["past", "aip"].includes(hp.get("lens")) ? hp.get("lens") : "ai",
    verdict: hp.get("show") || "all", group: hp.get("field") || "all", sort: hp.get("sort") || "emp", shown: 48,
    few: hp.get("few") === "1",            // jobs the technology barely touches are left out of "all jobs" until asked for
  };
  const $ = (id) => document.getElementById(id);
  const tilt = (o, lens) => o.e[lens][0] - o.e[lens][1];

  PA.seg($("seg-lens"), [["ai", "AI"], ["aip", "Prospective AI"], ["past", "Earlier automation"]], state.lens, (v) => { state.lens = v; state.shown = 48; draw(); });
  const fill = (sel, opts, val) => { sel.replaceChildren(); for (const [v, l] of opts) { const o = PA.el("option", { value: v }, l); if (v === val) o.selected = true; sel.appendChild(o); } };
  fill($("verdict"), [["all", "all jobs"], ["core", "commoditization (core)"], ["peri", "winner-take-all (periphery)"], ["mixed", "both forces"], ["none", "too few tasks to call"]], state.verdict);
  fill($("group"), [["all", "all fields"], ...Object.entries(PA.GROUPS).map(([k, v]) => [k, v])], state.group);
  fill($("sort"), [["emp", "most workers"], ["core", "strongest commoditization"], ["peri", "strongest winner-take-all"], ["shift", "biggest swing from winner-take-all to commoditization"], ["az", "name"]], state.sort);
  $("q").value = state.q;
  let t;
  $("q").addEventListener("input", () => { clearTimeout(t); t = setTimeout(() => { state.q = $("q").value; state.shown = 48; draw(); }, 150); });
  $("verdict").addEventListener("change", (e) => { state.verdict = e.target.value; state.shown = 48; draw(); });
  $("group").addEventListener("change", (e) => { state.group = e.target.value; state.shown = 48; draw(); });
  $("sort").addEventListener("change", (e) => { state.sort = e.target.value; state.shown = 48; draw(); });
  $("more").addEventListener("click", () => { state.shown += 96; draw(); });
  $("few-line").addEventListener("click", (e) => { if (e.target.id !== "few-btn") return; e.preventDefault(); state.few = !state.few; state.shown = 48; draw(); });

  function draw() {
    PA.setHash({ q: state.q, lens: state.lens, show: state.verdict, field: state.group, sort: state.sort, few: state.few ? 1 : 0 });
    const L = PA.LENS[state.lens], q = state.q.trim().toLowerCase();
    const base = occs.filter((o) => PA.matches(o, q) && (state.group === "all" || o.code.slice(0, 2) === state.group));
    const nFew = base.filter((o) => o.v[L] === "none").length;
    const hideFew = state.verdict === "all" && !state.few && !q;     // a search always finds its job
    let rows = base.filter((o) => state.verdict === "all" ? (!hideFew || o.v[L] !== "none") : o.v[L] === state.verdict);
    const by = {
      emp: (a, b) => (b.emp || 0) - (a.emp || 0),
      core: (a, b) => tilt(b, state.lens) - tilt(a, state.lens),
      peri: (a, b) => tilt(a, state.lens) - tilt(b, state.lens),
      shift: (a, b) => (tilt(b, "ai") - tilt(b, "past")) - (tilt(a, "ai") - tilt(a, "past")),
      az: (a, b) => a.title.localeCompare(b.title),
    }[state.sort];
    rows = rows.sort(by);
    $("lens-note").textContent = state.lens === "aip"
      ? "Prospective AI: what AI can do today, plus the tasks it cannot yet do mainly because it is not yet good enough."
      : state.lens === "past" ? "Earlier automation: robots, dedicated equipment, and software, without AI." : "AI: what AI can do today.";
    const wall = $("wall"); wall.replaceChildren();
    rows.slice(0, state.shown).forEach((o) => wall.appendChild(PA.jobTile(o, state.lens)));
    const workers = d3.sum(rows, (o) => o.emp || 0);
    $("count").textContent = rows.length
      ? `${rows.length.toLocaleString("en-US")} jobs, ${PA.fmt.compact(workers)} workers. Showing ${Math.min(state.shown, rows.length)}.`
      : "No job matches. Try a shorter word, an everyday name such as “doctor” or “lawyer”, an O*NET code, or “all fields” above.";
    // One line on the jobs left out: how many, and a way to bring them back
    const tech = { ai: "AI", aip: "prospective AI", past: "earlier automation" }[state.lens];
    const few = $("few-line"); few.replaceChildren();
    if (state.verdict === "all" && !q && nFew) {
      const n = nFew.toLocaleString("en-US"), jobs = nFew === 1 ? "job is" : "jobs are";
      few.append(hideFew ? `${n} ${jobs} barely touched by ${tech} and not shown. ` : `Including ${n} ${jobs.split(" ")[0]} barely touched by ${tech}. `,
        PA.el("a", { href: "#", id: "few-btn" }, hideFew ? "Show them" : "Hide them"));
    }
    few.classList.toggle("hidden", !few.childNodes.length);
    $("map-link").href = `map.html#tech=${state.lens}`;                  // the map opens on the same technology
    $("more").classList.toggle("hidden", rows.length <= state.shown);
  }
  draw();
  document.addEventListener("pa-theme", draw);
})();
