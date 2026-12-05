# Partial Automation: data release

Tianyu Fan (Princeton) and Pascual Restrepo (Yale). Companion data to
"A Theory of Partial Automation: Will Jobs be Commoditized or Winner-Take-All?"

Version 1.0.


The full replication package, which reproduces every table, figure and number in the paper's
empirical sections and appendix, is at https://github.com/tianyufan-econ/partial-automation-replication.

## What is here

| File | Rows | What it is |
|---|---|---|
| `data/tasks/coreness_tasks.csv` | 18,796 | Every O*NET 30.2 task, ranked within its occupation from most core to most peripheral, with the model's reason and O*NET's own ratings |
| `data/tasks/technology_tasks.csv` | 18,796 | Whether robotics, dedicated equipment, deterministic software, or AI can perform each task (in full or a major part); the technology families; for tasks no technology can perform in full, the main remaining constraint; current and prospective AI flags |
| `data/exposure/onet_occupation_exposure.csv` | 923 | Core, peripheral, and average exposure of each O*NET occupation to five technology groups, with SOC 2018 codes and May 2025 OEWS employment and wages |
| `data/exposure/census_occupation_exposure.csv` | 306 | The same for the 306 Census occupations (occ1990dd) of the paper's regressions |
| `data/exposure/census_exposure_other_models.csv` | 3,060 | Exposure to past automation with coreness and/or technology measured by other language models |
| `data/exposure/model_agreement.csv` | 7 | Task-level agreement of those models with the baseline |
| `data/technology_families.csv` | 36 | The technology codebook: class, name, definition, dates, and where each family lands on the core-periphery ladder |
| `data/crosswalks/` | | O*NET → Census occupation crosswalk and OEWS wage-bill weights |
| `data/panel/occupation_panel.csv` | 306 | Census occupations, 1980 Census to the pooled 2017–19 ACS: wages, percentiles, employment, controls |
| `data/panel/occupation_group_panel.csv` | 1,223 | The same by gender × college cells |
| `data/full_automation_occupations.csv` | 20 | The occupations where a sizable share of jobs were fully automated, with workers directly displaced by automation technologies that did not use their skills or input (indicator `full_replacement` in the panels; Table 3) |
| `analysis/` | | Code that reproduces every table and figure in the paper's main text from `data/` (`main_text.do` for Stata, `main_text.py` for Python), with its output: the tables, the figures and the estimates (`analysis/output/`). See `analysis/README.md` |
| `codebook.csv` | | Every column of every file |

## The measures in one paragraph

Within each occupation a language model (baseline: Claude Fable 5.2) ranks the O*NET tasks by
**coreness**: how much more a highly skilled worker gets done than a less skilled one at that
task. In a separate session it records which **technologies** can perform each task. Combining
the two, with task weights w = task time × task value and coreness c in [0, 1]:

- core exposure C = 2 Σ w·d·c / Σ w
- peripheral exposure P = 2 Σ w·d·(1 − c) / Σ w
- average exposure A = (C + P) / 2 = Σ w·d / Σ w

where d = 1 if the technology can perform the task (in full or a major part). C and P can exceed 1.
C = P exactly when the exposed tasks' weighted mean coreness is 0.5. This is not the same as
exposure being unrelated to coreness, because task weights vary with coreness: a job with every
task exposed can still have C ≠ P.

The five technology groups: `robeq` (robotics or dedicated equipment), `soft` (deterministic
software), `past` (any of the three: the automation of 1980–2020), `ai` (current AI), and `aip`
(prospective AI: current AI plus the tasks whose main remaining constraint is AI capability,
`capability_primary`; `prospective_ai_increment` marks the 4,419 tasks this adds to current AI's 2,162).

## Merging with your data

All paths are relative to the folder this README is in.

- **Tasks.** The two task files share the key (`onet_soc_code`, `task_number`):

  ```python
  import pandas as pd
  c = pd.read_csv("data/tasks/coreness_tasks.csv", dtype={"onet_soc_code": str, "task_number": str})
  t = pd.read_csv("data/tasks/technology_tasks.csv", dtype={"onet_soc_code": str, "task_number": str})
  tasks = c.merge(t.drop(columns=["job_title", "onet_task_id", "task_description"]),
                  on=["onet_soc_code", "task_number"], validate="one_to_one")
  ```

- **O*NET occupations** (`onet_soc_code`, O*NET-SOC 2019). **SOC 2018** detailed codes are in
  `soc2018_code`; several O*NET occupations can share one, so average them with
  `oews_employment_2025` as weights.
- **Census occupations** (`occ1990dd_18`, the harmonized system of Autor et al. 2024; crosswalks
  from Census codes are in their replication package). The Census exposure files average the
  O*NET occupations linked to each Census occupation with weights `oews_weight × afac2`
  (`data/crosswalks/`), normalized within the Census occupation:

  ```python
  on = pd.read_csv("data/exposure/onet_occupation_exposure.csv", dtype={"onet_soc_code": str})
  xw = pd.read_csv("data/crosswalks/onet_to_occ1990dd.csv", dtype={"onet_soc_code": str})
  ow = pd.read_csv("data/crosswalks/onet_oews_weights.csv", dtype={"onet_soc_code": str})
  m = xw.merge(on, on="onet_soc_code").merge(ow, on="onet_soc_code")
  m["w"] = m.oews_weight * m.afac2
  census = m.groupby("occ1990dd_18").apply(lambda d: (d[["core_ai", "peri_ai"]].mul(d.w, axis=0).sum() / d.w.sum()))
  ```

- **Cells.** The cell panel is keyed by (`occ1990dd_18`, `mgroup`), with `mgroup` the gender ×
  college group; it merges onto the occupation panel by `occ1990dd_18`.
- **Regressions.** `analysis/main_text.do` runs the paper's regressions and `analysis/output/estimates/`
  holds their coefficients; the outcomes are the `change_*` columns of the panels, the exposures `inner_core_wp` and
  `inner_peri_wp`, the weight `ipums_pop_1980`, and the controls are listed under `spec` in the
  codebook. The full-automation specification (Table 3) enters `full_replacement`,
  `(1 − full_replacement) × inner_core_wp` and `(1 − full_replacement) × inner_peri_wp`.

## License and attribution

Data: CC BY 4.0. Code: MIT. See `LICENSE.md`.

This release includes information from the O*NET 30.2 Database by the U.S. Department of Labor,
Employment and Training Administration (USDOL/ETA). Used under the CC BY 4.0 license. O*NET® is
a trademark of USDOL/ETA. We have modified all or some of this information. USDOL/ETA has not
approved, endorsed, or tested these modifications.

The occupation panels are aggregates computed from IPUMS USA microdata. The microdata themselves
are not redistributed. Source:

Steven Ruggles, Sarah Flood, Matthew Sobek, Daniel Backman, Grace Cooper, Julia A. Rivera Drew, Stephanie Richards, Renae Rodgers, Jonathan Schroeder, and Kari C.W. Williams. IPUMS USA: Version 16.0 [dataset]. Minneapolis, MN: IPUMS, 2025. https://doi.org/10.18128/D010.V16.0

## Citation

Please cite the paper:

Fan, Tianyu, and Pascual Restrepo (2026). “A Theory of Partial Automation: Will Jobs be Commoditized or Winner-Take-All?” Working paper.

## Contact

- Tianyu Fan (Princeton University): tianyu.fan@princeton.edu
- Pascual Restrepo (Yale University): pascual.restrepo@yale.edu
