// Shared helpers: header, footer, theme, data loading, colors, tooltip, combobox.
const PA = (() => {
  const NAV = [
    ["index.html", "The idea"],
    ["jobs.html", "Find your job"],
    ["map.html", "The map"],
    ["research.html", "For researchers"],
  ];
  const RESEARCH = [
    ["evidence.html", "Evidence"],
    ["theory.html", "Theory"],
    ["landscape.html", "All occupations"],
    ["tasks.html", "Tasks"],
    ["technologies.html", "Technologies"],
    ["methods.html", "Methods"],
    ["data.html", "Data"],
  ];
  // Public lenses: index into each occupation's strips (s) and verdicts (v).
  const LENS = { past: 0, ai: 1, aip: 2 };
  const LENS_NAME = { past: "Earlier automation", ai: "AI", aip: "Prospective AI" };
  const VERDICT = {
    core: { head: (t) => `${t} reaches the core: commoditization`, short: "Commoditization", pair: "Core → commoditization", theory: "Commoditization", detail: "Pay inside the job levels out, and the best lose their edge." },
    peri: { head: (t) => `${t} reaches the periphery: winner-take-all`, short: "Winner-take-all", pair: "Periphery → winner-take-all", theory: "Winner-take-all", detail: "Pay inside the job spreads out, and the best pull ahead." },
    mixed: { head: (t) => `${t} reaches both ends: the two forces offset`, short: "Both forces", pair: "Both ends → both forces", theory: "Both forces", detail: "Commoditization at the core and winner-take-all at the periphery pull in opposite directions." },
    none: { head: (t) => `${t} reaches too few of this job's tasks to call`, short: "Too few tasks to call", pair: "Too few tasks to call", theory: "Too few tasks to call", detail: "Fewer than two of the job's tasks, or under 5% of its work, are exposed: too few to say which end the technology reaches. One task can still be a large share of the work." },
  };
  const GROUPS = { 11: "Management", 13: "Business and finance", 15: "Computer and math", 17: "Architecture and engineering", 19: "Science", 21: "Community and social service",
    23: "Legal", 25: "Education", 27: "Arts, design, media", 29: "Healthcare practitioners", 31: "Healthcare support", 33: "Protective service", 35: "Food service",
    37: "Cleaning and grounds", 39: "Personal care", 41: "Sales", 43: "Office and administrative", 45: "Farming, fishing, forestry", 47: "Construction and extraction",
    49: "Installation and repair", 51: "Production", 53: "Transportation" };
  const group = (code) => GROUPS[+code.slice(0, 2)] || "Other";
  const TECH = {
    robeq: "Robotics & dedicated equipment",
    soft: "Specialized software",
    past: "All past automation",
    ai: "AI (current)",
    aip: "AI (prospective)",
  };
  const TECH_SHORT = { robeq: "Robots & equipment", soft: "Software", past: "Past automation", ai: "AI", aip: "Prospective AI" };
  // Task flag bits, as written by build.py.
  const BIT = { rob: 1, equip: 2, soft: 4, ai: 8, aip: 16, full: 32 };
  const exposed = (f, tech) => ({
    robeq: (f & (BIT.rob | BIT.equip)) > 0,
    soft: (f & BIT.soft) > 0,
    past: (f & (BIT.rob | BIT.equip | BIT.soft)) > 0,
    ai: (f & BIT.ai) > 0,
    aip: (f & BIT.aip) > 0,
  })[tech];
  const BOTTLENECK = {
    CAPABILITY: "AI is not yet good enough",
    EMBODIMENT: "Needs physical presence",
    AUTHORITY: "Needs an accountable person",
    INTERPERSONAL: "Needs personal contact",
  };

  function header() {
    const here = location.pathname.split("/").pop() || "index.html";
    const h = document.createElement("header");
    h.className = "site-header";
    const inner = document.createElement("div");
    inner.className = "inner";
    const brand = document.createElement("a");
    brand.className = "brand"; brand.href = "index.html"; brand.textContent = "Partial Automation";
    const nav = document.createElement("nav");
    nav.className = "nav"; nav.setAttribute("aria-label", "Site");
    const inResearch = here === "research.html" || RESEARCH.some(([h]) => h === here);
    const cur = here === "job.html" ? "jobs.html" : inResearch ? "research.html" : here;
    for (const [href, label] of NAV) {
      const a = document.createElement("a");
      a.href = href; a.textContent = label;
      if (href === cur) a.setAttribute("aria-current", "page");
      nav.appendChild(a);
    }
    const btn = document.createElement("button");
    btn.className = "theme-btn"; btn.type = "button";
    const setLabel = () => { btn.textContent = isDark() ? "Light" : "Dark"; };
    btn.addEventListener("click", () => {
      const next = isDark() ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      try { localStorage.setItem("pa-theme", next); } catch (e) { /* storage blocked */ }
      setLabel();
      document.dispatchEvent(new CustomEvent("pa-theme"));
    });
    inner.append(brand, nav, btn);
    h.appendChild(inner);
    if (inResearch) {
      const sub = document.createElement("nav");
      sub.className = "subnav"; sub.setAttribute("aria-label", "For researchers");
      const si = document.createElement("div"); si.className = "inner";
      for (const [href, label] of RESEARCH) {
        const a = document.createElement("a");
        a.href = href; a.textContent = label;
        if (href === here) a.setAttribute("aria-current", "page");
        si.appendChild(a);
      }
      sub.appendChild(si); h.appendChild(sub);
    }
    document.body.prepend(h);
    setLabel();
    // Sticky table headings sit just below the header, whose height changes with the width.
    const hdr = () => document.documentElement.style.setProperty("--hdr", h.offsetHeight + "px");
    hdr(); window.addEventListener("resize", hdr);
  }
  function contact(list) {
    const s = document.createElement("span");
    s.append("Contact: ");
    list.forEach((c, i) => {
      if (i) s.append(" and ");
      s.appendChild(el("a", { href: "mailto:" + c.email }, c.name));
    });
    return s;
  }
  function footer(meta) {
    const f = document.createElement("footer");
    f.className = "site-footer";
    const inner = document.createElement("div");
    inner.className = "inner";
    const paper = "A Theory of Partial Automation: Will Jobs be Commoditized or Winner-Take-All?";
    const parts = [
      "Tianyu Fan (Princeton) and Pascual Restrepo (Yale)",
      meta && meta.paper_url ? el("a", { href: meta.paper_url }, paper) : paper,
      meta ? `Data version ${meta.version}, built ${meta.built}` : "",
      meta && meta.contact ? contact(meta.contact) : "",
      !meta || meta.preview ? "Preview: not for circulation" : "",
    ];
    for (const p of parts) {
      if (!p) continue;
      if (typeof p === "string") { const s = document.createElement("span"); s.textContent = p; inner.appendChild(s); }
      else inner.appendChild(p);
    }
    f.appendChild(inner);
    document.body.appendChild(f);
  }
  function isDark() {
    const t = document.documentElement.getAttribute("data-theme");
    if (t) return t === "dark";
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  }
  (function restoreTheme() {
    try { const t = localStorage.getItem("pa-theme"); if (t) document.documentElement.setAttribute("data-theme", t); } catch (e) { /* ignore */ }
  })();

  // Data files are scripts that register themselves on window.PAdata. A browser will not fetch
  // files from disk, so this is what lets the site open by double-clicking a page, with no server.
  const cache = {};
  function load(path) {
    const key = path.replace(/^data\//, "").replace(/\.json$/, "");
    if (!cache[key]) cache[key] = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = `data/${key}.js`;
      s.onload = () => (window.PAdata && key in window.PAdata ? resolve(window.PAdata[key]) : reject(new Error("no data in " + s.src)));
      s.onerror = () => reject(new Error("could not load " + s.src));
      document.head.appendChild(s);
    });
    return cache[key];
  }
  const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  // Diverging color by coreness: peripheral (0) -> neutral -> core (1). Exposed tasks only.
  function corenessColor(c) {
    const peri = css("--peri"), core = css("--core"), mid = css("--mid");
    if (c >= 0.5) return d3.interpolateRgb(mid, core)(Math.min(1, (c - 0.5) / 0.5));
    return d3.interpolateRgb(mid, peri)(Math.min(1, (0.5 - c) / 0.5));
  }
  // Occupation-level color, as in the paper's figures: blue if C > P, orange if P > C,
  // stronger the larger the gap (relative to the larger of the two).
  // The paper's tint rule, shared by the map and the scatter: blue where core exposure is larger, orange where
  // peripheral exposure is, fading to gray as the gap closes; full strength at an absolute gap of 0.6.
  const TILT_CAP = 0.6, TILT_GAMMA = 0.75;
  function tiltColor(C, P) {
    const t = Math.pow(Math.max(0, Math.min(1, Math.abs(C - P) / TILT_CAP)), TILT_GAMMA);
    return d3.interpolateRgb(css("--track"), C >= P ? css("--core") : css("--peri"))(t);
  }

  // A core or periphery label on a chart: ink lettering with the regime's coloured square beside it.
  function endLabel(svg, x, y, text, kind, anchor = "start", size = 13) {
    const end = anchor === "end", sq = 9;
    svg.append("rect").attr("x", end ? x - sq : x).attr("y", y - sq + 0.5).attr("width", sq).attr("height", sq).attr("rx", 2).attr("fill", css(kind === "core" ? "--core" : "--peri"));
    return svg.append("text").attr("x", end ? x - sq - 5 : x + sq + 5).attr("y", y).attr("text-anchor", anchor).attr("font-size", size).style("fill", css("--ink")).style("font-weight", 600).text(text);
  }

  // Four-step colour for an exposed task: strong blue at the core end, strong orange at the periphery.
  function squareColor(c) {
    return css(c >= 0.7 ? "--core" : c > 0.5 ? "--core-2" : c >= 0.3 ? "--peri-2" : "--peri");
  }
  // A job as a row of squares, one per task, most core first. flags: string of 0/1 in rank order.
  function strip(root, flags, opt = {}) {
    root.replaceChildren();
    root.classList.add("strip");
    if (opt.size) root.style.setProperty("--sq", opt.size + "px");
    const K = flags.length;
    for (let i = 0; i < K; i++) {
      const sq = document.createElement("span");
      sq.className = "sq";
      if (flags[i] === "1") { sq.classList.add("on"); sq.style.background = squareColor(K > 1 ? 1 - i / (K - 1) : 1); }
      root.appendChild(sq);
    }
    const n = [...flags].filter((f) => f === "1").length;
    root.setAttribute("role", "img");
    root.setAttribute("aria-label", opt.label || `${n} of ${K} tasks exposed, tasks ordered from core to periphery`);
    return root;
  }
  const count = (flags) => [...flags].filter((f) => f === "1").length;
  // A job as a tile: title, strip and plain verdict under one lens ("past", "ai", "aip").
  function jobTile(o, lens = "ai") {
    const i = LENS[lens], a = el("a", { class: "jobtile", href: `job.html#code=${o.code}&tech=${lens}` });
    a.appendChild(el("p", { class: "jt" }, o.title));
    a.appendChild(el("p", { class: "jm" }, `${group(o.code)}, ${fmt.compact(o.emp)} workers`));
    a.appendChild(strip(el("div"), o.s[i], { size: 16 }));
    const v = el("p", { class: "jv" });
    const work = o.e && o.e[lens] ? `, ${fmt.pct((o.e[lens][0] + o.e[lens][1]) / 2)} of the work` : "";
    v.append(el("span", { class: "vdot " + o.v[i] }), el("span", {}, VERDICT[o.v[i]].short), el("span", { class: "n" }, `${count(o.s[i])} of ${o.n} tasks${work}`));
    a.appendChild(v);
    return a;
  }

  const fmt = {
    x2: (v) => (v == null ? "–" : v.toFixed(2)),
    pct: (v, d = 0) => (v == null ? "–" : (100 * v).toFixed(d) + "%"),
    int: (v) => (v == null ? "–" : Math.round(v).toLocaleString("en-US")),
    compact: (v) => (v == null ? "–" : v >= 1e6 ? (v / 1e6).toFixed(1) + "M" : v >= 1e3 ? Math.round(v / 1e3) + "K" : String(Math.round(v))),
    money: (v) => (v == null ? "–" : "$" + Math.round(v).toLocaleString("en-US")),
  };

  // Tooltip: rows are [keyColor|null, value, label]; text is set with textContent.
  let tipEl;
  function tip(evt, title, rows = [], extra) {
    if (!tipEl) { tipEl = document.createElement("div"); tipEl.className = "tooltip"; tipEl.setAttribute("role", "status"); document.body.appendChild(tipEl); }
    tipEl.replaceChildren();
    const t = document.createElement("div"); t.className = "tt-title"; t.textContent = title; tipEl.appendChild(t);
    for (const [color, value, label] of rows) {
      const r = document.createElement("div"); r.className = "tt-row";
      if (color) { const k = document.createElement("span"); k.className = "tt-key"; k.style.background = color; r.appendChild(k); }
      const s = document.createElement("strong"); s.textContent = value; r.appendChild(s);
      const l = document.createElement("span"); l.textContent = label; r.appendChild(l);
      tipEl.appendChild(r);
    }
    if (extra) { const e = document.createElement("div"); e.className = "small"; e.style.marginTop = "4px"; e.textContent = extra; tipEl.appendChild(e); }
    const pad = 14, w = tipEl.offsetWidth, h = tipEl.offsetHeight;
    let x = evt.clientX + pad, y = evt.clientY + pad;
    if (x + w > window.innerWidth - 8) x = evt.clientX - w - pad;
    if (y + h > window.innerHeight - 8) y = evt.clientY - h - pad;
    tipEl.style.left = x + "px"; tipEl.style.top = y + "px";
    tipEl.classList.add("on");
  }
  function untip() { if (tipEl) tipEl.classList.remove("on"); }

  // Combobox over occupations: onPick(code).
  // Everyday words for jobs whose O*NET titles use other words. A query matches a title, the start of
  // an O*NET code, or an alias (the alias's words must appear in the title).
  const ALIASES = [
    [/^(doctor|doctors|gp|md)$/, ["physician"]], [/^(attorney|attorneys|lawyer)s?$/, ["lawyers"]],
    [/^nurses?$/, ["nurse"]], [/^(programmer|coder|developer|software engineer)s?$/, ["software developers", "computer programmers"]],
    [/^(cop|cops|police|police officer)s?$/, ["police"]], [/^(firefighter|fireman)s?$/, ["firefighter"]],
    [/^(waiter|waitress|server)e?s?$/, ["waiters"]], [/^(chef|cook)s?$/, ["cooks", "chefs"]],
    [/^(trucker|truck driver)s?$/, ["truck drivers"]], [/^(taxi|uber|cab) ?(driver)?s?$/, ["passenger vehicle drivers", "shuttle drivers", "taxi"]],
    [/^(secretary|secretaries|admin|assistant)$/, ["secretaries", "administrative assistants"]],
    [/^(journalist|reporter)s?$/, ["news analysts", "reporters"]], [/^(professor|lecturer)s?$/, ["postsecondary"]],
    [/^(teacher)s?$/, ["teachers"]], [/^(vet)s?$/, ["veterinarians"]], [/^(realtor|estate agent)s?$/, ["real estate"]],
    [/^(ceo|executive)s?$/, ["chief executives"]], [/^(janitor|cleaner)s?$/, ["janitors", "maids"]],
    [/^(banker|bank teller)s?$/, ["tellers", "loan officers", "financial"]], [/^(therapist)s?$/, ["therapists"]],
    [/^(shop assistant|retail worker|salesperson|sales clerk)s?$/, ["retail salespersons"]], [/^(pilot)s?$/, ["pilots"]],
    [/^(farmer)s?$/, ["farmers", "farmworkers"]], [/^(data scientist)s?$/, ["data scientists"]], [/^(dentist)s?$/, ["dentists"]],
  ];
  function matches(o, q) {
    q = q.trim().toLowerCase();
    if (!q) return true;
    const t = o.title.toLowerCase();
    if (t.includes(q) || o.code.startsWith(q)) return true;
    return ALIASES.some(([rx, words]) => rx.test(q) && words.some((w) => t.includes(w)));
  }

  let comboN = 0;
  function combo(root, items, onPick, placeholder = "Search 923 occupations…") {
    root.classList.add("combo");
    const input = document.createElement("input");
    const id = "combo-" + ++comboN;
    input.type = "search"; input.placeholder = placeholder; input.setAttribute("role", "combobox");
    input.setAttribute("aria-label", "Search occupations by name or O*NET code");      // persists after typing
    input.setAttribute("aria-expanded", "false"); input.setAttribute("aria-autocomplete", "list");
    input.setAttribute("aria-controls", id + "-list");
    const list = document.createElement("ul"); list.setAttribute("role", "listbox"); list.id = id + "-list"; list.className = "hidden";
    list.setAttribute("aria-label", "Matching occupations");
    root.append(input, list);
    let shown = [], active = -1;
    const close = () => { list.classList.add("hidden"); input.setAttribute("aria-expanded", "false"); input.removeAttribute("aria-activedescendant"); };
    function render() {
      const q = input.value.trim();
      shown = !q ? [] : items.filter((o) => matches(o, q)).slice(0, 30);
      list.replaceChildren();
      shown.forEach((o, i) => {
        const li = document.createElement("li"); li.setAttribute("role", "option"); li.id = `${id}-opt-${i}`;
        li.setAttribute("aria-selected", i === active ? "true" : "false");
        const a = document.createElement("span"); a.textContent = o.title;
        const b = document.createElement("span"); b.className = "code"; b.textContent = o.code;
        li.append(a, b);
        li.addEventListener("mousedown", (e) => { e.preventDefault(); pick(i); });
        list.appendChild(li);
      });
      if (q && !shown.length) {                                 // say so, rather than show nothing
        const li = document.createElement("li"); li.className = "empty"; li.setAttribute("role", "option"); li.setAttribute("aria-disabled", "true");
        li.append(`No job matches “${q}”. Try a shorter word, or `);
        const a = document.createElement("a"); a.href = "jobs.html"; a.textContent = "browse all 923 jobs";
        a.addEventListener("mousedown", (e) => e.preventDefault());
        li.append(a, ".");
        list.appendChild(li);
      }
      const open = list.children.length > 0;
      list.classList.toggle("hidden", !open);
      input.setAttribute("aria-expanded", open ? "true" : "false");
      if (active >= 0 && shown[active]) input.setAttribute("aria-activedescendant", `${id}-opt-${active}`);
      else input.removeAttribute("aria-activedescendant");
    }
    function pick(i) { const o = shown[i]; if (!o) return; input.value = o.title; close(); onPick(o.code); }
    input.addEventListener("input", () => { active = -1; render(); });
    input.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") { active = Math.min(shown.length - 1, active + 1); render(); e.preventDefault(); }
      else if (e.key === "ArrowUp") { active = Math.max(0, active - 1); render(); e.preventDefault(); }
      else if (e.key === "Enter") { pick(active < 0 ? 0 : active); e.preventDefault(); }
      else if (e.key === "Escape") { close(); }
    });
    input.addEventListener("blur", () => setTimeout(close, 120));
    return { set: (title) => { input.value = title; } };
  }

  function seg(root, options, value, onChange) {
    root.classList.add("seg"); root.setAttribute("role", "group");
    const btns = options.map(([v, label]) => {
      const b = document.createElement("button"); b.type = "button"; b.textContent = label;
      b.setAttribute("aria-pressed", v === value ? "true" : "false");
      b.addEventListener("click", () => { btns.forEach((x) => x.setAttribute("aria-pressed", "false")); b.setAttribute("aria-pressed", "true"); onChange(v); });
      root.appendChild(b); return b;
    });
  }

  function el(tag, attrs = {}, text) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === "class") e.className = v; else if (k === "style") e.style.cssText = v; else e.setAttribute(k, v);
    }
    if (text != null) e.textContent = text;
    return e;
  }
  function hashParams() { return new URLSearchParams(location.hash.slice(1)); }
  function setHash(obj) {
    const p = hashParams(); for (const [k, v] of Object.entries(obj)) p.set(k, v);
    try { history.replaceState(null, "", "#" + p.toString()); } catch (e) { /* some browsers refuse this for local files */ }
  }

  let started = null;                      // a page may run two scripts (the home page: story and map); the frame is built once
  function init() {
    if (!started) started = (async () => {
      header();
      let meta = null;
      try { meta = await load("data/meta.json"); } catch (e) { /* footer without version */ }
      footer(meta);
      if (!meta || meta.preview) {            // the launch switch is PREVIEW in build/build.py
        const badge = document.createElement("span");
        badge.className = "badge"; badge.textContent = "Private preview";
        const btn = document.querySelector(".site-header .theme-btn");
        if (btn) btn.before(badge);
      }
      return meta;
    })();
    return started;
  }

  return { matches, TECH, TECH_SHORT, BIT, exposed, BOTTLENECK, LENS, LENS_NAME, VERDICT, group, GROUPS, load, css, corenessColor, squareColor, endLabel, strip, count, jobTile, tiltColor, fmt, tip, untip, combo, seg, el, hashParams, setHash, init, isDark };
})();

// Cloudflare Web Analytics for the live site only. Keep local previews offline.
if (location.hostname === "partialautomation.org" || location.hostname === "www.partialautomation.org") {
  const beacon = document.createElement("script");
  beacon.type = "module";
  beacon.src = "https://static.cloudflareinsights.com/beacon.min.js";
  beacon.dataset.cfBeacon = JSON.stringify({ token: "c4935af3595d44d68913557f42303e78" });
  document.head.appendChild(beacon);
}
