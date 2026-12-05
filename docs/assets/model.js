// The paper's example with mobile generalists and locked-in specialists, solved numerically.
// Shared by the theory page and the home-page story, so both draw the same model.
//
// Within the job, output is a CES aggregate of components x in [0, 1] (0 = most peripheral, 1 = most
// core) with elasticity GAMMA. A worker of skill a has log productivity a*x. The technology has log
// productivity ln(psi) + b*x on the components it can reach and costs output to use. Generalists have
// the lowest skill and work in every job, so their gain pins the job's price (first-order formula).
const PAmodel = (() => {
  const GAMMA = 0.5, NX = 400, NA = 61, A0 = 1, A1 = 3, SHARE = 0.10;
  const XS = Array.from({ length: NX }, (_, i) => (i + 0.5) / NX);
  const AS = Array.from({ length: NA }, (_, i) => A0 + (A1 - A0) * i / (NA - 1));
  const TECHS = {
    core: { b: 4.0, lo: 0.25, hi: 1.0 },       // relatively best at the core; cannot do the most peripheral components
    peri: { b: 0.4, lo: 0.0, hi: 0.75 },       // relatively best at the periphery; cannot do the most core components
  };
  const e = 1 - GAMMA;
  function lambda0(a) {
    let s = 0; for (const x of XS) s += Math.exp(-e * a * x); s /= NX;
    return Math.pow(s, -1 / e);                // (∫ Z^{γ-1})^{1/(γ-1)}
  }
  // Net output with the technology: the shadow value of time Λ solving ∫ min(Λ/Z, 1/Zpa)^{1-γ} dx = 1.
  function lambdaPA(a, T, lnpsi) {
    const f = (lnL) => {
      let s = 0;
      for (const x of XS) {
        let c = lnL - a * x;                                            // log cost of doing x oneself
        if (x >= T.lo && x <= T.hi) c = Math.min(c, -(lnpsi + T.b * x)); // log cost of delegating
        s += Math.exp(e * c);
      }
      return s / NX - 1;
    };
    let lo = Math.log(lambda0(a)) - 1e-9, hi = lo + 12;
    for (let i = 0; i < 70; i++) { const mid = (lo + hi) / 2; if (f(mid) < 0) lo = mid; else hi = mid; }
    return (lo + hi) / 2;
  }
  const L0 = AS.map((a) => Math.log(lambda0(a)));                       // log pay before the technology
  // cap in (0, 1): from the capability at which the first worker adopts to the one at which all do.
  function solve(type, cap) {
    const T = TECHS[type];
    const adopt = AS.map((a, i) => (a - T.b) * (type === "core" ? T.hi : T.lo) - L0[i]);
    const first = Math.min(...adopt), all = Math.max(...adopt);
    const lnpsi = first + cap * (all - first);
    const L = AS.map((a) => lambdaPA(a, T, lnpsi));
    const Pi = L.map((v, i) => (v - L0[i] < 1e-7 ? 0 : v - L0[i]));     // productivity gain; bisection noise is zero
    const deleg = AS.map((a, i) => XS.filter((x) => x >= T.lo && x <= T.hi && lnpsi + T.b * x > a * x - L[i]));
    const dlnp = -(1 - SHARE) * Pi[0];                                  // change in the job's price
    return { T, Pi, deleg, dlnp, net: Pi.map((p) => p + dlnp) };        // net: real wage change of stayers
  }
  // The pay arrows of the home-page story and the video: the paper's estimates for earlier automation
  // (Figure 13: no controls, jobs whose core or periphery was fully exposed, relative to unexposed jobs),
  // at ten percentiles from the lowest to the highest paid, as proportional changes.
  const PAY_PCT = [5, 15, 25, 35, 45, 55, 65, 75, 85, 95];
  function estimatedPay(res) {
    const C1 = res.quantile.filter((r) => r.spec === "C1");
    const at = (p, k) => Math.exp(C1.find((r) => r.percentile === p)["b_" + k]) - 1;
    return { core: PAY_PCT.map((p) => at(p, "core")), peri: PAY_PCT.map((p) => at(p, "peri")) };
  }
  return { GAMMA, NX, NA, A0, A1, SHARE, AS, L0, solve, estimatedPay, PAY_PCT };
})();
