# Reproducing the main text

The code in this folder reproduces every table and figure in the main text of the paper from the data
in `../measure/` and `../data/`. Its output is already in `output/`.

## Run

From this folder:

```
stata -b do main_text.do     # Tables 2 and 3, and the estimates behind Figures 13 and 14
python3 main_text.py         # Tables 1 and 4, Figures 8 to 18 (reads the estimates written by main_text.do)
```

- `main_text.do` needs Stata 17 or later and no add-on packages. It takes a few seconds.
- `main_text.py` needs Python 3.9 or later with numpy, pandas and matplotlib.
  - With a LaTeX installation, it sets text in the paper's fonts (newpxtext, newpxmath).
  - Without one, it uses TeX Gyre Pagella or Palatino, so the type differs slightly.

## What each exhibit is

| Exhibit | File in `output/` | Written by |
|---|---|---|
| Table 1 | `tables/table1_technologies_past.tex` | `main_text.py` |
| Table 2 | `tables/table2_outcomes.tex`; estimates in `estimates/outcomes.csv` | `main_text.do` |
| Table 3 | `tables/table3_outcomes_full_automation.tex`; estimates in `estimates/outcomes_full_replacement.csv` | `main_text.do` |
| Table 4 | `tables/table4_technologies_ai.tex` | `main_text.py` |
| Figure 8 | `figures/figure08_coreness_examples.tex` (tcolorbox) | `main_text.py` |
| Figure 9 | `figures/figure09_occupation_map.pdf` | `main_text.py` |
| Figure 10 | `figures/figure10_occupation_map_core_periph.pdf` | `main_text.py` |
| Figure 11 | `figures/figure11a_core_periph_robotics_equipment.pdf`, `figure11b_core_periph_software.pdf` | `main_text.py` |
| Figure 12 | `figures/figure12a_exposure_by_wage_robotics_equipment.pdf`, `figure12b_exposure_by_wage_software.pdf` | `main_text.py` |
| Figure 13 | `figures/figure13a_wage_profiles_core.pdf`, `figure13b_wage_profiles_peripheral.pdf`; estimates in `estimates/wage_profiles.csv` (no controls, C1) | both |
| Figure 14 | `figures/figure14a_wage_profiles_controls_core.pdf`, `figure14b_wage_profiles_controls_peripheral.pdf`; estimates in `estimates/wage_profiles.csv` (C1 to C4) | both |
| Figure 15 | `figures/figure15_occupation_map_ai.pdf` | `main_text.py` |
| Figure 16 | `figures/figure16_occupation_map_ai_core_periph.pdf` | `main_text.py` |
| Figure 17 | `figures/figure17a_core_periph_ai.pdf`, `figure17b_core_periph_ai_prospective.pdf` | `main_text.py` |
| Figure 18 | `figures/figure18a_exposure_by_wage_ai.pdf`, `figure18b_exposure_by_wage_ai_prospective.pdf` | `main_text.py` |

- `estimates/wage_gap_p95_p5.csv` gives the change in the 95th minus the 5th percentile of log wages. The text
  quotes it with Figure 13.
- Figure 7 is not reproduced. It is a typeset illustration of the model's answer for software developers;
  the full replication package has the answer (`measure/examples/`).
- Tables 2 and 3 are `tabular` environments; they need the `booktabs` and `amssymb` packages. Tables 1 and 4 are the
  rows of a table, to be placed in a `tabular` with five columns. Figure 8 is a `tcbraster` of `tcolorbox`
  (libraries `raster` and `skins`) and needs `xcolor`.

## How the estimates are made

**Outcomes and samples**

- Outcomes are long differences from the 1980 Census to the pooled 2017–19 ACS.
- The panels are `data/panel/occ_level.csv` (306 Census occupations) and
  `data/panel/occ_group.csv` (occupation × gender × college cells).
- The regressors are core and peripheral exposure to the automation of 1980–2020 (robotics, dedicated
  equipment, specialized software): `inner_core_wp` and `inner_peri_wp`.

**Weights, standard errors and controls**

- Occupation regressions are weighted by 1980 wage earners, with robust (HC1) standard errors.
- Cell regressions are weighted by the cell's 1980 wage earners and include the four group fixed effects.
  Standard errors are clustered by occupation.
- Columns (1) to (4), the specifications C1 to C4, add controls one block at a time:
  - (1) none;
  - (2) the sectoral demand shifter;
  - (3) Chinese import competition;
  - (4) the occupation's 1980 shares of hours in manufacturing and in high-skill services.

**Table 3**

- It adds an indicator for the 20 fully automated occupations (`full_replacement`): those the model codes
  DIRECT DISPLACEMENT in both passes of `measure/full_automation.csv`. `main_text.do` builds it.
- Core and peripheral exposure enter only for the other occupations.

## Inputs for the occupation maps

- The maps place each O*NET occupation as a disc whose area is proportional to its employment. Occupations
  doing similar work sit close together.
- The placement comes from UMAP on the occupations' O*NET ratings of work activities, skills, abilities and
  knowledge, followed by a relaxation that removes overlaps.
- The placement is an input:
  - `inputs/occupation_map_layout.csv` holds the UMAP coordinates `ux`, `uy`, and the disc centres `x`, `y`
    and radii `r`;
  - `inputs/occupation_map_groups.csv` holds where the names of the SOC major groups are printed.

## Checks

`main_text.py` rebuilds every occupation's exposure from the task files (`measure/onet_tasks.csv`,
`measure/task_measures.csv`) and checks it against `data/exposure/onet_occupation_exposure.csv`. `main_text.do`
checks that the 20 fully automated occupations are all in both panels.
