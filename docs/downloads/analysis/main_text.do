*=============================================================================*
*  main_text.do -- the regressions in the main text of
*  Fan and Restrepo, "A Theory of Partial Automation"
*
*  Run from this folder (analysis/):    stata -b do main_text.do
*  Reads   ../data/panel/occ_level.csv          (306 Census occupations)
*          ../data/panel/occ_group.csv          (occupation x gender x college cells)
*          ../measure/full_automation.csv       (the full-automation coding of Table 3)
*  Writes  output/estimates/outcomes.csv                    Table 2
*          output/estimates/outcomes_full_replacement.csv   Table 3
*          output/estimates/wage_profiles.csv               Figures 13 and 14
*          output/estimates/wage_gap_p95_p5.csv             95th minus 5th percentile (text with Figure 13)
*          output/tables/table2_outcomes.tex                Table 2
*          output/tables/table3_outcomes_full_automation.tex  Table 3
*  main_text.py then draws the figures (Figures 13 and 14 from wage_profiles.csv).
*
*  Outcomes are long differences from the 1980 Census to the pooled 2017-19 ACS.
*  Exposure is to the automation of 1980-2020 (robotics, dedicated equipment, specialized software):
*  inner_core_wp (core exposure) and inner_peri_wp (peripheral exposure).
*  Controls (columns of Tables 2 and 3; specifications C1-C4 of the figures):
*    C1  none
*    C2  + sectoral demand shifter            icoh_bea21_vadded_87_16
*    C3  + Chinese import competition         trade_shock_1980
*    C4  + 1980 manufacturing and high-skill-service shares
*  Occupations: weighted by 1980 wage earners, robust (HC1) standard errors, normal p-values.
*  Cells: weighted by the cell's 1980 wage earners, four gender x college group fixed effects,
*  standard errors clustered by occupation, t p-values on G - 1 degrees of freedom.
*  No add-on packages are needed.
*=============================================================================*

version 17
clear all
set more off
cap mkdir output
cap mkdir output/estimates
cap mkdir output/tables

local C1 ""
local C2 "icoh_bea21_vadded_87_16"
local C3 "`C2' trade_shock_1980"
local C4 "`C3' ipums_sector_manufacturing_1980 high_skill_service_1980"

* Numbers as printed in the paper.
capture program drop num
program define num, rclass
    args x
    return local s = strtrim(string(`x', "%9.3f"))
end

* The 20 fully automated occupations of Table 3: coded DIRECT DISPLACEMENT in both passes.
import delimited using ../measure/full_automation.csv, clear varnames(1) encoding(utf-8)
assert _N == 137
keep if decision_pass1 == "DIRECT DISPLACEMENT" & decision_pass2 == "DIRECT DISPLACEMENT"
assert _N == 20
keep occ1990dd_18
gen byte full_replacement = 1
tempfile frlist
save `frlist'

* The data, with every number at full precision, and the indicator full_replacement.
import delimited using ../data/panel/occ_level.csv, clear asdouble varnames(1) encoding(utf-8)
assert _N == 306
merge 1:1 occ1990dd_18 using `frlist', assert(master match) nogenerate
replace full_replacement = 0 if missing(full_replacement)
quietly count if full_replacement
assert r(N) == 20
quietly summarize ipums_pop_1980
local tot = r(sum)
quietly summarize ipums_pop_1980 if full_replacement
display "Fully automated occupations: 20, " %4.1f 100 * r(sum) / `tot' "% of 1980 wage earners"
tempfile occ
save `occ'
import delimited using ../data/panel/occ_group.csv, clear asdouble varnames(1) encoding(utf-8)
merge m:1 occ1990dd_18 using `frlist', assert(master match) nogenerate
replace full_replacement = 0 if missing(full_replacement)
encode mgroup, gen(mg)
tempfile grp
save `grp'

*=============================================================================*
*  Table 2: change in the variance of log wages (occupations; cells), the log mean wage, the log
*  75th-percentile wage and log employment (cells), on core and peripheral exposure
*=============================================================================*
tempname pf
tempfile t2
postfile `pf' str10 panel str24 outcome str2 spec double(b_core se_core p_core b_peri se_peri p_peri r2) ///
    long n using `t2', replace
use `occ', clear
foreach k in 1 2 3 4 {
    quietly reg change_var_lnwage inner_core_wp inner_peri_wp `C`k'' [aw = ipums_pop_1980], vce(robust)
    post `pf' ("occ_var") ("change_var_lnwage") ("C`k'") ///
        (_b[inner_core_wp]) (_se[inner_core_wp]) (2 * normal(-abs(_b[inner_core_wp] / _se[inner_core_wp]))) ///
        (_b[inner_peri_wp]) (_se[inner_peri_wp]) (2 * normal(-abs(_b[inner_peri_wp] / _se[inner_peri_wp]))) ///
        (e(r2)) (e(N))
}
use `grp', clear
foreach y in change_var_lnwage change_wage change_cell_p75 change_occ_pop {
    foreach k in 1 2 3 4 {
        quietly reg `y' inner_core_wp inner_peri_wp `C`k'' i.mg if ipums_pop_1980 > 0 ///
            [aw = ipums_pop_1980], vce(cluster occ1990dd_18)
        local df = e(df_r)
        post `pf' ("grp") ("`y'") ("C`k'") ///
            (_b[inner_core_wp]) (_se[inner_core_wp]) (2 * ttail(`df', abs(_b[inner_core_wp] / _se[inner_core_wp]))) ///
            (_b[inner_peri_wp]) (_se[inner_peri_wp]) (2 * ttail(`df', abs(_b[inner_peri_wp] / _se[inner_peri_wp]))) ///
            (e(r2)) (e(N))
    }
}
postclose `pf'

*=============================================================================*
*  Table 3: Table 2 with an indicator for fully automated occupations (fr); core and peripheral
*  exposure enter only for occupations that were not fully automated
*=============================================================================*
tempfile t3
postfile `pf' str10 panel str24 outcome str2 spec double(b_fr se_fr p_fr b_core se_core p_core ///
    b_peri se_peri p_peri) long n using `t3', replace
foreach lev in occ grp {
    use ``lev'', clear
    gen byte fr = full_replacement
    gen double core_p = (1 - fr) * inner_core_wp
    gen double peri_p = (1 - fr) * inner_peri_wp
    local ys = cond("`lev'" == "occ", "change_var_lnwage", "change_var_lnwage change_wage change_cell_p75 change_occ_pop")
    foreach y of local ys {
        foreach k in 1 2 3 4 {
            if "`lev'" == "occ" {
                quietly reg `y' fr core_p peri_p `C`k'' [aw = ipums_pop_1980], vce(robust)
            }
            else {
                quietly reg `y' fr core_p peri_p `C`k'' i.mg if ipums_pop_1980 > 0 ///
                    [aw = ipums_pop_1980], vce(cluster occ1990dd_18)
            }
            local df = e(df_r)
            local v ""
            foreach x in fr core_p peri_p {
                if "`lev'" == "occ" local p "2 * normal(-abs(_b[`x'] / _se[`x']))"
                else local p "2 * ttail(`df', abs(_b[`x'] / _se[`x']))"
                local v "`v' (_b[`x']) (_se[`x']) (`p')"
            }
            post `pf' ("`=cond("`lev'" == "occ", "occ_var", "grp")'") ("`y'") ("C`k'") `v' (e(N))
        }
    }
}
postclose `pf'

*=============================================================================*
*  Figures 13 and 14: the change in the log wage at each percentile q = 5, 10, ..., 95 of the
*  occupation's wage distribution on core and peripheral exposure, C1-C4 (Figure 13 is C1)
*=============================================================================*
tempfile qp
postfile `pf' str2 spec int percentile double(b_core se_core p_core b_peri se_peri p_peri) long n using `qp', replace
use `occ', clear
foreach s in C1 C2 C3 C4 {
    forvalues q = 5(5)95 {
        quietly reg change_lev_p`q' inner_core_wp inner_peri_wp ``s'' [aw = ipums_pop_1980], vce(robust)
        post `pf' ("`s'") (`q') ///
            (_b[inner_core_wp]) (_se[inner_core_wp]) (2 * normal(-abs(_b[inner_core_wp] / _se[inner_core_wp]))) ///
            (_b[inner_peri_wp]) (_se[inner_peri_wp]) (2 * normal(-abs(_b[inner_peri_wp] / _se[inner_peri_wp]))) ///
            (e(N))
    }
}
postclose `pf'

* The 95th minus the 5th percentile, quoted with Figure 13.
tempfile gap
postfile `pf' str2 spec double(b_core se_core p_core b_peri se_peri p_peri) long n using `gap', replace
use `occ', clear
gen double gap = change_lev_p95 - change_lev_p5
foreach s in C1 C4 {
    quietly reg gap inner_core_wp inner_peri_wp ``s'' [aw = ipums_pop_1980], vce(robust)
    post `pf' ("`s'") ///
        (_b[inner_core_wp]) (_se[inner_core_wp]) (2 * normal(-abs(_b[inner_core_wp] / _se[inner_core_wp]))) ///
        (_b[inner_peri_wp]) (_se[inner_peri_wp]) (2 * normal(-abs(_b[inner_peri_wp] / _se[inner_peri_wp]))) ///
        (e(N))
}
postclose `pf'

*=============================================================================*
*  Write the estimates and the two tables
*=============================================================================*
use `t2', clear
export delimited using output/estimates/outcomes.csv, replace
use `t3', clear
export delimited using output/estimates/outcomes_full_replacement.csv, replace
use `qp', clear
sort spec percentile
export delimited using output/estimates/wage_profiles.csv, replace
use `gap', clear
export delimited using output/estimates/wage_gap_p95_p5.csv, replace

local D = char(36)
local PANELS `""occ_var change_var_lnwage" "grp change_var_lnwage" "grp change_wage" "grp change_cell_p75" "grp change_occ_pop""'
local TITLES `""Panel A. Change in the variance of log wages, occupations" "Panel B. Change in the variance of log wages, occupation-group cells" "Panel C. Change in the log mean wage, occupation-group cells" "Panel D. Change in the log 75th-percentile wage, occupation-group cells" "Panel E. Change in log employment, occupation-group cells""'

foreach T in 2 3 {
    if `T' == 2 {
        use `t2', clear
        local terms "core peri"
        local file "output/tables/table2_outcomes.tex"
        local cap "Wage and Employment Outcomes, 1980--2019"
    }
    else {
        use `t3', clear
        local terms "fr core peri"
        local file "output/tables/table3_outcomes_full_automation.tex"
        local cap "Wage and Employment Outcomes, Controlling for Full Automation, 1980--2019"
    }
    tempfile all
    save `all'
    tempname fh
    file open `fh' using "`file'", write replace
    file write `fh' "% Table `T': `cap'. Written by main_text.do; needs booktabs." _n
    file write `fh' "\begin{tabular}{l*{4}{c}}" _n "\toprule" _n " & (1) & (2) & (3) & (4) \\" _n "\midrule" _n
    forvalues i = 1/5 {
        local p : word `i' of `PANELS'
        local title : word `i' of `TITLES'
        gettoken lev y : p
        local y = strtrim("`y'")
        if `i' > 1 file write `fh' "\addlinespace" _n
        file write `fh' "\multicolumn{5}{@{}l}{\textit{`title'}} \\" _n
        use `all', clear
        keep if panel == "`lev'" & outcome == "`y'"
        sort spec
        assert _N == 4
        foreach t of local terms {
            local lab = cond("`t'" == "fr", "Full automation", cond("`t'" == "core", "Core exposure", "Peripheral exposure"))
            local top "`lab'"
            local bot ""
            forvalues r = 1/4 {
                num `=b_`t'[`r']'
                local top "`top' & `D'`r(s)'`D'"
                num `=se_`t'[`r']'
                local bot "`bot' & (`r(s)')"
            }
            file write `fh' "`top' \\" _n "`bot' \\" _n
        }
        local row "Observations"
        forvalues r = 1/4 {
            local row "`row' & `=strtrim(string(n[`r'], "%12.0fc"))'"
        }
        file write `fh' "`row' \\" _n
    }
    file write `fh' "\midrule" _n "\textit{Covariates:} & & & & \\" _n
    file write `fh' "Sectoral demand shifter & & `D'\checkmark`D' & `D'\checkmark`D' & `D'\checkmark`D' \\" _n
    file write `fh' "Chinese import competition & & & `D'\checkmark`D' & `D'\checkmark`D' \\" _n
    file write `fh' "Manufacturing, high-skill-service shares & & & & `D'\checkmark`D' \\" _n
    file write `fh' "\bottomrule" _n "\end{tabular}" _n
    file close `fh'
}

use `t2', clear
format b_* se_* %6.3f
list panel outcome spec b_core se_core b_peri se_peri n, noobs sepby(panel outcome) abbreviate(10)
use `t3', clear
format b_* se_* %6.3f
list panel outcome spec b_fr se_fr b_core se_core b_peri se_peri n, noobs sepby(panel outcome) abbreviate(10)
use `gap', clear
format b_* se_* %6.3f
list, noobs abbreviate(10)
