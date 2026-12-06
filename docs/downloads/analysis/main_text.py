"""The tables and figures in the main text of Fan and Restrepo, "A Theory of Partial Automation",
from the data release. Run main_text.do first (it writes the regression estimates), then

    python3 main_text.py

from this folder (analysis/). It reads ../measure/, ../data/ and inputs/ and writes into output/:

    tables/table1_technologies_past.tex       Table 1: technology families of the past waves of automation
    tables/table4_technologies_ai.tex         Table 4: AI technology families
    figures/figure08_coreness_examples.tex    Figure 8: the most and least core tasks of eight occupations (tcolorbox)
    figures/figure09_occupation_map.pdf       Figure 9: exposure to robotics and equipment, and to software
    figures/figure10_...core_periph.pdf       Figure 10: their core and peripheral exposure
    figures/figure11a/b_core_periph_*.pdf     Figure 11: core against peripheral exposure, past waves
    figures/figure12a/b_exposure_by_wage_*.pdf  Figure 12: exposure by occupational wage, past waves
    figures/figure13a/b_wage_profiles_*.pdf   Figure 13: wage changes along the within-occupation distribution
    figures/figure14a/b_wage_profiles_controls_*.pdf  Figure 14: the same, adding controls
    figures/figure15_occupation_map_ai.pdf    Figure 15: exposure to AI and to prospective AI
    figures/figure16_...ai_core_periph.pdf    Figure 16: their core and peripheral exposure
    figures/figure17a/b_core_periph_ai*.pdf   Figure 17: core against peripheral exposure, AI
    figures/figure18a/b_exposure_by_wage_ai*.pdf  Figure 18: exposure by occupational wage, AI

Tables 2 and 3 are written by main_text.do. Figure 7 is a typeset illustration of the model's answer for
software developers, not a result, and is not reproduced here.

Exposure. For occupation j with K_j tasks, task x has coreness c_j(x) = (K_j - rank_j(x)) / (K_j - 1) and weight
w_j(x) = task_time x task_value. With d_j(x) = 1 if the technology can perform task x,
    core C_j = 2 sum_x w d c / sum_x w,   peripheral P_j = 2 sum_x w d (1 - c) / sum_x w,
so (C_j + P_j) / 2 is the weighted share of exposed tasks. A task is exposed to robotics and equipment if has_rob
or has_equip, to software if has_soft, to current AI if has_ai, and to prospective AI if prospective_ai. The
script rebuilds every exposure from the task files (measure/onet_tasks.csv, measure/task_measures.csv) and checks
it against data/exposure/onet_occupation_exposure.csv.

The occupation maps place each O*NET occupation as a disc whose area is proportional to its employment, so that
occupations doing similar work sit close together (UMAP on the occupations' O*NET ratings of work activities,
skills, abilities and knowledge, then a relaxation that removes overlaps). The layout is an input:
inputs/occupation_map_layout.csv (UMAP coordinates ux, uy; disc centres x, y and radii r) and
inputs/occupation_map_groups.csv (where the names of the SOC major groups are printed).

Text is set by LaTeX in the paper's fonts (newpxtext, newpxmath) when a TeX installation is found; otherwise in
TeX Gyre Pagella (or Palatino) by matplotlib, and the figures differ slightly in type.

Needs Python 3.9 or later with numpy, pandas and matplotlib.
"""
from __future__ import annotations

import glob
import math
import os
import shutil
import subprocess
import tempfile
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402
import pandas as pd  # noqa: E402
from matplotlib import font_manager  # noqa: E402
from matplotlib.collections import PatchCollection  # noqa: E402
from matplotlib.colors import LinearSegmentedColormap, PowerNorm  # noqa: E402
from matplotlib.lines import Line2D  # noqa: E402
from matplotlib.patches import Circle  # noqa: E402
from matplotlib.ticker import FuncFormatter  # noqa: E402



# =====================================================================================================
# Tables 1 and 4; Figures 8, 11, 12, 13, 14, 17 and 18
# =====================================================================================================
# =====================================================================================================
# Style shared by the figures
# =====================================================================================================
# Colours: seaborn's "deep" palette (core blue, peripheral orange, grey otherwise).
FIG_CORE = "#4c72b0"
FIG_PERIPHERAL = "#dd8452"
FIG_GREY = "#8c8c8c"
FIG_INK = "#262626"
FIG_EXAMPLE_INK = "#6E6E76"  # labels of named occupations

FIG_BASELINE_LABEL = "Claude Fable 5.2"  # the model behind the release's coreness and technology measures
_FIG_FONT = "TeX Gyre Pagella"
_FIG_LATEX_PREAMBLE = r"\usepackage[T1]{fontenc}\usepackage{newpxtext,newpxmath}"
_FIG_RC = {
    "font.size": 10,
    "axes.labelsize": 10,
    "xtick.labelsize": 9,
    "ytick.labelsize": 9,
    "legend.fontsize": 9,
    "text.color": FIG_INK,
    "axes.labelcolor": FIG_INK,
    "axes.edgecolor": FIG_INK,
    "xtick.color": FIG_INK,
    "ytick.color": FIG_INK,
    "axes.linewidth": 0.6,
    "xtick.major.width": 0.6,
    "ytick.major.width": 0.6,
    "xtick.major.size": 3,
    "ytick.major.size": 3,
    "axes.spines.top": False,
    "axes.spines.right": False,
    "legend.frameon": False,
    "savefig.dpi": 300,
}


def _fig_latex_available() -> bool:
    if shutil.which("latex") is None and Path("/Library/TeX/texbin/latex").exists():
        os.environ["PATH"] = "/Library/TeX/texbin" + os.pathsep + os.environ.get("PATH", "")
    return shutil.which("latex") is not None and shutil.which("kpsewhich") is not None


def _fig_pagella_files() -> list[str]:
    """The TeX Gyre Pagella OpenType files of a TeX installation, if any."""
    kpse = shutil.which("kpsewhich") or "/Library/TeX/texbin/kpsewhich"
    try:
        regular = subprocess.run([kpse, "texgyrepagella-regular.otf"], capture_output=True,
                                 text=True, check=True).stdout.strip()
        if regular:
            return sorted(glob.glob(str(Path(regular).parent / "texgyrepagella-*.otf")))
    except (OSError, subprocess.CalledProcessError):
        pass
    return sorted(glob.glob("/usr/local/texlive/*/texmf-dist/fonts/opentype/public/tex-gyre/"
                            "texgyrepagella-*.otf"))


def _fig_rc() -> dict:
    """Matplotlib settings of the paper's figures."""
    if _fig_latex_available():
        fonts = {"text.usetex": True, "text.latex.preamble": _FIG_LATEX_PREAMBLE, "font.family": "serif"}
    else:
        files = _fig_pagella_files()
        for f in files:
            font_manager.fontManager.addfont(f)
        serif = [_FIG_FONT] if files else ["Palatino", "DejaVu Serif"]
        fonts = {"text.usetex": False, "font.family": "serif", "font.serif": serif,
                 "mathtext.fontset": "custom", "mathtext.rm": serif[0],
                 "mathtext.it": f"{serif[0]}:italic", "pdf.fonttype": 3}
    return {**fonts, **_FIG_RC}


def _fig_save(fig, fig_dir: Path, name: str, sources: list[str], tight: bool = True) -> Path:
    """Write <fig_dir>/<name>.pdf. tight=False keeps the figure's own size and margins."""
    fig_dir.mkdir(parents=True, exist_ok=True)
    path = fig_dir / f"{name}.pdf"
    fig.savefig(path, bbox_inches="tight" if tight else None, pad_inches=0.02,
                metadata={"Title": name, "Subject": "sources: " + "; ".join(sources)})
    plt.close(fig)
    print(f"wrote {path}")
    return path


# =====================================================================================================
# Inputs
# =====================================================================================================
_FIG_SRC_FAMILIES = "technology_families.csv"
_FIG_SRC_TASKS = "../measure/onet_tasks.csv"          # relative to data/: the task list and the task weights
_FIG_SRC_MEASURES = "../measure/task_measures.csv"    # the model's coreness and technology flags
_FIG_SRC_ONET = "exposure/onet_occupation_exposure.csv"
_FIG_SOURCES = ["measure/onet_tasks.csv", "measure/task_measures.csv", "data/" + _FIG_SRC_ONET]   # figure metadata
# Public names of the technology groups in onet_occupation_exposure.csv; this script uses the short keys.
_FIG_GROUP_NAMES = {"robeq": "robotics_equipment", "soft": "software", "past": "past_automation",
                    "ai": "current_ai", "aip": "prospective_ai"}


def _fig_read_onet(data_dir: Path) -> pd.DataFrame:
    """The release's occupation exposure file, with its group names shortened to this script's keys."""
    rel = pd.read_csv(data_dir / _FIG_SRC_ONET, dtype={"onet_soc_code": str})
    short = {v: k for k, v in _FIG_GROUP_NAMES.items()}
    return rel.rename(columns=lambda c: next((f"{p}_{short[g]}" for p in ("core", "peri", "avg") for g in short
                                              if c == f"{p}_{g}"), c))


def _fig_read_tasks(data_dir: Path, cols: list[str]) -> pd.DataFrame:
    """The two task files, merged on (onet_soc_code, task_number); cols from either."""
    key = ["onet_soc_code", "task_number"]
    dt = {"onet_soc_code": str, "task_number": str}
    a = pd.read_csv(data_dir / _FIG_SRC_TASKS, dtype=dt)
    b = pd.read_csv(data_dir / _FIG_SRC_MEASURES, dtype=dt)
    t = a.merge(b, on=key, how="inner", validate="one_to_one")
    assert len(t) == len(a) == len(b) == 18796, "task files do not match"
    return t[key + [c for c in cols if c not in key]]

# The five task-level exposure measures: short name -> technology flag of measure/task_measures.csv.
_FIG_MEASURES = {"robeq": "has_rob_equip", "soft": "has_soft", "past": "has_any_automation",
                 "ai": "has_ai", "aip": "prospective_ai"}


def _fig_task_frame(data_dir: Path) -> pd.DataFrame:
    """One row per O*NET task: coreness, task weight and technology flags, with consistency checks."""
    t = _fig_read_tasks(data_dir, ["job_title", "n_tasks", "coreness_rank", "coreness", "task_time", "task_value",
                                   "has_rob", "has_equip", "has_soft", "has_any_automation", "has_ai",
                                   "prospective_ai", "tier2_families"])
    t["task_weight"] = t.task_time * t.task_value
    k = t.groupby("onet_soc_code").task_number.transform("size")
    assert (t.n_tasks == k).all(), "n_tasks is not the task count"
    gap = np.abs(t.coreness - (k - t.coreness_rank) / (k - 1)).max()
    assert gap < 1e-9, f"coreness is not (K - rank)/(K - 1): {gap}"
    pooled = (t.has_rob == 1) | (t.has_equip == 1) | (t.has_soft == 1)
    assert ((t.has_any_automation == 1) == pooled).all(), "has_any_automation is not rob | equip | soft"
    t["has_rob_equip"] = ((t.has_rob == 1) | (t.has_equip == 1)).astype(int)
    return t


def _fig_onet_exposure(data_dir: Path, t: pd.DataFrame) -> pd.DataFrame:
    """C_j and P_j by O*NET occupation for each measure, checked against the release's occupation file,
    with the occupation's May 2025 OEWS employment and mean wage."""
    w = t.task_time * t.task_value
    parts = {"_w": w}
    for m, f in _FIG_MEASURES.items():
        d = t[f].astype(float)
        parts[f"core_{m}"] = 2 * d * t.coreness * w
        parts[f"peri_{m}"] = 2 * d * (1 - t.coreness) * w
    g = pd.DataFrame(parts).groupby(t.onet_soc_code).sum()
    on = pd.DataFrame({c: g[c] / g._w for c in g.columns if c != "_w"})
    assert len(on) == 923

    rel = _fig_read_onet(data_dir).set_index("onet_soc_code")
    assert set(rel.index) == set(on.index), "occupations differ between the task and occupation files"
    rel = rel.reindex(on.index)
    for m in _FIG_MEASURES:
        gap = max(np.abs(on[f"core_{m}"] - rel[f"core_{m}"]).max(),
                  np.abs(on[f"peri_{m}"] - rel[f"peri_{m}"]).max(),
                  np.abs((on[f"core_{m}"] + on[f"peri_{m}"]) / 2 - rel[f"avg_{m}"]).max())
        assert gap < 1e-12, (m, gap)
    on["title"] = rel.title
    on["emp"] = rel.oews_employment_2025
    on["wage"] = rel.oews_mean_wage_2025
    assert on.emp.notna().all() and (on.emp > 0).all(), "O*NET occupation without employment"
    print(f"checks: exposures rebuilt from the task files equal {_FIG_SRC_ONET} (to 1e-12); "
          f"{len(on)} occupations, {on.emp.sum() / 1e6:.1f} million workers")
    return on


# =====================================================================================================
# Tables 1 and 4: the technology families
# =====================================================================================================
# Rows of the two tables, in the order of the codebook given to the model (technology_families.csv lists
# them alphabetically within a class). Table 1 has the three past classes, each under a heading; Table 4
# the AI families, without one. The agentic-workflow family used only for prospective AI is not shown.
_FIG_TABLE_ROWS = {
    "tab_technologies_past": [
        ("Robotics", ["ROB_FIXED_MANIP", "ROB_AMR", "ROB_MOBILE_MANIP", "ROB_SERVICE_CLEAN_INSPECT",
                      "ROB_PROCEDURAL_SUPPORT"]),
        ("Dedicated equipment", ["EQUIP_FIXED_MACH", "EQUIP_CNC", "EQUIP_PROC_CTRL", "EQUIP_PACK_LINE",
                                 "EQUIP_CONVEY_SORT", "EQUIP_ASRS", "EQUIP_AGV", "EQUIP_AUTO_TEST",
                                 "EQUIP_LAB_AUTO", "EQUIP_SENSOR_MON", "EQUIP_BMS", "EQUIP_SELF_SERVICE"]),
        ("Specialized software", ["SOFT_TXN_RECORD", "SOFT_RULES_ROUTING", "SOFT_LOGISTICS_ADMIN",
                                  "SOFT_STRUCTURED_CAPTURE", "SOFT_DOC_TEMPLATE", "SOFT_SELF_SERVICE_TXN",
                                  "SOFT_IVR_ROUTE", "SOFT_CAD_SIM", "SOFT_ESTIMATING_CONFIG",
                                  "SOFT_RPA_RESIDUAL"]),
    ],
    "tab_technologies_ai": [
        (None, ["AI_PERCEPTION", "AI_DOC_AI", "AI_CLASSIFY_SCORE", "AI_FORECAST", "AI_OPTIMIZE_CONTROL",
                "AI_GEN_TEXT", "AI_CODE_GEN", "AI_GEN_MULTIMODAL", "AI_AGENTIC_DIALOGUE"]),
    ],
}
_FIG_TABLE_CLASS = {"Robotics": "ROB", "Dedicated equipment": "EQUIP", "Specialized software": "SOFT",
                    None: "AI"}
_FIG_TABLE_HEAD = {
    "tab_technologies_past": "% Generated by main_text.py from data/technology_families.csv: the past-wave rows "
                             "(robotics, dedicated equipment,\n"
                             f"% specialized software) of the technology codebook on the {FIG_BASELINE_LABEL} "
                             "release.\n",
    "tab_technologies_ai": "% Generated by main_text.py from data/technology_families.csv: the AI rows of the "
                           "technology codebook on the\n"
                           f"% {FIG_BASELINE_LABEL} release.\n",
}


def _fig_tex(s: str) -> str:
    """Escape the LaTeX specials of the codebook prose; allow a line break after a slash."""
    return (s.replace("&", r"\&").replace("%", r"\%").replace("#", r"\#")
             .replace("/", "/\\allowbreak ").replace("§", r"\S"))


def _fig_period(s: str) -> str:
    return s.replace("\u2013", "--")


def make_technology_tables(data_dir: Path, table_dir: Path, tasks: pd.DataFrame | None = None) -> None:
    """Tables 1 and 4: one row per family with its label, definition, periods and number of tasks."""
    fam = pd.read_csv(data_dir / _FIG_SRC_FAMILIES).set_index("family")
    if tasks is None:
        tasks = _fig_task_frame(data_dir)
    # The task counts are the tasks each family can perform (a task counts once per family).
    counted = (tasks.tier2_families.dropna().str.split("|").apply(lambda f: sorted(set(f)))
               .explode().value_counts())
    assert (counted.reindex(fam.index).fillna(0).astype(int) == fam.n_tasks).all(), "family task counts differ"
    shown = [c for rows in _FIG_TABLE_ROWS.values() for _, codes in rows for c in codes]
    assert sorted(shown) == sorted(fam.index), "every family appears once in the tables"
    table_dir.mkdir(parents=True, exist_ok=True)
    for name, rows in _FIG_TABLE_ROWS.items():
        lines = []
        for i, (heading, codes) in enumerate(rows):
            if i:
                lines.append(r"\addlinespace")
            if heading is not None:
                lines.append(rf"\multicolumn{{5}}{{@{{}}l}}{{\textbf{{{heading}}}}} \\*")
            for code in codes:
                r = fam.loc[code]
                assert r.tech_class == _FIG_TABLE_CLASS[heading], code
                assert int(r.past_waves) == (r.tech_class != "AI"), code
                lines.append(f"{_fig_tex(r.label)} & {_fig_tex(r.definition)} & {_fig_period(r.emerged)} & "
                             f"{_fig_period(r.diffused)} & {int(r.n_tasks):,} \\\\")
        path = table_dir / f"{name}.tex"
        path.write_text(_FIG_TABLE_HEAD[name] + "\n".join(lines) + "\n", newline="\n")
        print(f"wrote {path}: {sum(len(c) for _, c in rows)} families")


# =====================================================================================================
# Figure 8: coreness rankings for eight occupations (a tcolorbox raster)
# =====================================================================================================
_FIG_EXAMPLE_OCCUPATIONS = {
    "19-3011.00": "Economists", "23-1011.00": "Lawyers", "13-2011.00": "Accountants and auditors",
    "27-3043.00": "Writers and authors", "25-2031.00": "Secondary school teachers", "47-2111.00": "Electricians",
    "53-3032.00": "Truck drivers", "41-2011.00": "Cashiers",
}
# Task descriptions shortened by hand: (O*NET-SOC code, task number) -> label. The figure stops if a task
# shown has no label here.
_FIG_SHORT_LABELS = {
    ("19-3011.00", "T03"): "Analyze data and forecast trends with models",
    ("19-3011.00", "T12"): "Conduct research and publish the findings",
    ("19-3011.00", "T13"): "Explain the impact of policies to the public",
    ("19-3011.00", "T09"): "Teach economic theory and methods",
    ("23-1011.00", "T05"): "Develop strategies and arguments for cases",
    ("23-1011.00", "T01"): "Advise clients on their legal rights and obligations",
    ("23-1011.00", "T16"): "Supervise legal assistants",
    ("23-1011.00", "T17"): "Perform administrative and management functions",
    ("13-2011.00", "T10"): "Examine accounting records and financial statements",
    ("13-2011.00", "T03"): "Analyze data to detect deficient controls and fraud",
    ("13-2011.00", "T24"): "Direct staff who file and transmit financial records",
    ("13-2011.00", "T28"): "Process invoices for payment",
    ("27-3043.00", "T19"): "Write fiction or nonfiction prose",
    ("27-3043.00", "T18"): "Write advertising material for publication",
    ("27-3043.00", "T15"): "Format works and send them to publishers",
    ("27-3043.00", "T13"): "Obtain copyrights for completed work",
    ("25-2031.00", "T02"): "Instruct through lectures, discussions, and demonstrations",
    ("25-2031.00", "T06"): "Adapt teaching methods to students' needs",
    ("25-2031.00", "T30"): "Attend staff meetings and serve on committees",
    ("25-2031.00", "T31"): "Monitor halls, cafeterias, and bus loading",
    ("47-2111.00", "T02"): "Diagnose malfunctioning systems with test equipment",
    ("47-2111.00", "T08"): "Plan the layout of wiring to specifications and code",
    ("47-2111.00", "T18"): "Do physically demanding work, such as digging trenches",
    ("47-2111.00", "T07"): "Maintain a current electrician's license",
    ("53-3032.00", "T06"): "Drive trucks over 13 tons to deliver goods",
    ("53-3032.00", "T05"): "Maneuver trucks into loading or unloading positions",
    ("53-3032.00", "T14"): "Crank trailer landing gear up or down",
    ("53-3032.00", "T17"): "Remove debris from loaded trailers",
    ("41-2011.00", "T05"): "Price goods and tabulate bills",
    ("41-2011.00", "T01"): "Receive payment by cash, check, or card",
    ("41-2011.00", "T28"): "Stock shelves and mark prices on items",
    ("41-2011.00", "T23"): "Keep the checkout area clean and orderly",
}
_FIG_EXAMPLES_HEAD = (r"""% Generated by main_text.py from measure/task_measures.csv
% (the """ + FIG_BASELINE_LABEL + r""" coreness ranking); task descriptions shortened by hand (_FIG_SHORT_LABELS in main_text.py).
""")
_FIG_EXAMPLES_PREAMBLE = r"""\definecolor{navy}{RGB}{26,42,94}
\newcommand{\rankeditem}[2]{\par\hangindent=1.5em\hangafter=1\noindent
  \makebox[1.5em][l]{#1.}#2\par}
\newcommand{\occbox}[9]{%
  % #1 title, #2 O*NET-SOC code, #3 number of tasks, #4-#5 ranks 1-2, #6 rank N-1, #7 rank N,
  % #8 = N-1, #9 = N
  \begin{tcolorbox}[title={\textbf{#1}\\[-1pt]{\scriptsize\normalfont O*NET #2, #3 tasks}}]
    \textcolor{navy}{\textbf{Most core}}\par\smallskip
    \rankeditem{1}{#4}\smallskip\rankeditem{2}{#5}\medskip
    \textcolor{black!55}{\textbf{Least core}}\par\smallskip
    \rankeditem{#8}{#6}\smallskip\rankeditem{#9}{#7}
  \end{tcolorbox}}
\begin{tcbraster}[raster columns=4, raster equal height=rows, raster column skip=6pt,
  raster row skip=6pt,
  enhanced, sharp corners, boxrule=0.5pt, colframe=black!45, colback=white,
  colbacktitle=black!7, coltitle=black, fonttitle=\footnotesize, halign title=flush left,
  left=4pt, right=4pt, top=4pt, bottom=4pt, toptitle=2pt, bottomtitle=2pt,
  fontupper=\scriptsize\raggedright]
"""


def make_coreness_examples(data_dir: Path, fig_dir: Path) -> None:
    """Figure 8: for eight occupations, the tasks ranked 1, 2, N-1 and N by coreness."""
    t = _fig_read_tasks(data_dir, ["n_tasks", "coreness_rank"])
    lines = [_FIG_EXAMPLES_HEAD + _FIG_EXAMPLES_PREAMBLE.rstrip("\n")]
    for code, occupation in _FIG_EXAMPLE_OCCUPATIONS.items():
        x = t[t.onet_soc_code == code].sort_values("coreness_rank")
        n = len(x)
        assert n == int(x.n_tasks.iloc[0]), code
        x = x.iloc[[0, 1, n - 2, n - 1]]
        assert list(x.coreness_rank) == [1, 2, n - 1, n], (code, list(x.coreness_rank))
        keys = [(code, tn) for tn in x.task_number]
        missing = [k for k in keys if k not in _FIG_SHORT_LABELS]
        assert not missing, f"write a short label for: {missing}"
        l1, l2, l3, l4 = (_FIG_SHORT_LABELS[k] for k in keys)
        lines.append(f"  \\occbox{{{occupation}}}{{{code}}}{{{n}}}\n"
                     f"    {{{l1}}}\n    {{{l2}}}\n    {{{l3}}}\n    {{{l4}}}{{{n - 1}}}{{{n}}}")
    lines.append(r"\end{tcbraster}")
    fig_dir.mkdir(parents=True, exist_ok=True)
    path = fig_dir / "fig_coreness_examples.tex"
    with open(path, "w", newline="\n") as f:
        f.write("\n".join(lines) + "\n")
    print(f"wrote {path}")


# =====================================================================================================
# Figures 11 and 17: core against peripheral exposure across detailed O*NET occupations
# =====================================================================================================
# Every marker is one detailed O*NET occupation; area proportional to May 2025 OEWS employment; blue if
# C_j > P_j, orange if P_j > C_j, grey if equal (in practice, no exposed task); dashed 45-degree line.
_FIG_SCATTERS = [("fig_core_periph_onet_robeq", "robeq"), ("fig_core_periph_onet_soft", "soft"),
                 ("fig_core_periph_onet_ai", "ai"), ("fig_core_periph_onet_ai_prospective", "aip")]
# Named occupations, per figure: O*NET-SOC code -> (label, label position in data units, alignment).
_FIG_SCATTER_LABELS = {
    "robeq": {
        "53-7051.00": ("Forklift\noperators", (1.08, 0.86), "left"),
        "53-3033.00": ("Light truck drivers", (0.02, 0.74), "left"),
        "53-7062.00": ("Freight and\nstock laborers", (0.97, 0.24), "left"),
        "35-9021.00": ("Dishwashers", (0.68, 0.32), "left"),
        "35-3023.00": ("Fast food workers", (0.45, 0.62), "center"),
        "43-5052.00": ("Mail carriers", (0.62, 0.06), "left"),
        "51-6011.00": ("Laundry workers", (0.33, 0.98), "center"),
        "51-4121.00": ("Welders", (0.62, 0.50), "left"),
    },
    "soft": {
        "13-1051.00": ("Cost estimators", (1.33, 0.05), "right"),
        "41-2011.00": ("Cashiers", (0.45, 0.06), "left"),
        "15-1232.00": ("Computer support\nspecialists", (0.92, 0.58), "left"),
        "43-3031.00": ("Bookkeeping\nclerks", (0.72, 1.22), "left"),
        "31-9092.00": ("Medical assistants", (0.02, 0.90), "left"),
        "53-3033.00": ("Light truck drivers", (0.62, 0.30), "left"),
    },
    "ai": {
        "15-1252.00": ("Software developers", (0.72, 0.05), "left"),
        "43-4051.00": ("Customer service\nrepresentatives", (0.80, 0.72), "left"),
        "23-2011.00": ("Paralegals", (1.00, 0.28), "left"),
        "27-1024.00": ("Graphic designers", (1.10, 0.50), "left"),
        "43-3031.00": ("Bookkeeping clerks", (0.16, 0.71), "left"),
        "13-1111.00": ("Management analysts", (0.02, 0.95), "left"),
        "11-3031.00": ("Financial managers", (0.08, 0.83), "left"),
        "29-1224.00": ("Radiologists", (0.80, 0.14), "left"),
    },
    "aip": {
        "15-1252.00": ("Software developers", (1.08, 0.20), "left"),
        "43-4051.00": ("Customer service\nrepresentatives", (1.02, 0.92), "left"),
        "23-2011.00": ("Paralegals", (1.28, 0.45), "left"),
        "27-1024.00": ("Graphic\ndesigners", (1.28, 0.72), "left"),
        "43-3031.00": ("Bookkeeping clerks", (0.10, 0.98), "left"),
        "41-2011.00": ("Cashiers", (0.46, 0.62), "center"),
        "29-1224.00": ("Radiologists", (0.90, 0.10), "left"),
    },
}
_FIG_SCATTER_LABEL_FS = 6.3  # points
_FIG_SCATTER_LIM_AI = 1.62    # AI and prospective AI (prospective AI reaches C_j = 1.58)
_FIG_SCATTER_LIMS = {"robeq": 1.37, "soft": 1.37}  # past waves: robotics and equipment reach 1.30
_FIG_SCATTER_SMAX = 260.0     # marker area, in points^2, of the largest occupation
_FIG_TIE_TOL = 1e-12          # core and peripheral exposure closer than this are equal


def _fig_draw_scatter(on: pd.DataFrame, m: str):
    c, p = on[f"core_{m}"].to_numpy(), on[f"peri_{m}"].to_numpy()
    w = on.emp.to_numpy(float)
    lim = _FIG_SCATTER_LIMS.get(m, _FIG_SCATTER_LIM_AI)
    assert c.max() < lim and p.max() < lim, (m, c.max(), p.max())
    size = _FIG_SCATTER_SMAX * w / w.max()  # area proportional to employment
    tie = np.isclose(c, p, rtol=0, atol=_FIG_TIE_TOL)
    colour = np.where(tie, FIG_GREY, np.where(c > p, FIG_CORE, FIG_PERIPHERAL))
    order = np.argsort(-w)  # large markers first, so small ones stay visible

    fig, ax = plt.subplots(figsize=(3.25, 3.25))
    fig.subplots_adjust(left=0.2, right=0.98, bottom=0.16, top=0.98)
    ax.plot([0, lim], [0, lim], ls=(0, (4, 3)), lw=0.7, color=FIG_GREY, zorder=1)
    ax.scatter(c[order], p[order], s=size[order], c=colour[order], alpha=0.5, linewidths=0.3,
               edgecolors="white", zorder=2)
    codes = on.index.to_numpy()
    for code, (label, (tx, ty), ha) in _FIG_SCATTER_LABELS[m].items():
        k = np.flatnonzero(codes == code)
        assert len(k) == 1, f"label code not plotted: {code}"
        k = k[0]
        ax.scatter([c[k]], [p[k]], s=size[k] + 14, facecolors="none", edgecolors=FIG_INK,
                   linewidths=0.7, zorder=3)
        # The leader leaves the label from the point of its box nearest the disc.
        probe = ax.text(tx, ty, label, ha=ha, va="center", fontsize=_FIG_SCATTER_LABEL_FS, linespacing=1.0)
        bb = probe.get_window_extent(fig.canvas.get_renderer()).transformed(ax.transData.inverted())
        probe.remove()
        rx = float(np.clip((c[k] - bb.x0) / bb.width, 0, 1))
        ry = float(np.clip((p[k] - bb.y0) / bb.height, 0, 1))
        relpos = ((0, ry) if c[k] < bb.x0 else (1, ry) if c[k] > bb.x1 else
                  (rx, 0) if p[k] < bb.y0 else (rx, 1))
        ax.annotate(label, xy=(c[k], p[k]), xytext=(tx, ty), ha=ha, va="center",
                    fontsize=_FIG_SCATTER_LABEL_FS, color=FIG_EXAMPLE_INK, zorder=4, linespacing=1.0,
                    bbox=dict(boxstyle="round,pad=0.08", fc="white", ec="none", alpha=0.75),
                    arrowprops=dict(arrowstyle="-", lw=0.45, color=FIG_EXAMPLE_INK,
                                    shrinkA=1, shrinkB=3, relpos=relpos))
    tx, ty = (1.44, 1.50) if lim == _FIG_SCATTER_LIM_AI else (lim - 0.27, lim - 0.21)
    ax.text(tx, ty, "$C_j = P_j$", rotation=45, rotation_mode="anchor",
            ha="center", va="bottom", fontsize=8, color=FIG_GREY)

    ticks = np.arange(0, lim - 0.1 + 1e-9, 0.25)
    ax.set(xlim=(0, lim), ylim=(0, lim), xticks=ticks, yticks=ticks, aspect="equal")
    ax.set_xticklabels([f"{t:.2f}" for t in ticks])
    ax.set_yticklabels([f"{t:.2f}" for t in ticks])
    ax.set_xlabel("Core exposure, $C_j$")
    ax.set_ylabel("Peripheral exposure, $P_j$")
    for sp in ax.spines.values():  # keep the axes visible over the discs on C_j = 0 or P_j = 0
        sp.set_zorder(5)
    handles = [Line2D([], [], ls="", marker="o", ms=5, mfc=col, mec="none", alpha=0.7, label=lab)
               for col, lab in [(FIG_CORE, r"$C_j > P_j$"), (FIG_PERIPHERAL, r"$P_j > C_j$"),
                                (FIG_GREY, r"$C_j = P_j$")]]
    ax.legend(handles=handles, loc="upper left", handletextpad=0.1, borderaxespad=0.3,
              labelspacing=0.35, fontsize=8)
    return fig


def make_core_periph_scatters(on: pd.DataFrame, fig_dir: Path) -> None:
    for name, m in _FIG_SCATTERS:
        c, p, w = on[f"core_{m}"], on[f"peri_{m}"], on.emp
        tie = np.isclose(c, p, rtol=0, atol=_FIG_TIE_TOL)
        groups = {"C>P": (c > p) & ~tie, "P>C": (p > c) & ~tie, "C=P": tie}
        print(f"{name}: " + "; ".join(f"{k} {int(s.sum())} ({100 * w[s].sum() / w.sum():.1f}% of employment)"
                                      for k, s in groups.items()))
        _fig_save(_fig_draw_scatter(on, m), fig_dir, name, _FIG_SOURCES)


# =====================================================================================================
# Figures 12 and 18: core and peripheral exposure by occupational wage percentile
# =====================================================================================================
# Occupations are ranked by the May 2025 OEWS mean annual wage of their OEWS code; the x axis is the
# employment-weighted percentile of that wage (midpoint rule; occupations with the same wage share one
# value). Curves: employment-weighted local linear regressions with a Gaussian kernel of s.d. 10 percentile
# points; faint markers: employment-weighted means in 20 bins of five percentile points.
_FIG_WAGE_FIGS = [("fig_wage_exposure_robeq", "robeq"), ("fig_wage_exposure_soft", "soft"),
                  ("fig_wage_exposure_ai", "ai"), ("fig_wage_exposure_ai_prospective", "aip")]
_FIG_BANDWIDTH = 10.0
_FIG_N_BINS = 20
_FIG_YMAX = 0.8
_FIG_GRID = np.linspace(0, 100, 201)
_FIG_WAGE_LEGEND = {"ai": "upper left", "aip": "upper left"}
def _fig_published_wage(on: pd.DataFrame) -> pd.Series:
    """The OEWS mean annual wage of each occupation (oews_mean_wage_2025): 2,080 x the hourly mean where
    OEWS publishes only that, missing where it publishes none (those occupations are left out)."""
    return on.wage.round(2)  # cents: occupations sharing an OEWS code share a wage exactly


def _fig_wage_percentile(wage: np.ndarray, emp: np.ndarray) -> np.ndarray:
    """Employment-weighted midpoint percentile, 0-100; equal wages share one value."""
    d = pd.DataFrame({"wage": wage, "emp": emp})
    grp = d.groupby("wage").emp.sum().sort_index()
    below = grp.cumsum() - grp
    mid = 100 * (below + 0.5 * grp) / grp.sum()
    return d.wage.map(mid).to_numpy()


def _fig_local_linear(x: np.ndarray, y: np.ndarray, w: np.ndarray, grid: np.ndarray, h: float) -> np.ndarray:
    """Weighted local linear regression with a Gaussian kernel of s.d. h."""
    out = np.empty(len(grid))
    for i, g in enumerate(grid):
        k = w * np.exp(-0.5 * ((x - g) / h) ** 2)
        dx = x - g
        s0, s1, s2 = k.sum(), (k * dx).sum(), (k * dx * dx).sum()
        t0, t1 = (k * y).sum(), (k * dx * y).sum()
        out[i] = (s2 * t0 - s1 * t1) / (s0 * s2 - s1 * s1)
    return out


def _fig_binned(x: np.ndarray, y: np.ndarray, w: np.ndarray) -> pd.DataFrame:
    b = np.minimum((x // (100 / _FIG_N_BINS)).astype(int), _FIG_N_BINS - 1)
    d = pd.DataFrame({"b": b, "x": x * w, "y": y * w, "w": w}).groupby("b").sum()
    return pd.DataFrame({"x": d.x / d.w, "y": d.y / d.w, "share": d.w / d.w.sum()})


def _fig_draw_wage(m: str, x, C, P, w):
    curves = {"C": _fig_local_linear(x, C, w, _FIG_GRID, _FIG_BANDWIDTH),
              "P": _fig_local_linear(x, P, w, _FIG_GRID, _FIG_BANDWIDTH),
              "A": _fig_local_linear(x, (C + P) / 2, w, _FIG_GRID, _FIG_BANDWIDTH)}
    at = [int(np.argmin(np.abs(_FIG_GRID - q))) for q in (10, 25, 50, 75, 90)]
    for lab, key in (("core", "C"), ("peripheral", "P"), ("average", "A")):
        print(f"    {lab:<11} at p10, 25, 50, 75, 90: " + "  ".join(f"{curves[key][i]:.3f}" for i in at))
    assert max(curves["C"].max(), curves["P"].max()) < _FIG_YMAX, (m, "raise the y range")

    fig, ax = plt.subplots(figsize=(3.3, 2.5))
    for y, colour in ((C, FIG_CORE), (P, FIG_PERIPHERAL)):
        bn = _fig_binned(x, y, w)
        assert bn.y.max() < _FIG_YMAX, (m, "binned mean above the y range")
        ax.scatter(bn.x, bn.y, s=9, color=colour, alpha=0.35, linewidths=0, zorder=2)
    ax.plot(_FIG_GRID, curves["A"], color=FIG_GREY, linewidth=1.0, linestyle=(0, (3, 2)),
            zorder=3, label="Average")
    ax.plot(_FIG_GRID, curves["P"], color=FIG_PERIPHERAL, linewidth=1.6, zorder=4, label="Peripheral")
    ax.plot(_FIG_GRID, curves["C"], color=FIG_CORE, linewidth=1.6, zorder=5, label="Core")
    ax.set_xlim(0, 100)
    ax.set_ylim(0, _FIG_YMAX)
    ax.set_xticks([0, 20, 40, 60, 80, 100])
    ax.set_xlabel("Occupational wage percentile")
    ax.set_ylabel("Exposure")
    h, lab = ax.get_legend_handles_labels()
    order = [lab.index(s) for s in ("Core", "Peripheral", "Average")]
    ax.legend([h[i] for i in order], [lab[i] for i in order], loc=_FIG_WAGE_LEGEND.get(m, "upper right"),
              handlelength=1.8, borderaxespad=0.2)
    return fig


def make_wage_exposure(on: pd.DataFrame, fig_dir: Path) -> None:
    wage = _fig_published_wage(on)
    miss = wage.isna()
    print(f"wages: {int((~miss).sum())} of {len(on)} occupations have a published mean wage "
          f"({100 * on.emp[~miss].sum() / on.emp.sum():.2f}% of employment); "
          f"{wage[~miss].nunique()} distinct wages")
    d = on[~miss].copy()
    d["pct"] = _fig_wage_percentile(wage[~miss].to_numpy(), d.emp.to_numpy())
    assert d.pct.between(0, 100, inclusive="neither").all()
    for name, m in _FIG_WAGE_FIGS:
        print(f"{name}:")
        fig = _fig_draw_wage(m, d.pct.to_numpy(), d[f"core_{m}"].to_numpy(), d[f"peri_{m}"].to_numpy(),
                             d.emp.to_numpy(float))
        _fig_save(fig, fig_dir, name, _FIG_SOURCES)


# =====================================================================================================
# Figures 13 and 14: changes in wages along the within-occupation wage distribution
# =====================================================================================================
# For each percentile q = 5, 10, ..., 95 of an occupation's wage distribution: the coefficients on core and
# peripheral exposure to past automation, entered jointly, in the regression of the change in the log hourly
# wage at q between 1980 and 2017-19 across 306 occupations. Figure 13: no covariates (C1), with 95 percent
# confidence intervals; Figure 14: C1 and the profiles with the controls added one block at a time (C2-C4).
_FIG_PROFILE_PANELS = [("core", FIG_CORE, "core"), ("peri", FIG_PERIPHERAL, "peripheral")]
_FIG_PROFILE_AXES = {"core": (-0.7, 0.2), "peri": (-0.2, 0.7)}  # equal spans
_FIG_PROFILE_BASE = "C1"
_FIG_PROFILE_FIGSIZE = (3.0, 2.4)
_FIG_PROFILE_MARGINS = dict(left=0.21, right=0.975, bottom=0.185, top=0.97)
_FIG_PROFILE_YLABEL = "Coefficient, change in log wage"
_FIG_PROFILE_SPECS = [("C1", "No controls"), ("C2", "+ Sectoral demand"), ("C3", "+ Trade"),
                      ("C4", "+ Mfg., high-skill serv.")]
_FIG_PROFILE_MERGE_TOL = 0.0125  # lines closer than this at every percentile share one label
# Per panel: the side holding the labels, and for each label group (keyed by its last spec) the label's
# height and the percentile where its leader meets the line.
_FIG_PROFILE_LABELS = {
    "core": ("right", {"C3": (0.08, 45), "C4": (0.02, 55), "C1": (-0.04, 75)}),
    "peri": ("left", {"C3": (0.54, 60), "C4": (0.48, 50), "C1": (0.42, 35)}),
}


def _fig_profile_ticks(term: str) -> list[float]:
    lo, hi = _FIG_PROFILE_AXES[term]
    return [round(0.2 * k, 1) for k in range(math.ceil(lo / 0.2 - 1e-9), math.floor(hi / 0.2 + 1e-9) + 1)]


def _fig_profile_format(ax) -> None:
    # The math minus of newpxmath is lost in matplotlib's usetex output; use an en dash.
    ax.yaxis.set_major_formatter(FuncFormatter(lambda v, _: f"--{abs(v):.1f}" if v < -1e-12 else f"{v:.1f}"))


def _fig_profile_rows(d0: pd.DataFrame, spec: str) -> pd.DataFrame:
    p = d0[d0.spec == spec].sort_values("percentile").reset_index(drop=True)
    assert len(p) == 19 and list(p.percentile) == list(range(5, 100, 5)), spec
    return p


def make_wage_profiles(profiles_csv: Path, fig_dir: Path) -> None:
    d0 = pd.read_csv(profiles_csv)
    if "profile" in d0.columns:  # a file with several profiles: the paper shows the levels ("lev")
        d0 = d0[d0.profile == "lev"]
    source = [Path(profiles_csv).name]

    # Figure 13: the baseline profile with its 95 percent confidence band, one panel per term.
    base = _fig_profile_rows(d0, _FIG_PROFILE_BASE)
    for term, colour, name in _FIG_PROFILE_PANELS:
        b, se = base[f"b_{term}"], base[f"se_{term}"]
        lo, hi = b - 1.96 * se, b + 1.96 * se
        fig, ax = plt.subplots(figsize=_FIG_PROFILE_FIGSIZE)
        fig.subplots_adjust(**_FIG_PROFILE_MARGINS)
        ax.axhline(0, color=FIG_GREY, linewidth=0.6)
        ax.fill_between(base.percentile, lo, hi, color=colour, alpha=0.18, linewidth=0)
        ax.plot(base.percentile, b, color=colour, linewidth=1.4, marker="o", markersize=2.4)
        ax.set_xlim(3, 97)
        ax.set_ylim(*_FIG_PROFILE_AXES[term])
        ax.set_xticks([10, 30, 50, 70, 90])
        ax.set_yticks(_fig_profile_ticks(term))
        ax.set_xlabel("Wage percentile")
        ax.set_ylabel(_FIG_PROFILE_YLABEL)
        _fig_profile_format(ax)
        _fig_save(fig, fig_dir, f"fig_wage_profiles_levels_{name}", source, tight=False)

    # Figure 14: the baseline profile (no band) and the other control sets in grey, labelled in the plot.
    for term, colour, name in _FIG_PROFILE_PANELS:
        ylim = _FIG_PROFILE_AXES[term]
        fig, ax = plt.subplots(figsize=_FIG_PROFILE_FIGSIZE)
        fig.subplots_adjust(**_FIG_PROFILE_MARGINS)
        ax.axhline(0, color=FIG_GREY, linewidth=0.6)
        ys = {}
        for spec, _ in _FIG_PROFILE_SPECS:
            p = _fig_profile_rows(d0, spec)
            assert p[f"b_{term}"].between(*ylim).all(), (term, spec)
            ys[spec] = pd.Series(p[f"b_{term}"].to_numpy(), index=p.percentile.to_numpy())
            if spec == _FIG_PROFILE_BASE:
                ax.plot(ys[spec].index, ys[spec], color=colour, linewidth=1.4, marker="o",
                        markersize=2.4, zorder=3)
            else:
                ax.plot(ys[spec].index, ys[spec], color=FIG_GREY, linewidth=0.9, alpha=0.75, zorder=2)
        groups = []  # [last spec, label, specs]
        for spec, label in _FIG_PROFILE_SPECS:
            if (groups and _FIG_PROFILE_BASE not in (spec, groups[-1][0])
                    and (ys[spec] - ys[groups[-1][0]]).abs().max() < _FIG_PROFILE_MERGE_TOL):
                groups[-1] = [spec, groups[-1][1] + ", " + label, groups[-1][2] + [spec]]
            else:
                groups.append([spec, label, [spec]])
        ax.set_xlim(3, 97)
        ax.set_ylim(*ylim)
        side, place = _FIG_PROFILE_LABELS[term]
        assert sorted(place) == sorted(g[0] for g in groups), (term, groups)
        fig.canvas.draw()
        inv = ax.transData.inverted()
        for key, label, specs in groups:
            c = colour if key == _FIG_PROFILE_BASE else FIG_GREY
            yl, xa = place[key]
            ya = sum(ys[s][xa] for s in specs) / len(specs)
            t = ax.text(6 if side == "left" else 94, yl, label, fontsize=6, color=c, va="center", ha=side)
            bb = t.get_window_extent(fig.canvas.get_renderer())
            (x0, _), (x1, _) = inv.transform([(bb.x0, bb.y0), (bb.x1, bb.y1)])
            xs = x1 + 1 if side == "left" else x0 - 1
            ax.plot([xs, xa], [yl, ya], color=c, linewidth=0.4, zorder=1)
        ax.set_xticks([10, 30, 50, 70, 90])
        ax.set_yticks(_fig_profile_ticks(term))
        ax.set_xlabel("Wage percentile")
        ax.set_ylabel(_FIG_PROFILE_YLABEL)
        _fig_profile_format(ax)
        _fig_save(fig, fig_dir, f"fig_wage_profiles_controls_{name}", source, tight=False)


# =====================================================================================================
def make_figures(data_dir: Path, profiles_csv: Path, table_dir: Path, fig_dir: Path) -> None:
    """Write Tables 1 and 4 into table_dir and Figures 8, 11-14, 17 and 18 into fig_dir."""
    data_dir, profiles_csv, table_dir, fig_dir = map(Path, (data_dir, profiles_csv, table_dir, fig_dir))
    tasks = _fig_task_frame(data_dir)
    make_technology_tables(data_dir, table_dir, tasks)
    make_coreness_examples(data_dir, fig_dir)
    with plt.rc_context(_fig_rc()):
        on = _fig_onet_exposure(data_dir, tasks)
        make_core_periph_scatters(on, fig_dir)
        make_wage_exposure(on, fig_dir)
        make_wage_profiles(profiles_csv, fig_dir)


# =====================================================================================================
# Figures 9, 10, 15 and 16: the occupation maps
# =====================================================================================================
# --- style -----------------------------------------------------------------------
# Colours of seaborn's "deep" palette: core blue, peripheral orange.
MAP_CORE = "#4c72b0"
MAP_PERIPHERAL = "#dd8452"
MAP_INK = "#262626"
MAP_FONT = "TeX Gyre Pagella"
MAP_LATEX_PREAMBLE = r"\usepackage[T1]{fontenc}\usepackage{newpxtext,newpxmath}"


def _map_pagella_files() -> list[str]:
    """Locate the TeX Gyre Pagella OpenType files shipped with TeX Live."""
    kpse = shutil.which("kpsewhich") or "/Library/TeX/texbin/kpsewhich"
    try:
        regular = subprocess.run([kpse, "texgyrepagella-regular.otf"], capture_output=True,
                                 text=True, check=True).stdout.strip()
        if regular:
            return sorted(glob.glob(str(Path(regular).parent / "texgyrepagella-*.otf")))
    except (OSError, subprocess.CalledProcessError):
        pass
    return sorted(glob.glob("/usr/local/texlive/*/texmf-dist/fonts/opentype/public/tex-gyre/"
                            "texgyrepagella-*.otf"))


def _map_latex_available() -> bool:
    if shutil.which("latex") is None and Path("/Library/TeX/texbin/latex").exists():
        os.environ["PATH"] = "/Library/TeX/texbin" + os.pathsep + os.environ.get("PATH", "")
    return shutil.which("latex") is not None and shutil.which("kpsewhich") is not None


def _map_rc() -> dict:
    """The figure style: LaTeX in the paper's fonts if available, else TeX Gyre Pagella."""
    if _map_latex_available():
        rc = {"text.usetex": True, "text.latex.preamble": MAP_LATEX_PREAMBLE,
              "font.family": "serif"}
    else:
        files = _map_pagella_files()
        for f in files:
            font_manager.fontManager.addfont(f)
        serif = [MAP_FONT] if files else ["Palatino", "DejaVu Serif"]
        rc = {"text.usetex": False, "font.family": "serif", "font.serif": serif,
              "mathtext.fontset": "custom", "mathtext.rm": serif[0],
              "mathtext.it": f"{serif[0]}:italic", "pdf.fonttype": 3}
    rc.update({
        "font.size": 10, "axes.labelsize": 10, "xtick.labelsize": 9, "ytick.labelsize": 9,
        "legend.fontsize": 9, "text.color": MAP_INK, "axes.labelcolor": MAP_INK,
        "axes.edgecolor": MAP_INK, "xtick.color": MAP_INK, "ytick.color": MAP_INK,
        "axes.linewidth": 0.6, "xtick.major.width": 0.6, "ytick.major.width": 0.6,
        "xtick.major.size": 3, "ytick.major.size": 3, "axes.spines.top": False,
        "axes.spines.right": False, "legend.frameon": False, "savefig.dpi": 300,
    })
    return rc


# --- figures and panels ------------------------------------------------------------
# Exposure measures: short key (the release exposure file names the groups in full, see _FIG_GROUP_NAMES) -> task flags.
MAP_MEASURES = {"robeq": ["has_rob", "has_equip"], "soft": ["has_soft"],
                "ai": ["has_ai"], "aip": ["prospective_ai"]}
# Figures: file name -> panels (measure, title).
MAP_LEVEL_FIGS = {
    "fig_occupation_map": [("robeq", "Robotics and dedicated equipment"),
                           ("soft", "Specialized software")],
    "fig_occupation_map_ai": [("ai", "AI"), ("aip", "Prospective AI")],
}
MAP_BIV_FIGS = {
    "fig_occupation_map_core_periph": [("robeq", "Robotics and dedicated equipment"),
                                       ("soft", "Specialized software")],
    "fig_occupation_map_ai_both_core_periph": [("ai", "AI"), ("aip", "Prospective AI")],
}

# --- example occupations -------------------------------------------------------------
# Exposure maps: in each panel, the four most exposed occupations with at least
# 100,000 workers, except where chosen by hand (MAP_CHOSEN).
MAP_N_LABELS = 4
MAP_MIN_EMPLOYMENT = 100_000
# For robotics and equipment, the top of the ranking includes occupations exposed
# through technologies that have not diffused much (autonomous vehicles, cleaning
# robots), so the examples are factory and warehouse occupations instead. For AI,
# well-known occupations among the most exposed; the very top includes occupations
# such as exercise trainers whose exposure readers would question.
MAP_CHOSEN = {
    "robeq": [
        "Industrial Truck and Tractor Operators",
        "Molding, Coremaking, and Casting Machine Setters, Operators, and Tenders, Metal and Plastic",
        "Cutting, Punching, and Press Machine Setters, Operators, and Tenders, Metal and Plastic",
        "Packers and Packagers, Hand",
        "Welders, Cutters, Solderers, and Brazers"],
    "ai": ["Paralegals and Legal Assistants", "Graphic Designers",
           "Computer Systems Analysts", "Receptionists and Information Clerks",
           "Radiologists", "Customer Service Representatives"],
    "aip": ["Market Research Analysts and Marketing Specialists", "Computer Systems Analysts",
            "Paralegals and Legal Assistants", "Graphic Designers", "Radiologists",
            "Accountants and Auditors"]}
# Core and peripheral maps: the occupations labelled in the core-peripheral scatter
# figures. Light truck drivers are left out of robotics: their exposure comes from
# autonomous vehicles, which have not diffused.
MAP_BIV_LABELS = {
    "robeq": [
        "Industrial Truck and Tractor Operators",
        "Laborers and Freight, Stock, and Material Movers, Hand",
        "Packers and Packagers, Hand", "Dishwashers", "Fast Food and Counter Workers",
        "Laundry and Dry-Cleaning Workers", "Welders, Cutters, Solderers, and Brazers"],
    "soft": [
        "Cost Estimators", "Cashiers", "Computer User Support Specialists",
        "Bookkeeping, Accounting, and Auditing Clerks", "Medical Assistants",
        "Shipping, Receiving, and Inventory Clerks"],
    "ai": [
        "Software Developers", "Customer Service Representatives",
        "Paralegals and Legal Assistants", "Graphic Designers",
        "Bookkeeping, Accounting, and Auditing Clerks", "Management Analysts",
        "Financial Managers", "Radiologists"],
    "aip": [
        "Software Developers", "Customer Service Representatives",
        "Paralegals and Legal Assistants", "Graphic Designers",
        "Bookkeeping, Accounting, and Auditing Clerks", "Cashiers", "Radiologists", "Lawyers"]}
# Short names of the labelled occupations; every label is chosen by hand.
MAP_SHORT = {
    "Industrial Truck and Tractor Operators": "Forklift and tractor operators",
    "Light Truck Drivers": "Light truck drivers",
    "Maids and Housekeeping Cleaners": "Maids and housekeepers",
    "Bus Drivers, Transit and Intercity": "Bus drivers",
    "Electrical and Electronic Equipment Assemblers": "Electronics assemblers",
    "Coating, Painting, and Spraying Machine Setters, Operators, and Tenders":
        "Painting machine operators",
    "Stockers and Order Fillers": "Stockers and order fillers",
    "Packaging and Filling Machine Operators and Tenders": "Packaging machine operators",
    "Molding, Coremaking, and Casting Machine Setters, Operators, and Tenders, Metal and Plastic":
        "Molding machine operators",
    "Printing Press Operators": "Printing press operators",
    "Cutting, Punching, and Press Machine Setters, Operators, and Tenders, Metal and Plastic":
        "Press machine operators",
    "Packers and Packagers, Hand": "Hand packers and packagers",
    "Water and Wastewater Treatment Plant and System Operators": "Water treatment operators",
    "Payroll and Timekeeping Clerks": "Payroll clerks",
    "Hotel, Motel, and Resort Desk Clerks": "Hotel desk clerks",
    "Bookkeeping, Accounting, and Auditing Clerks": "Bookkeeping clerks",
    "Medical Secretaries and Administrative Assistants": "Medical secretaries",
    "Cost Estimators": "Cost estimators",
    "Insurance Claims and Policy Processing Clerks": "Insurance claims clerks",
    "Paralegals and Legal Assistants": "Paralegals",
    "Graphic Designers": "Graphic designers",
    "Computer Systems Analysts": "Computer systems analysts",
    "Receptionists and Information Clerks": "Receptionists",
    "Market Research Analysts and Marketing Specialists": "Market research analysts",
    "Radiologists": "Radiologists",
    "Interviewers, Except Eligibility and Loan": "Interviewers",
    "Welders, Cutters, Solderers, and Brazers": "Welders",
    "Software Developers": "Software developers",
    "Customer Service Representatives": "Customer service representatives",
    "Cashiers": "Cashiers",
    "Laborers and Freight, Stock, and Material Movers, Hand": "Freight and stock laborers",
    "Dishwashers": "Dishwashers",
    "Fast Food and Counter Workers": "Fast food workers",
    "Postal Service Mail Carriers": "Mail carriers",
    "Laundry and Dry-Cleaning Workers": "Laundry workers",
    "Computer User Support Specialists": "Computer support specialists",
    "Medical Assistants": "Medical assistants",
    "General and Operations Managers": "General managers",
    "Shipping, Receiving, and Inventory Clerks": "Shipping clerks",
    "Management Analysts": "Management analysts",
    "Accountants and Auditors": "Accountants and auditors",
    "Lawyers": "Lawyers",
    "Financial Managers": "Financial managers",
}
# SOC major groups named on the map, with their line breaks; their positions
# (employment-weighted centroids, some nudged off other labels) are in
# inputs/occupation_map_groups.csv.
MAP_GROUPS = {"11": "Management", "13": "Business and\nfinance", "15": "Computer and\nmath",
              "17": "Engineering", "29": "Health\npractitioners", "35": "Food service",
              "43": "Office and\nadministrative", "47": "Construction", "49": "Repair",
              "51": "Production", "53": "Transportation", "25": "Education"}
# Vertical nudges of margin labels, in layout units, so a leader line clears
# another labelled disc at the same height.
MAP_LABEL_DY = {"Industrial Truck and Tractor Operators": 0.1}
MAP_MARGIN = 0.5      # width of the label margins, in layout units
MAP_LABEL_GAP = 0.085  # minimum vertical spacing of margin labels
MAP_EXAMPLE_INK = "#6E6E76"  # examples in gray, group names in black

# --- colours -------------------------------------------------------------------------
# Exposure maps: light gray to dark blue, with a power scale that makes low exposure visible.
MAP_CMAP_COLOURS = ["#ECECEE", "#B9C4DA", "#5D74A8", "#1A2A5E"]
MAP_CMAP_GAMMA = 0.6
# Core and peripheral maps: blue where core exposure is larger and orange where
# peripheral exposure is larger, the stronger the larger the gap |C - P|; discs with
# C = P, mostly unexposed occupations, stay light gray.
MAP_BLUE = np.array([int(MAP_CORE[i:i + 2], 16) / 255 for i in (1, 3, 5)])
MAP_ORANGE = np.array([int(MAP_PERIPHERAL[i:i + 2], 16) / 255 for i in (1, 3, 5)])
MAP_CAP = 0.6      # gap |C - P| at which the colour reaches full strength
MAP_GAMMA = 0.75   # < 1 makes low exposure visible
MAP_BASE = np.array([0.925, 0.925, 0.933])  # unexposed discs, as in the exposure maps


# --- data ----------------------------------------------------------------------------
def _map_exposure(data_dir: Path) -> pd.DataFrame:
    """Share, core and peripheral exposure per O*NET occupation, from the release task files."""
    key = ["onet_soc_code", "task_number"]
    flags = sorted({f for fl in MAP_MEASURES.values() for f in fl})
    t = _fig_read_tasks(data_dir, ["coreness", "task_time", "task_value"] + flags)
    assert t.notna().all().all()
    w = t.task_time * t.task_value
    g = t.onet_soc_code
    tot = w.groupby(g).sum()
    out = pd.DataFrame(index=tot.index)
    for m, fl in MAP_MEASURES.items():
        d = (t[fl] == 1).any(axis=1).astype(float)
        out[f"avg_{m}"] = (w * d).groupby(g).sum() / tot
        out[f"core_{m}"] = 2 * (w * d * t.coreness).groupby(g).sum() / tot
        out[f"peri_{m}"] = 2 * (w * d * (1 - t.coreness)).groupby(g).sum() / tot
    out = out.reset_index()
    # the same as the release's occupation-level exposure file
    rel = _fig_read_onet(data_dir)
    chk = rel.merge(out, on="onet_soc_code", how="outer", suffixes=("", "_tasks"),
                    validate="one_to_one")
    for c in out.columns[1:]:
        assert np.allclose(chk[c], chk[f"{c}_tasks"], rtol=0, atol=1e-12), c
    return rel[["onet_soc_code", "title", "oews_employment_2025"]].merge(
        out, on="onet_soc_code", validate="one_to_one")


def _map_frame(data_dir: Path, inputs_dir: Path) -> tuple[pd.DataFrame, pd.DataFrame]:
    lay = pd.read_csv(inputs_dir / "occupation_map_layout.csv", dtype={"onet_soc_code": str})
    df = lay.merge(_map_exposure(data_dir), on="onet_soc_code", how="left", validate="one_to_one")
    assert df.avg_robeq.notna().all(), "an occupation on the map has no exposure"
    # Disc areas are proportional to employment, r = k sqrt(employment); the employment
    # behind the radii is the release employment except for a few occupations whose OEWS
    # employment the release shares with siblings in the same broad occupation.
    k = np.median(df.r / np.sqrt(df.oews_employment_2025))
    df["employment"] = (df.r / k) ** 2
    groups = pd.read_csv(inputs_dir / "occupation_map_groups.csv", dtype={"soc_major": str})
    groups = groups.set_index("soc_major").loc[list(MAP_GROUPS)]
    return df, groups


# --- drawing -------------------------------------------------------------------------
def _map_margin_rows(ys: np.ndarray, lo: float, hi: float) -> np.ndarray:
    """Spread label heights so they are at least MAP_LABEL_GAP apart, near their targets."""
    order = np.argsort(-ys)
    out = ys.copy()
    prev = hi + MAP_LABEL_GAP
    for k in order:
        out[k] = min(ys[k], prev - MAP_LABEL_GAP)
        prev = out[k]
    shift = lo - out.min()
    return out + max(shift, 0)


def _map_box(df: pd.DataFrame) -> tuple[float, float, float, float]:
    rm = df.r.max()
    return (df.x.min() - rm - MAP_MARGIN, df.x.max() + rm + MAP_MARGIN,
            df.y.min() - rm, df.y.max() + rm)


def _map_group_names(ax, groups: pd.DataFrame) -> None:
    for code, gname in MAP_GROUPS.items():
        ax.text(groups.at[code, "x"], groups.at[code, "y"], gname, fontsize=5.5, style="italic",
                color="black", ha="center", va="center", linespacing=0.9, zorder=4,
                bbox=dict(boxstyle="round,pad=0.12", fc="white", ec="none", alpha=0.75))


def _map_margin_labels(ax, df: pd.DataFrame, top: pd.DataFrame, text, dy=None) -> None:
    """Name the example occupations in the left and right margins, with a line to their disc."""
    rm = df.r.max()
    _, _, y0, y1 = _map_box(df)
    mid = (df.x.min() + df.x.max()) / 2
    for side in ("left", "right"):
        s = top[(top.x < mid) == (side == "left")]
        if s.empty:
            continue
        target = s.y if dy is None else s.y + s.title.map(dy).fillna(0)
        ys = _map_margin_rows(target.to_numpy(float), y0 + 0.03, y1 - 0.03)
        tx = df.x.min() - rm - 0.04 if side == "left" else df.x.max() + rm + 0.04
        for (_, o), ty in zip(s.iterrows(), ys):
            ax.add_patch(Circle((o.x, o.y), o.r, fill=False, edgecolor="black",
                                linewidth=0.7, zorder=5))
            ax.annotate(text(o), xy=(o.x + (-o.r if side == "left" else o.r), o.y),
                        xytext=(tx, ty), fontsize=6.5, ha="right" if side == "left" else "left",
                        va="center", color=MAP_EXAMPLE_INK, zorder=6,
                        arrowprops=dict(arrowstyle="-", lw=0.45, color=MAP_EXAMPLE_INK,
                                        shrinkA=1, shrinkB=0))


def _map_finish_panel(ax, df: pd.DataFrame, title: str) -> None:
    x0, x1, y0, y1 = _map_box(df)
    ax.set_title(title, fontsize=9, loc="left", fontweight="bold", pad=2)
    ax.set_xlim(x0, x1)
    ax.set_ylim(y0, y1)
    ax.set_aspect("equal")
    ax.axis("off")


def _map_save(fig, path: Path) -> None:
    fig.savefig(path, bbox_inches="tight", pad_inches=0.02, metadata={"Title": path.stem})
    plt.close(fig)
    print(f"wrote {path}")


def _map_draw_level(df: pd.DataFrame, groups: pd.DataFrame, path: Path,
                    panels: list[tuple[str, str]]) -> None:
    """Stacked panels coloured by the share of each occupation's tasks a technology can perform."""
    cmap = LinearSegmentedColormap.from_list("expo", MAP_CMAP_COLOURS)
    norm = PowerNorm(gamma=MAP_CMAP_GAMMA, vmin=0, vmax=1)
    x0, x1, y0, y1 = _map_box(df)
    ph = 2.05  # panel height, inches
    pw = ph * (x1 - x0) / (y1 - y0)
    H = len(panels) * (ph + 0.25) + 0.6
    fig, axes = plt.subplots(len(panels), 1, figsize=(pw, H))
    fig.subplots_adjust(left=0, right=1, top=1 - 0.18 / H, bottom=0.55 / H, hspace=0.1)
    big = df[df.employment >= MAP_MIN_EMPLOYMENT]
    for ax, (m, title) in zip(axes, panels):
        col = f"avg_{m}"
        order = df.sort_values(col)  # exposed discs drawn last
        ax.add_collection(PatchCollection(
            [Circle((a, b), rr) for a, b, rr in zip(order.x, order.y, order.r)],
            facecolors=cmap(norm(order[col].to_numpy())), edgecolors="white", linewidths=0.12))
        _map_group_names(ax, groups)
        top = (df[df.title.isin(MAP_CHOSEN[m])] if m in MAP_CHOSEN
               else big.nlargest(MAP_N_LABELS, col))
        missing = [t for t in top.title if t not in MAP_SHORT]
        assert not missing, f"no short name for: {missing}"
        _map_margin_labels(ax, df, top, lambda o: f"{MAP_SHORT[o.title]}, {o[col]:.2f}",
                           dy=MAP_LABEL_DY)
        _map_finish_panel(ax, df, title)
    cax = fig.add_axes([0.3, 0.3 / H, 0.4, 0.08 / H])
    cb = fig.colorbar(plt.cm.ScalarMappable(norm=norm, cmap=cmap), cax=cax, orientation="horizontal")
    cb.set_ticks([0, 0.1, 0.25, 0.5, 0.75, 1])
    cb.ax.tick_params(labelsize=7, length=2)
    cb.outline.set_linewidth(0.4)
    cb.set_label("share of the occupation's tasks the technology can perform", fontsize=7.5)
    _map_save(fig, path)


def _map_tint(c: np.ndarray, p: np.ndarray) -> np.ndarray:
    """Blue where C > P, orange where P > C, fading to gray as |C - P| falls.

    Blue and orange are complements, so mixing them gives gray; each disc takes
    the colour of the larger side instead, as in the scatter figures."""
    gap = np.asarray(c, float) - np.asarray(p, float)
    col = np.where((gap >= 0)[:, None], MAP_BLUE, MAP_ORANGE)
    s = np.clip(np.abs(gap) / MAP_CAP, 0, 1)[:, None] ** MAP_GAMMA
    return MAP_BASE + s * (col - MAP_BASE)


def _map_draw_core_periph(df: pd.DataFrame, groups: pd.DataFrame, path: Path,
                          panels: list[tuple[str, str]]) -> None:
    """Stacked panels coloured by the gap between core and peripheral exposure."""
    x0, x1, y0, y1 = _map_box(df)
    n = len(panels)
    ph = 2.05  # panel height, inches, as in the exposure maps
    pw = ph * (x1 - x0) / (y1 - y0)
    H = n * (ph + 0.25) + 0.3
    fig = plt.figure(figsize=(pw, H))
    for k, (m, title) in enumerate(panels):
        ax = fig.add_axes([0, (0.3 + (n - 1 - k) * (ph + 0.25)) / H, 1, ph / H])
        C, P = df[f"core_{m}"].to_numpy(), df[f"peri_{m}"].to_numpy()
        order = np.argsort(C + P)  # exposed discs drawn last
        d = df.iloc[order]
        ax.add_collection(PatchCollection(
            [Circle((a, b), rr) for a, b, rr in zip(d.x, d.y, d.r)],
            facecolors=_map_tint(C[order], P[order]), edgecolors="white", linewidths=0.12))
        _map_group_names(ax, groups)
        top = df[df.title.isin(MAP_BIV_LABELS[m])]
        assert len(top) == len(MAP_BIV_LABELS[m]), "a labelled title is not on the map"
        _map_margin_labels(ax, df, top, lambda o: (f"{MAP_SHORT[o.title]}, {o[f'core_{m}']:.2f}"
                                                   f" / {o[f'peri_{m}']:.2f}"))
        _map_finish_panel(ax, df, title)
    handles = [Line2D([], [], marker="o", ls="", markersize=6, markerfacecolor=c,
                      markeredgecolor="none", label=lab)
               for c, lab in [(MAP_BLUE, "Core exposure"), (MAP_ORANGE, "Peripheral exposure")]]
    fig.legend(handles=handles, loc="lower center", bbox_to_anchor=(0.5, 0.0), ncol=2,
               fontsize=7.5, frameon=False, handletextpad=0.3, columnspacing=1.5)
    _map_save(fig, path)


def make_maps(data_dir: Path, inputs_dir: Path, fig_dir: Path) -> None:
    """Write the four occupation maps into fig_dir.

    data_dir: the release's data/ folder (exposure/; the task files are in ../measure/); inputs_dir: the folder with
    occupation_map_layout.csv and occupation_map_groups.csv."""
    data_dir, inputs_dir, fig_dir = Path(data_dir), Path(inputs_dir), Path(fig_dir)
    fig_dir.mkdir(parents=True, exist_ok=True)
    df, groups = _map_frame(data_dir, inputs_dir)
    with plt.rc_context(_map_rc()):
        for name, panels in MAP_LEVEL_FIGS.items():
            _map_draw_level(df, groups, fig_dir / f"{name}.pdf", panels)
        for name, panels in MAP_BIV_FIGS.items():
            _map_draw_core_periph(df, groups, fig_dir / f"{name}.pdf", panels)


# =====================================================================================================
# Run
# =====================================================================================================
NAMES = {   # the files written above -> their names in output/, numbered as in the paper
    "tables/tab_technologies_past.tex": "tables/table1_technologies_past.tex",
    "tables/tab_technologies_ai.tex": "tables/table4_technologies_ai.tex",
    "figures/fig_coreness_examples.tex": "figures/figure08_coreness_examples.tex",
    "figures/fig_occupation_map.pdf": "figures/figure09_occupation_map.pdf",
    "figures/fig_occupation_map_core_periph.pdf": "figures/figure10_occupation_map_core_periph.pdf",
    "figures/fig_core_periph_onet_robeq.pdf": "figures/figure11a_core_periph_robotics_equipment.pdf",
    "figures/fig_core_periph_onet_soft.pdf": "figures/figure11b_core_periph_software.pdf",
    "figures/fig_wage_exposure_robeq.pdf": "figures/figure12a_exposure_by_wage_robotics_equipment.pdf",
    "figures/fig_wage_exposure_soft.pdf": "figures/figure12b_exposure_by_wage_software.pdf",
    "figures/fig_wage_profiles_levels_core.pdf": "figures/figure13a_wage_profiles_core.pdf",
    "figures/fig_wage_profiles_levels_peripheral.pdf": "figures/figure13b_wage_profiles_peripheral.pdf",
    "figures/fig_wage_profiles_controls_core.pdf": "figures/figure14a_wage_profiles_controls_core.pdf",
    "figures/fig_wage_profiles_controls_peripheral.pdf": "figures/figure14b_wage_profiles_controls_peripheral.pdf",
    "figures/fig_occupation_map_ai.pdf": "figures/figure15_occupation_map_ai.pdf",
    "figures/fig_occupation_map_ai_both_core_periph.pdf": "figures/figure16_occupation_map_ai_core_periph.pdf",
    "figures/fig_core_periph_onet_ai.pdf": "figures/figure17a_core_periph_ai.pdf",
    "figures/fig_core_periph_onet_ai_prospective.pdf": "figures/figure17b_core_periph_ai_prospective.pdf",
    "figures/fig_wage_exposure_ai.pdf": "figures/figure18a_exposure_by_wage_ai.pdf",
    "figures/fig_wage_exposure_ai_prospective.pdf": "figures/figure18b_exposure_by_wage_ai_prospective.pdf",
}


def main() -> None:
    here = Path(__file__).resolve().parent
    data, inputs, out = here.parent / "data", here / "inputs", here / "output"
    profiles = out / "estimates" / "wage_profiles.csv"
    if not profiles.exists():
        raise SystemExit(f"{profiles} not found: run main_text.do first (stata -b do main_text.do)")
    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        make_figures(data, profiles, tmp / "tables", tmp / "figures")
        make_maps(data, inputs, tmp / "figures")
        written = sorted(p.relative_to(tmp).as_posix() for p in tmp.rglob("*") if p.is_file())
        assert written == sorted(NAMES), sorted(set(written) ^ set(NAMES))
        for src, dst in NAMES.items():
            (out / dst).parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(tmp / src, out / dst)
    print(f"wrote {len(NAMES)} files into {out}")


if __name__ == "__main__":
    main()
