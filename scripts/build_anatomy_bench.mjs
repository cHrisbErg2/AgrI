import { mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const KIT_DIR = join(homedir(), ".gemini", "config", "skills", "anatomy", "kit");
const kitImport = (file) => import(pathToFileURL(join(KIT_DIR, file)).href);
const k = await kitImport("iso-kit.mjs");
const G = await kitImport("lathe.mjs");
const { tubePieces, tubeSvg, crossingsOf } = await kitImport("tube.mjs");
const A = await kitImport("audit.mjs");

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT_JSON = join(HERE, "generated_anatomy_fragment.json");

const argv = process.argv.slice(2);
const getArg = (flag, fallback = null) => {
  const idx = argv.indexOf(flag);
  return idx >= 0 && idx + 1 < argv.length ? argv[idx + 1] : fallback;
};
const PREVIEW_DIR = getArg("--preview-dir", null);
const PREVIEW_THEME = argv.includes("--light") ? "light" : argv.includes("--dark") ? "dark" : null;

const WIDTH = 680;
const HEIGHT = 410;
const AZIMUTH = 42;
const ELEVATION = 31;
const DEG = Math.PI / 180;

// World dimensions (~1 px per world unit)
const PLATE = { x: -172, y: -84, w: 344, d: 168, r: 9 };
const PLATE_H = 12;
const FOOT_H = 6;

// Stage 01: Soil Monolith, Probe, Rain Collector & Wind Vane
const SOIL_C = [-104, -8];
const BRIDGE_Z = 46;
const GLAND_Z0 = 48.6;
const PROBE_Z0 = 52.6;
const PROBE_LEN = 12;
const PROBE_STROKE = 14;
const FUNNEL_C = [-148, -32];
const VANE_C = [-74, -50];
const VANE_TOP_Z = 71;

// Stage 02: Stewardship Lockbox, Link Module, Calibration Knobs & Vernier Dial
const LOCKBOX = { x: -40, y: -32, w: 80, d: 64, r: 4 };
const LOCKBOX_Z0 = 3.5;
const LOCKBOX_TOP = 44;
const DIAL_C = [2, -12];
const DIAL_R = 19.5;
const DIAL_Z = 52;
const DIAL_H = 11.5;
const DIAL_TOP = DIAL_Z + DIAL_H;
const KNOB_SPREAD = [-10, 20];
const KNOB_DRYNESS = [22, 20];
const LINK_TURRET = [-28, 18];

// Stage 03: Farmer-Controlled Advisor Brief Gate & Tray
const GATE = { x: 70, y: -26, w: 54, d: 44, r: 3 };
const GATE_Z0 = 4;
const GATE_TOP = 32;
const LEVER_Y = -4;
const LEVER_Z = 37;
const LEVER_REST_X = 119;
const LEVER_PULL_X = 7;
const SPRING_ANCHOR_X = 84;
const TRAY_PLAN = { x: 78, y: -10, w: 38, d: 24, r: 2 };
const TRAY_CLIP_Y = GATE.y + GATE.d; // y = 18 (front face of gate housing)
const TRAY_STROKE = 26;

const P = k.fitProjection(
  [
    ...k.boxCorners(PLATE, -PLATE_H - FOOT_H, 0),
    [FUNNEL_C[0] - 14, FUNNEL_C[1] - 14, 52],
    [VANE_C[0], VANE_C[1], VANE_TOP_Z + 8],
    [SOIL_C[0], SOIL_C[1], PROBE_Z0 + PROBE_LEN + PROBE_STROKE + 4],
    [DIAL_C[0], DIAL_C[1], DIAL_TOP + 4],
    [GATE.x + GATE.w + 10, GATE.y + GATE.d + TRAY_STROKE + 6, GATE_TOP + 18],
  ],
  WIDTH,
  HEIGHT,
  { pad: 26, headroom: 8, azimuth: AZIMUTH, elevation: ELEVATION },
);

const V = G.viewOf(P);
const at = (pt) => k.iso(pt, P);
const S = (paths, style) => k.solidSvg(paths, style);
const Ln = (d, style) => k.lineSvg(d, style);
const Dots = (pts, style) => k.dotsSvg(pts, style);
const Faded = (list, style) => k.fadedSvg(list, style);
const byDepth = (pts) => [...pts].sort((a, b) => k.depthOf([a[0], a[1], 0], P) - k.depthOf([b[0], b[1], 0], P));
const dir = (deg) => [Math.cos(deg * DEG), Math.sin(deg * DEG), 0];

const R = A.recorder(P);
const { items, nameFor } = R;
const record = R.solid;

function put(piece, ref, svg, { bias = 0, name, shapes = [], route, chunk } = {}) {
  R.put({ piece, at: ref, bias, svg, shapes, name: name ?? nameFor(`${piece}.item`), route, chunk });
}

function boxItem(piece, plan, z, h, style = {}, { extra = "", inner = "", bias = 0, bevel = 0.6, steps = 4, name, owner, ground = false } = {}) {
  const id = nameFor(name ?? `${piece}.box`);
  const paths = k.slabOf(plan, z, h, P, steps, bevel);
  const shape = record(A.slab(plan, z, h, { name: id, owner, ground }, steps));
  put(piece, [plan.x + plan.w / 2, plan.y + plan.d / 2, z + h / 2], S(paths, { tone: "mid", ...style, inner }) + extra, {
    bias,
    name: id,
    shapes: [shape],
  });
  return shape;
}

function cylItem(piece, cx, cy, r, z, h, style = {}, { extra = "", inner = "", bias = 0, bevel = 0, steps = 28, name, owner, ground = false } = {}) {
  const id = nameFor(name ?? `${piece}.cyl`);
  const paths = k.cylinder(cx, cy, r, z, h, P, steps, bevel);
  const shape = record(A.cylinder(cx, cy, r, z, h, { name: id, owner, ground }));
  put(piece, [cx, cy, z + h / 2], S(paths, { tone: "mid", ...style, inner }) + extra, {
    bias,
    name: id,
    shapes: [shape],
  });
  return shape;
}

function discItem(piece, F, s0, s1, r, style = {}, { extra = "", inner = "", bias = 0, bevel = 0, steps, name, owner } = {}) {
  const id = nameFor(name ?? `${piece}.disc`);
  const paths = G.disc(s0, s1, r, F, P, { bevel, ...(steps ? { steps } : {}) });
  const shape = record(A.disc(F, s0, s1, r, { name: id, owner }));
  put(piece, G.add3(F.o, G.mul3(F.a, (s0 + s1) / 2)), S(paths, { tone: "mid", ...style, inner }) + extra, {
    bias,
    name: id,
    shapes: [shape],
  });
  return shape;
}

function tubeItems(piece, route, r, { name, tone = "mid", bias = 0, maxLength = 22, spacing = 1.2, owner, touch, gaps = [], ends = [true, true], rims } = {}) {
  const id = nameFor(name ?? `${piece}.tube`);
  R.route(id, route, r, { owner: owner ?? id, touch, gaps, ends, rims, piece });
  tubePieces(route, r, P, { maxLength, spacing, gaps }).forEach((part, index) =>
    put(piece, part.mid, tubeSvg(part, { tone }), {
      bias,
      name: `${id}:${index}`,
      route: id,
      chunk: index,
      shapes: [A.tube(part.points, part.radii)],
    }),
  );
  return id;
}

// ============================================================================
// 0. BASE & REFERENCE FRAME (~22 parts)
// ============================================================================
const staticBase = [];
staticBase.push(`<path class="iso-halo" d="${k.haloOf(PLATE, -PLATE_H - FOOT_H, PLATE_H, P)}"/>`);
for (const [fx, fy] of byDepth(k.corners(PLATE, 24))) {
  staticBase.push(S(k.cylinder(fx, fy, 8.2, -PLATE_H - FOOT_H, 2.0, P, 28), { tone: "lo" }));
  staticBase.push(S(k.cylinder(fx, fy, 6.2, -PLATE_H - FOOT_H + 2.0, FOOT_H - 2.0, P, 28), { tone: "mid" }));
  record(A.cylinder(fx, fy, 8.2, -PLATE_H - FOOT_H, FOOT_H, { name: "bench.foot", ground: true }));
}
// Main surface plate
staticBase.push(S(k.slabOf(PLATE, -PLATE_H, PLATE_H, P, 8, 1.6), { tone: "mid" }));
record(A.slab(PLATE, -PLATE_H, PLATE_H, { name: "bench.plate", ground: true }, 8));

// Inset groove + stage bay outlines
staticBase.push(Ln(k.planOutline(k.insetPlan(PLATE, 5.5), 0, P, 8), { tone: "lo" }));
const BAY_01 = { x: -162, y: -68, w: 98, d: 120, r: 5 };
const BAY_02 = { x: -56, y: -68, w: 112, d: 120, r: 5 };
const BAY_03 = { x: 64, y: -68, w: 86, d: 120, r: 5 };
for (const bay of [BAY_01, BAY_02, BAY_03]) {
  staticBase.push(Ln(k.planOutline(bay, 0, P, 4), { tone: "faint" }));
}

// Corner screw rings + dots
const cornerScrews = k.corners(PLATE, 11);
staticBase.push(Ln(cornerScrews.map(([x, y]) => k.ring(x, y, 2.4, 0, P, 16)).join(""), { tone: "lo" }));
staticBase.push(Dots(cornerScrews.map(([x, y]) => at([x, y, 0])), { size: 0.52 }));

// 0-30 cm depth tick ruler strip along front-left edge
const STRIP = { x: -152, y: PLATE.y + PLATE.d - 15, w: 238, d: 7, r: 1 };
staticBase.push(S(k.slabOf(STRIP, 0, 0.8, P, 3), { tone: "lo", crease: "none" }));
const stripTicks = k.topTicks(STRIP.x + 6, STRIP.x + STRIP.w - 6, 4, 5, STRIP.y + 0.8, 0.8, [2.0, 3.8], P);
staticBase.push(Ln(stripTicks.minor, { tone: "lo" }), Ln(stripTicks.major, { tone: "mid" }));
staticBase.push(Dots([at([STRIP.x + 2.5, STRIP.y + 3.5, 0.8]), at([STRIP.x + STRIP.w - 2.5, STRIP.y + 3.5, 0.8])], { size: 0.45 }));

// 3-rule engraved label plate at front-right corner
const LABEL = { x: 98, y: PLATE.y + PLATE.d - 23, w: 58, d: 15, r: 1.5 };
staticBase.push(S(k.slabOf(LABEL, 0, 0.9, P, 3), { tone: "mid" }));
staticBase.push(Ln(k.planOutline(k.insetPlan(LABEL, 1.8), 0.9, P, 3), { tone: "faint" }));
staticBase.push(
  Ln(
    [0, 1, 2]
      .map((row) =>
        k.lineOnTop(
          [LABEL.x + 6, LABEL.y + 4.4 + row * 3.1],
          [LABEL.x + (row === 0 ? 44 : row === 1 ? 35 : 26), LABEL.y + 4.4 + row * 3.1],
          0.9,
          P,
        ),
      )
      .join(""),
    { tone: "lo", free: true },
  ),
);
staticBase.push(Dots([at([LABEL.x + 3.2, LABEL.y + LABEL.d / 2, 0.9]), at([LABEL.x + LABEL.w - 3.2, LABEL.y + LABEL.d / 2, 0.9])], { size: 0.45 }));

// ============================================================================
// 1. STAGE 01 — CUTAWAY PRAIRIE SOIL MONOLITH & RAIN/WIND COLLECTOR (~25 parts)
// ============================================================================
const SOIL_F = G.frameOf([SOIL_C[0], SOIL_C[1], 0], [0, 0, 1], [1, 0, 0], [0, 1, 0]);
const soilPt = (deg, r, z) => G.pointOf(SOIL_F, z, r, deg * DEG);

// Stepped base plinth + bolt circle
cylItem("soil", SOIL_C[0], SOIL_C[1], 32, 0, 4, { tone: "mid" }, {
  bevel: 0.8,
  steps: 56,
  name: "soil.base",
  extra: Dots(G.dotsOf(SOIL_F, 4, 29.8, 12, P, { all: true }), { size: 0.42, tone: "mid" }),
});

// Subsoil band (z = 4..16)
const soilSub = discItem("soil", SOIL_F, 4, 16, 28.5, { tone: "lo" }, {
  steps: 56,
  name: "soil.subsoil",
  inner: Ln(G.arcOf(SOIL_F, 10, 28.5, P), { tone: "faint" }),
});

// Root-zone horizon band (z = 16..31) with faded crumb ribs
const soilRoot = discItem("soil", SOIL_F, 16, 31, 27.6, { tone: "mid" }, {
  steps: 56,
  name: "soil.rootzone",
  extra: Faded(G.ribsOf(SOIL_F, 16, 31, 27.6, 28, P, { fade: [0.12, 0.55], seams: true }), { tone: "faint" }),
});

// Topsoil horizon band (z = 31..42)
const soilTop = discItem("soil", SOIL_F, 31, 42, 28.5, { tone: "hi" }, {
  steps: 56,
  name: "soil.topsoil",
  inner: Ln(G.arcOf(SOIL_F, 36.5, 28.5, P), { tone: "faint" }),
});

// Top rim collar (ringBand 42..46, rIn=18, rOut=30) + recessed soil core + inner arc
{
  const id = nameFor("soil.rim");
  const rimPaths = G.ringBand(42, 46, 18, 30, SOIL_F, P, { steps: 56, bevel: 0.6 });
  const rimShape = record(A.ring(SOIL_F, 42, 46, 18, 30, { name: id }));
  const rimSvg =
    S(rimPaths, { tone: "hi" }) +
    `<path class="iso-fill" d="${G.circleOf(SOIL_F, 45.6, 18, P, 40)}"/>` +
    Ln(G.arcOf(SOIL_F, 45.6, 18, P, { inward: true, least: -1 }), { tone: "lo" }) +
    Dots(G.dotsOf(SOIL_F, 46, 24.5, 10, P, { all: true }), { size: 0.42, tone: "mid" });
  put("soil", [SOIL_C[0], SOIL_C[1], 44], rimSvg, { name: id, shapes: [rimShape] });
}

// Top center spider bridge resting FLUSH on top of soil.rim (z = 46..48.6)
const bridgePlan = { x: SOIL_C[0] - 24, y: SOIL_C[1] - 4.5, w: 48, d: 9, r: 1.5 };
boxItem("soil", bridgePlan, BRIDGE_Z, GLAND_Z0 - BRIDGE_Z, { tone: "mid" }, {
  bevel: 0.4,
  steps: 3,
  name: "soil.bridge",
  extra: Dots([at([SOIL_C[0] - 20, SOIL_C[1], GLAND_Z0]), at([SOIL_C[0] + 20, SOIL_C[1], GLAND_Z0])], { size: 0.4 }),
});

// Probe gland collar on center of bridge (z = 48.6..PROBE_Z0)
cylItem("soil", SOIL_C[0], SOIL_C[1], 5.4, GLAND_Z0, PROBE_Z0 - GLAND_Z0, { tone: "mid" }, {
  bevel: 0.4,
  steps: 28,
  name: "soil.probe-gland",
  extra: Ln(G.circleOf(SOIL_F, PROBE_Z0, 3.0, P, 20), { tone: "faint" }),
});

// Sliding Moisture Probe Rod (G.rodOut + A.slide)
const PROBE_F = G.frameOf([SOIL_C[0], SOIL_C[1], PROBE_Z0], [0, 0, 1], [1, 0, 0], [0, 1, 0]);
const PROBE_ROD = G.rodOut(PROBE_F, 0, PROBE_LEN, 2.0, P, { stroke: PROBE_STROKE, steps: 24 });
const PROBE_CAP = G.disc(PROBE_LEN, PROBE_LEN + 2.8, 3.8, PROBE_F, P, { bevel: 0.4, steps: 24 });
const PROBE_REST_DZ = 7.5;
{
  const id = nameFor("soil.probe-rod");
  const rodSvg =
    `<clipPath id="agri-probe-clip"><path data-hold d="${PROBE_ROD.clip}"/></clipPath>` +
    `<g clip-path="url(#agri-probe-clip)">${S(PROBE_ROD.paths, { tone: "hi", crease: "none", lit: true })}</g>` +
    S(PROBE_CAP, { tone: "hi", lit: true }) +
    Dots([at([SOIL_C[0], SOIL_C[1], PROBE_Z0 + PROBE_LEN + 2.8])], { size: 0.45, tone: "hi" });
  const rodShape = record(A.slide(PROBE_F, 0, PROBE_LEN, 2.0, { name: id }));
  const capShape = record(A.disc(PROBE_F, PROBE_LEN, PROBE_LEN + 2.8, 3.8, { name: `${id}.cap` }));
  put("soil", [SOIL_C[0], SOIL_C[1], PROBE_Z0 + PROBE_LEN], `<g data-part="probe-rod" transform="${k.translateAlong(P, [0, 0, PROBE_REST_DZ])}">${rodSvg}</g>`, {
    bias: 0.6,
    name: id,
    shapes: [rodShape, capShape],
  });
}

// Cutaway soil-horizon sight window facing viewer (+42 deg)
{
  const winAngle = AZIMUTH * DEG;
  const winF = G.frameOf([SOIL_C[0] + 27.6 * Math.cos(winAngle), SOIL_C[1] + 27.6 * Math.sin(winAngle), 24], dir(AZIMUTH), [-Math.sin(winAngle), Math.cos(winAngle), 0], [0, 0, 1]);
  const winPoly = [[-6.5, -13], [6.5, -13], [6.5, 13], [-6.5, 13]];
  const id = nameFor("soil.window");
  const bezel = G.prismOf(winF, winPoly, 0, 2.8, P);
  const wShape = record(A.prism(winF, winPoly, 0, 2.8, { name: id, seated: true, cut: [soilSub, soilRoot, soilTop] }));
  const slot = [[-4.4, -10.5], [4.4, -10.5], [4.4, 10.5], [-4.4, 10.5]];
  const slotPts = slot.map(([u, v]) => G.add3(winF.o, G.add3(G.mul3(winF.a, 2.8), G.add3(G.mul3(winF.u, u), G.mul3(winF.v, v)))));
  const slotPath = k.pathOf(slotPts.map(at), true);
  const strataLines = [-3.5, 3.5]
    .map((v) =>
      k.segment(
        G.add3(winF.o, G.add3(G.mul3(winF.a, 2.8), G.add3(G.mul3(winF.u, -4.4), G.mul3(winF.v, v)))),
        G.add3(winF.o, G.add3(G.mul3(winF.a, 2.8), G.add3(G.mul3(winF.u, 4.4), G.mul3(winF.v, v)))),
        P,
      ),
    )
    .join("");
  put("soil", G.add3(winF.o, G.mul3(winF.a, 1.4)), S(bezel, { tone: "hi" }) + Ln(slotPath, { tone: "lo" }) + Ln(strataLines, { tone: "mid" }), {
    bias: 0.4,
    name: id,
    shapes: [wShape],
  });
}

// Rain Funnel Collector on back-left stanchion (clear of monolith rim, post split around drain collar)
const FUNNEL_F = G.frameOf([FUNNEL_C[0], FUNNEL_C[1], 0], [0, 0, 1], [1, 0, 0], [0, 1, 0]);
cylItem("soil", FUNNEL_C[0], FUNNEL_C[1], 6.4, 0, 3.5, { tone: "mid" }, { bevel: 0.4, steps: 24, name: "soil.funnel-base" });
cylItem("soil", FUNNEL_C[0], FUNNEL_C[1], 2.5, 3.5, 16.5, { tone: "mid", crease: "none" }, { steps: 20, name: "soil.funnel-post-low", inner: Ln(k.sideArc(FUNNEL_C[0], FUNNEL_C[1], 2.5, 12, P, 14), { tone: "faint" }) });
cylItem("soil", FUNNEL_C[0], FUNNEL_C[1], 3.4, 20, 4, { tone: "mid" }, { bevel: 0.3, steps: 20, name: "soil.funnel-drain-collar" });
cylItem("soil", FUNNEL_C[0], FUNNEL_C[1], 2.5, 24, 5, { tone: "mid", crease: "none" }, { steps: 20, name: "soil.funnel-post-high" });
cylItem("soil", FUNNEL_C[0], FUNNEL_C[1], 4.8, 29, 4, { tone: "mid" }, { bevel: 0.4, steps: 24, name: "soil.funnel-collar" });

// Smooth analytic funnel cone (z = 33..45, r = 4.8..11.2)
{
  const fR = (s) => 4.8 + 6.4 * Math.pow((s - 33) / 12, 0.85);
  const fSlope = (s) => (6.4 * 0.85 / 12) * Math.pow(Math.max(0.02, (s - 33) / 12), -0.15);
  const prof = Array.from({ length: 13 }, (_, i) => {
    const s = 33 + i;
    return [s, fR(s), i > 0 && i < 12 ? 1 : 0];
  });
  const id = nameFor("soil.funnel-cone");
  const paths = G.solidOf(prof, FUNNEL_F, P, { smooth: { slope: fSlope, rows: 4 } });
  const shape = record(A.solid(FUNNEL_F, prof, { name: id, radius: fR }));
  put("soil", [FUNNEL_C[0], FUNNEL_C[1], 39], S(paths, { tone: "hi", inner: Ln(G.arcOf(FUNNEL_F, 39, fR(39), P, { slope: fSlope(39) }), { tone: "faint" }) }), {
    name: id,
    shapes: [shape],
  });
}
{
  const id = nameFor("soil.funnel-lip");
  const lipPaths = G.ringBand(45, 47.4, 9.6, 11.4, FUNNEL_F, P, { steps: 36, bevel: 0.4 });
  const shape = record(A.ring(FUNNEL_F, 45, 47.4, 9.6, 11.4, { name: id }));
  put(
    "soil",
    [FUNNEL_C[0], FUNNEL_C[1], 46.2],
    S(lipPaths, { tone: "hi" }) + `<path class="iso-fill" d="${G.circleOf(FUNNEL_F, 47.2, 9.6, P, 28)}"/>` + Ln(G.arcOf(FUNNEL_F, 47.2, 9.6, P, { inward: true, least: -1 }), { tone: "lo" }),
    { name: id, shapes: [shape] },
  );
}

// Level drain sense tube from Rain Funnel post collar (z=22) to Soil Monolith (z=22, 200 deg)
{
  const mDeg = 205;
  const mDir = dir(mDeg);
  const mHostPt = soilPt(mDeg, 27.6, 22);
  const mBossF = G.frameAlong(mHostPt, mDir);
  const mStart = (ang) => {
    const c = Math.cos(ang);
    return 27.6 - Math.sqrt(Math.max(0, 27.6 ** 2 - (2.0 * c) ** 2)) - 0.1;
  };
  const mTip = G.add3(mHostPt, G.mul3(mDir, 2.8));
  const mBossId = nameFor("soil.drain-boss");
  put("soil", G.add3(mHostPt, G.mul3(mDir, 1.4)), S(G.saddleOf(mBossF, 2.0, mStart, 2.8, P), { tone: "mid" }), {
    name: mBossId,
    shapes: [record(A.disc(mBossF, -0.4, 2.8, 2.0, { name: mBossId, seated: true, cut: soilRoot }))],
  });

  // Funnel port boss on drain collar at z = 22
  const fPort = [FUNNEL_C[0] + 3.4, FUNNEL_C[1], 22];
  const fBossF = G.frameAlong(fPort, [1, 0, 0]);
  const fTip = G.add3(fPort, [2.2, 0, 0]);
  const fBossId = nameFor("soil.funnel-boss");
  put("soil", G.add3(fPort, [1.1, 0, 0]), S(G.disc(0, 2.2, 1.8, fBossF, P), { tone: "mid" }), {
    name: fBossId,
    shapes: [record(A.disc(fBossF, 0, 2.2, 1.8, { name: fBossId }))],
  });

  // Horizontal route in z = 22 plane (never doubles back or pinches)
  const drainCtrl = [
    fTip,
    [fTip[0] + 5.5, fTip[1], 22],
    [mTip[0] + mDir[0] * 6, mTip[1] + mDir[1] * 6, 22],
    mTip,
  ];
  const drainRoute = G.fillet(drainCtrl, 3.8, 10, { P, tube: 1.0 });
  tubeItems("soil", drainRoute, 1.0, { name: "soil.drain-tube", tone: "mid", maxLength: 16 });
}

// Wind-Vane Rotor Post on back-right of Soil Monolith
cylItem("soil", VANE_C[0], VANE_C[1], 6.2, 0, 3.5, { tone: "mid" }, { bevel: 0.4, steps: 24, name: "soil.vane-base" });
cylItem("soil", VANE_C[0], VANE_C[1], 2.2, 3.5, 58.5, { tone: "mid", crease: "none" }, {
  steps: 20,
  name: "soil.vane-post",
  inner: Ln([22, 42].map((z) => k.sideArc(VANE_C[0], VANE_C[1], 2.2, z, P, 14)).join(""), { tone: "faint" }),
});
cylItem("soil", VANE_C[0], VANE_C[1], 4.2, 62, 5.5, { tone: "hi" }, {
  bevel: 0.5,
  steps: 24,
  name: "soil.vane-bearing",
  extra: Ln(k.ring(VANE_C[0], VANE_C[1], 2.2, 67.5, P, 16), { tone: "lo" }),
});
// Spindle + rotating Wind Vane head
function windVaneSvg(deg) {
  const rad = deg * DEG;
  const cx = VANE_C[0];
  const cy = VANE_C[1];
  const dx = Math.cos(rad);
  const dy = Math.sin(rad);
  const nose = [cx + dx * 10, cy + dy * 10, VANE_TOP_Z];
  const tail = [cx - dx * 12, cy - dy * 12, VANE_TOP_Z];
  const finTop = [cx - dx * 12, cy - dy * 12, VANE_TOP_Z + 5.5];
  const finIn = [cx - dx * 6, cy - dy * 6, VANE_TOP_Z];
  const finInTop = [cx - dx * 6, cy - dy * 6, VANE_TOP_Z + 3.2];
  const finPoly = k.pathOf([tail, finTop, finInTop, finIn].map(at), true);
  return (
    S(k.cylinder(cx, cy, 1.4, 67.5, VANE_TOP_Z - 67.5 + 1.5, P, 16), { tone: "hi" }) +
    `<path class="iso-top" d="${finPoly}"/><path class="iso-line" data-tone="hi" d="${finPoly}"/>` +
    Ln(k.segment(nose, tail, P), { tone: "hi" }) +
    Dots([at(nose), at([cx, cy, VANE_TOP_Z + 1.5])], { size: 0.9, tone: "hi" })
  );
}
{
  const id = nameFor("soil.vane-rotor");
  const initDeg = -25;
  const vDir = dir(initDeg);
  const vSide = [-vDir[1], vDir[0], 0];
  const rotorShapes = [
    record(A.cylinder(VANE_C[0], VANE_C[1], 1.4, 67.5, 3.5, { name: id })),
    record(A.orientedBox([VANE_C[0] - vDir[0] * 1, VANE_C[1] - vDir[1] * 1, VANE_TOP_Z + 2.2], [vDir, vSide, [0, 0, 1]], [11.5, 1.2, 2.2], { name: `${id}.boom` })),
  ];
  put("soil", [VANE_C[0], VANE_C[1], VANE_TOP_Z], `<g data-part="wind-vane">${windVaneSvg(initDeg)}</g>`, {
    bias: 0.4,
    name: id,
    shapes: rotorShapes,
  });
}

// ============================================================================
// 2. STAGE 02 — ON-FARM STEWARDSHIP LOCKBOX & VERNIER DIAL (~28 parts)
// ============================================================================
// Guide rails & 4 discrete rail end stops (leaving conduit lane y = -8 clear!)
for (const ry of [-34, 24]) {
  boxItem("lockbox", { x: -49, y: ry, w: 100, d: 5, r: 1 }, 0, LOCKBOX_Z0, { tone: "mid" }, {
    bevel: 0.4,
    steps: 3,
    name: "lockbox.rail",
    extra: Dots([at([-44, ry + 2.5, LOCKBOX_Z0]), at([46, ry + 2.5, LOCKBOX_Z0])], { size: 0.4 }),
  });
  for (const sx of [-54, 51]) {
    boxItem("lockbox", { x: sx, y: ry - 1.5, w: 5, d: 8, r: 1 }, 0, 7.5, { tone: "mid" }, {
      bevel: 0.35,
      steps: 2,
      name: "lockbox.stop",
      extra: Dots([at([sx + 2.5, ry + 2.5, 7.5])], { size: 0.4 }),
    });
  }
}

// Lockbox lower chassis
const chassisPlan = k.insetPlan(LOCKBOX, -1.5);
boxItem("lockbox", chassisPlan, LOCKBOX_Z0, 8.5, { tone: "mid" }, { bevel: 0.7, steps: 4, name: "lockbox.chassis" });

// 4 corner rail bushings placed flush OUTSIDE the chassis walls (zero overlap/sink!)
for (const [bx, by] of [
  [chassisPlan.x + 6, chassisPlan.y - 5.5],
  [chassisPlan.x + chassisPlan.w - 16, chassisPlan.y - 5.5],
  [chassisPlan.x + 6, chassisPlan.y + chassisPlan.d],
  [chassisPlan.x + chassisPlan.w - 16, chassisPlan.y + chassisPlan.d],
]) {
  boxItem("lockbox", { x: bx, y: by, w: 10, d: 5.5, r: 1.2 }, LOCKBOX_Z0, 9.5, { tone: "mid" }, {
    bevel: 0.35,
    steps: 2,
    name: "lockbox.bushing",
    extra: Dots([at([bx + 5, by + 2.75, LOCKBOX_Z0 + 9.5])], { size: 0.42 }),
  });
}

// Main armored vault casing with wraparound sideSeam & edge-to-edge panel lines
const vaultZ0 = LOCKBOX_Z0 + 8.5;
const vaultH = LOCKBOX_TOP - vaultZ0;
const vaultSeam = k.sideSeam(LOCKBOX, 28, P, 5);
const vaultFrontJoint = k.segment([LOCKBOX.x + LOCKBOX.w, 0, vaultZ0], [LOCKBOX.x + LOCKBOX.w, 0, LOCKBOX_TOP], P);
const vaultSideJoint = k.segment([0, LOCKBOX.y + LOCKBOX.d, vaultZ0], [0, LOCKBOX.y + LOCKBOX.d, LOCKBOX_TOP], P);
const vaultTopInset = k.planOutline(k.insetPlan(LOCKBOX, 3.6), LOCKBOX_TOP, P, 4);
const vaultSlot = k.planOutline({ x: LOCKBOX.x + LOCKBOX.w - 10, y: LOCKBOX.y + 8, w: 3.2, d: 14, r: 1.2 }, LOCKBOX_TOP, P, 3);
const vaultDots = Dots(k.dotGrid(LOCKBOX.x + 7, LOCKBOX.y + 8, 3, 2, 4.2, LOCKBOX_TOP, P), { size: 0.5, tone: "mid", pulse: true });

boxItem("lockbox", LOCKBOX, vaultZ0, vaultH, { tone: "mid" }, {
  bevel: 1.0,
  steps: 5,
  name: "lockbox.vault",
  inner: Ln(vaultSeam, { tone: "faint" }),
  extra: Ln(vaultFrontJoint + vaultSideJoint, { tone: "faint" }) + Ln(vaultTopInset + vaultSlot, { tone: "lo" }) + vaultDots,
});

// Rural Link Status Turret + Sliding/Lit Sync Pin
cylItem("lockbox", LINK_TURRET[0], LINK_TURRET[1], 5.6, LOCKBOX_TOP, 3.6, { tone: "mid" }, { bevel: 0.4, steps: 24, name: "lockbox.link-base" });
cylItem("lockbox", LINK_TURRET[0], LINK_TURRET[1], 3.8, LOCKBOX_TOP + 3.6, 3.0, { tone: "hi" }, {
  bevel: 0.3,
  steps: 24,
  name: "lockbox.link-collar",
  extra: Ln(k.ring(LINK_TURRET[0], LINK_TURRET[1], 2.2, LOCKBOX_TOP + 6.6, P, 16), { tone: "lo" }),
});
{
  const id = nameFor("lockbox.link-pin");
  const pinPaths = k.cylinder(LINK_TURRET[0], LINK_TURRET[1], 1.9, LOCKBOX_TOP + 6.6, 4.5, P, 20, 0.3);
  const pinShape = record(A.cylinder(LINK_TURRET[0], LINK_TURRET[1], 1.9, LOCKBOX_TOP + 6.6, 4.5, { name: id }));
  put(
    "lockbox",
    [LINK_TURRET[0], LINK_TURRET[1], LOCKBOX_TOP + 9],
    `<g data-part="link-pin">${S(pinPaths, { tone: "hi" })}</g>`,
    { bias: 0.3, name: id, shapes: [pinShape] },
  );
}

// Two Knurled Calibration Thumb-Knobs (Spread & Dryness)
function knobPointer(cx, cy, deg, z) {
  const rad = deg * DEG;
  return k.lineOnTop([cx, cy], [cx + Math.cos(rad) * 5.0, cy + Math.sin(rad) * 5.0], z, P);
}
for (const [label, [kx, ky], initDeg] of [
  ["knob-spread", KNOB_SPREAD, -45],
  ["knob-dryness", KNOB_DRYNESS, 25],
]) {
  cylItem("lockbox", kx, ky, 6.6, LOCKBOX_TOP, 2.2, { tone: "mid" }, { bevel: 0.3, steps: 28, name: `lockbox.${label}-collar` });
  const zTop = LOCKBOX_TOP + 2.2 + 5.0;
  cylItem("lockbox", kx, ky, 5.4, LOCKBOX_TOP + 2.2, 5.0, { tone: "hi" }, {
    bevel: 0.4,
    steps: 32,
    name: `lockbox.${label}`,
    extra:
      Ln(k.knurl(kx, ky, 5.4, LOCKBOX_TOP + 2.2, zTop, 30, P), { tone: "lo" }) +
      Ln(k.ring(kx, ky, 5.0, zTop, P, 28), { tone: "faint" }) +
      `<path data-part="${label}" class="iso-line" data-tone="hi" d="${knobPointer(kx, ky, initDeg, zTop)}"/>` +
      Dots([at([kx, ky, zTop])], { size: 0.65, tone: "hi" }),
  });
}

// Top Radial Vernier Dial Gauge with Expanding Uncertainty Sector & Lit Needle
cylItem("lockbox", DIAL_C[0], DIAL_C[1], 21.5, LOCKBOX_TOP, DIAL_Z - LOCKBOX_TOP, { tone: "mid" }, {
  bevel: 0.7,
  steps: 56,
  name: "lockbox.dial-pedestal",
  extra: Dots(G.dotsOf(G.frameOf([DIAL_C[0], DIAL_C[1], 0], [0, 0, 1], [1, 0, 0], [0, 1, 0]), DIAL_Z, 20.0, 12, P, { all: true }), { size: 0.42, tone: "mid" }),
});

const dialTicks = k.radialTicks(DIAL_C[0], DIAL_C[1], DIAL_R - 3.0, 48, 4, DIAL_TOP, [1.4, 2.8], P);
const dialCase = cylItem("lockbox", DIAL_C[0], DIAL_C[1], DIAL_R, DIAL_Z, DIAL_H, { tone: "hi", crease: "lo" }, {
  bevel: 0.8,
  steps: 64,
  name: "lockbox.dial-case",
  inner: Ln(k.sideArc(DIAL_C[0], DIAL_C[1], DIAL_R, DIAL_TOP - 3.4, P, 40), { tone: "faint" }),
  extra:
    Ln(k.knurl(DIAL_C[0], DIAL_C[1], DIAL_R, DIAL_TOP - 3.4, DIAL_TOP, 72, P, 0.3), { tone: "lo" }) +
    Ln(k.ring(DIAL_C[0], DIAL_C[1], DIAL_R - 2.2, DIAL_TOP, P, 56), { tone: "lo" }) +
    Ln(k.ring(DIAL_C[0], DIAL_C[1], DIAL_R - 5.8, DIAL_TOP, P, 48), { tone: "faint" }) +
    Ln(dialTicks.minor, { tone: "lo" }) +
    Ln(dialTicks.major, { tone: "mid" }) +
    Ln(k.ring(DIAL_C[0], DIAL_C[1], 2.4, DIAL_TOP, P, 20), { tone: "mid" }),
});

// Side calibration crown seated cleanly on +x face of dial case (using saddleOf)
{
  const stemZ = DIAL_Z + DIAL_H / 2;
  const stemF = G.frameAlong([DIAL_C[0], DIAL_C[1], stemZ], [1, 0, 0]);
  const stemStart = (ang) => Math.sqrt(Math.max(0, DIAL_R ** 2 - (2.2 * Math.cos(ang)) ** 2)) - 0.05;
  const stemId = nameFor("lockbox.dial-stem");
  put("lockbox", [DIAL_C[0] + DIAL_R + 1.5, DIAL_C[1], stemZ], S(G.saddleOf(stemF, 2.2, stemStart, DIAL_R + 3.2, P), { tone: "mid" }), {
    name: stemId,
    shapes: [record(A.disc(stemF, DIAL_R - 0.3, DIAL_R + 3.2, 2.2, { name: stemId, seated: true, cut: dialCase }))],
  });
  discItem("lockbox", stemF, DIAL_R + 3.2, DIAL_R + 5.8, 3.4, { tone: "hi" }, {
    bevel: 0.3,
    steps: 24,
    name: "lockbox.dial-crown",
    extra: Ln(G.circleOf(stemF, DIAL_R + 5.8, 2.0, P, 16), { tone: "faint" }),
  });
}

function sectorPathAt(centerDeg, spreadDeg) {
  const [cx, cy] = DIAL_C;
  const rIn = 2.4;
  const rOut = DIAL_R - 3.2;
  const steps = 18;
  const a0 = (centerDeg - spreadDeg) * DEG;
  const a1 = (centerDeg + spreadDeg) * DEG;
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps;
    pts.push(at([cx + Math.sin(a) * rOut, cy - Math.cos(a) * rOut, DIAL_TOP + 0.1]));
  }
  for (let i = steps; i >= 0; i--) {
    const a = a0 + ((a1 - a0) * i) / steps;
    pts.push(at([cx + Math.sin(a) * rIn, cy - Math.cos(a) * rIn, DIAL_TOP + 0.1]));
  }
  return k.pathOf(pts, true);
}

function needlePathAt(deg) {
  const [cx, cy] = DIAL_C;
  const a = deg * DEG;
  return k.lineOnTop(
    [cx - Math.sin(a) * 3.4, cy + Math.cos(a) * 3.4],
    [cx + Math.sin(a) * (DIAL_R - 3.8), cy - Math.cos(a) * (DIAL_R - 3.8)],
    DIAL_TOP + 0.25,
    P,
  );
}

{
  const id = nameFor("lockbox.dial-live");
  const initDeg = -25;
  const initSpread = 22;
  const liveDialSvg =
    `<path data-part="uncertainty-sector" class="agri-sector" d="${sectorPathAt(initDeg, initSpread)}"/>` +
    `<path data-part="dial-needle" class="iso-line" data-tone="lit" data-free="start" d="${needlePathAt(initDeg)}" style="stroke-width:1.35"/>` +
    Dots([at([DIAL_C[0], DIAL_C[1], DIAL_TOP + 0.3])], { size: 0.9, tone: "hi" });
  put("lockbox", [DIAL_C[0], DIAL_C[1], DIAL_TOP + 0.5], liveDialSvg, {
    bias: 0.6,
    name: id,
    shapes: [record(A.cylinder(DIAL_C[0], DIAL_C[1], 14, DIAL_TOP, 0.5, { name: id }))],
  });
}

// ============================================================================
// CONDUIT 1: SOIL MONOLITH -> LOCKBOX (with saddle pad, clamp & flanges)
// ============================================================================
{
  const mAngle = 0; // +x toward lockbox
  const mHost = soilPt(mAngle, 27.6, 22);
  const mF = G.frameAlong(mHost, [1, 0, 0]);
  const mStart = (ang) => 27.6 - Math.sqrt(Math.max(0, 27.6 ** 2 - (3.2 * Math.cos(ang)) ** 2)) - 0.1;
  const mBossId = nameFor("soil.conduit-pad");
  put("soil", G.add3(mHost, [1.5, 0, 0]), S(G.saddleOf(mF, 3.2, mStart, 3.0, P), { tone: "mid" }), {
    name: mBossId,
    shapes: [record(A.disc(mF, -0.4, 3.0, 3.2, { name: mBossId, seated: true, cut: soilRoot }))],
  });
  const c1Start = G.add3(mHost, [3.0, 0, 0]);
  const c1End = [LOCKBOX.x, -8, 22];

  // Deck clamp post at x = -57, y = -8 (stud ends flush at bottom of clamp z = 8 - 3.2 = 4.8!)
  const clampC = [-57, -8, 8];
  const c1RouteOwner = "conduit.soil-to-lockbox";
  cylItem("conduit", -57, -8, 2.2, 0, 4.8, { tone: "mid" }, { steps: 18, name: "conduit.c1-stud", owner: c1RouteOwner });
  const c1ClampF = G.frameAlong(clampC, [1, 0, 0]);
  const c1ClampId = nameFor("conduit.c1-clamp");
  put("conduit", clampC, S(G.disc(-1.2, 1.2, 3.2, c1ClampF, P), { tone: "mid" }), {
    name: c1ClampId,
    shapes: [record(A.disc(c1ClampF, -1.2, 1.2, 3.2, { name: c1ClampId, owner: c1RouteOwner, fitting: true }))],
  });

  const c1Ctrl = [c1Start, [-66, -8, 22], [-66, -8, 8], [-48, -8, 8], [-48, -8, 22], c1End];
  const c1Route = G.fillet(c1Ctrl, 4.2, 12, { P, tube: 1.8 });
  const c1Total = G.pathLength(c1Route);
  const fThick = 1.6;
  const c1Gaps = [
    [0, fThick],
    ...crossingsOf(c1Route, clampC, [1, 0, 0], 3.5).map((s) => [s - 1.25, s + 1.25]),
    [c1Total - fThick, c1Total],
  ];
  tubeItems("conduit", c1Route, 1.8, { name: c1RouteOwner, tone: "mid", maxLength: 18, gaps: c1Gaps, rims: [2.9, 2.9] });
  discItem("conduit", G.frameAlong(c1Start, [1, 0, 0]), 0, fThick, 2.9, { tone: "hi" }, { name: "conduit.c1-flange-a", owner: c1RouteOwner });
  discItem("conduit", G.frameAlong(c1End, [1, 0, 0]), -fThick, 0, 2.9, { tone: "hi" }, { name: "conduit.c1-flange-b", owner: c1RouteOwner });
}

// ============================================================================
// 3. STAGE 03 — FARMER-CONTROLLED ADVISOR BRIEF GATE (~20 parts)
// ============================================================================
boxItem("gate", { x: GATE.x - 2, y: GATE.y - 2, w: GATE.w + 4, d: GATE.d + 4, r: 3.5 }, 0, GATE_Z0, { tone: "mid" }, {
  bevel: 0.5,
  steps: 4,
  name: "gate.plinth",
  extra: Dots(k.corners({ x: GATE.x - 2, y: GATE.y - 2, w: GATE.w + 4, d: GATE.d + 4 }, 3.5).map(([x, y]) => at([x, y, GATE_Z0])), { size: 0.4 }),
});
const gateSeam = k.sideSeam(GATE, 18, P, 4);
const gateTopInset = k.planOutline(k.insetPlan(GATE, 3.2), GATE_TOP, P, 3);
boxItem("gate", GATE, GATE_Z0, GATE_TOP - GATE_Z0, { tone: "mid" }, {
  bevel: 0.8,
  steps: 4,
  name: "gate.housing",
  inner: Ln(gateSeam, { tone: "faint" }),
  extra: Ln(gateTopInset, { tone: "lo" }) + Dots([at([GATE.x + 5, GATE.y + 5, GATE_TOP]), at([GATE.x + GATE.w - 5, GATE.y + 5, GATE_TOP])], { size: 0.42 }),
});

// Conduit 2: Lockbox -> Gate Housing with inline Gate Valve
{
  const c2Start = [LOCKBOX.x + LOCKBOX.w, -6, 22];
  const c2End = [GATE.x, -6, 22];
  const c2Route = [c2Start, c2End]; // straight horizontal leg (length = 30)
  const c2Total = G.pathLength(c2Route);
  const fThick = 1.6;
  const vCenter = c2Total / 2;
  const vHalf = 4.6;
  const c2Gaps = [
    [0, fThick],
    [vCenter - vHalf, vCenter + vHalf],
    [c2Total - fThick, c2Total],
  ];
  const c2Id = tubeItems("conduit", c2Route, 1.9, { name: "conduit.lockbox-to-gate", tone: "mid", maxLength: 16, gaps: c2Gaps, rims: [3.0, 3.0] });
  discItem("conduit", G.frameAlong(c2Start, [1, 0, 0]), 0, fThick, 3.0, { tone: "hi" }, { name: "conduit.c2-flange-a", owner: c2Id });
  discItem("conduit", G.frameAlong(c2End, [1, 0, 0]), -fThick, 0, 3.0, { tone: "hi" }, { name: "conduit.c2-flange-b", owner: c2Id });

  // Inline valve body (lathe bulge with analytic slope) + vertical neck + actuator box
  const vPos = G.pointAlong(c2Route, vCenter);
  const vF = G.frameAlong(vPos, [1, 0, 0]);
  const vCrown = 3.9;
  const vEdge = 2.8;
  const vBulge = (x) => vEdge + (vCrown - vEdge) * Math.sqrt(Math.max(0, 1 - (x / 3.2) ** 2));
  const vSlope = (x) => {
    if (Math.abs(x) >= 3.18) return 0;
    const t = Math.max(-0.995, Math.min(0.995, x / 3.2));
    return (-(vCrown - vEdge) * t) / (3.2 * Math.sqrt(1 - t * t));
  };
  const vMeridian = [
    [-vHalf, 0],
    [-vHalf, vEdge],
    ...Array.from({ length: 13 }, (_, i) => {
      const x = 3.2 * Math.sin(((i - 6) / 6) * (Math.PI / 2));
      return [x, vBulge(x), i > 0 && i < 12 ? 1 : 0];
    }),
    [vHalf, vEdge],
    [vHalf, 0],
  ];
  const vId = nameFor("conduit.valve");
  put(
    "conduit",
    vPos,
    S(G.lathe(vMeridian, vF, P, { steps: 32, smooth: { slope: vSlope, rows: 3 } }), { tone: "hi" }) +
      Dots(G.dotsOf(vF, vHalf, 2.3, 6, P, { all: true }), { size: 0.36, tone: "mid" }),
    { name: vId, shapes: [record(A.body(vF, vMeridian, { name: vId, owner: c2Id }))] },
  );
  // Valve support cradle + neck & top cap
  cylItem("conduit", vPos[0], vPos[1], 4.2, 0, 2.4, { tone: "lo" }, { bevel: 0.3, steps: 20, name: "conduit.valve-foot", owner: c2Id });
  cylItem("conduit", vPos[0], vPos[1], 2.2, 2.4, vPos[2] - vCrown - 2.4, { tone: "mid" }, { bevel: 0.3, steps: 20, name: "conduit.valve-stand", owner: c2Id });
  cylItem("conduit", vPos[0], vPos[1], 1.3, vPos[2] + vCrown - 0.2, 3.0, { tone: "mid" }, { steps: 16, name: "conduit.valve-neck", owner: c2Id });
  boxItem("conduit", { x: vPos[0] - 3.2, y: vPos[1] - 3.2, w: 6.4, d: 6.4, r: 0.9 }, vPos[2] + vCrown + 2.8, 3.8, { tone: "hi" }, {
    bevel: 0.3,
    steps: 2,
    name: "conduit.valve-cap",
    owner: c2Id,
    extra: Ln(k.planOutline({ x: vPos[0] - 2.0, y: vPos[1] - 2.0, w: 4.0, d: 4.0, r: 0.5 }, vPos[2] + vCrown + 6.6, P, 2), { tone: "faint" }),
  });
}

// Front Stewardship Lock Clasp on Stage 02 Lockbox (+y front wall)
{
  const claspPlan = { x: -8, y: LOCKBOX.y + LOCKBOX.d, w: 16, d: 2.6, r: 0.8 };
  boxItem("lockbox", claspPlan, 22, 12, { tone: "hi" }, {
    bevel: 0.3,
    steps: 2,
    name: "lockbox.clasp",
    extra: Dots([at([-4, LOCKBOX.y + LOCKBOX.d + 2.6, 28]), at([4, LOCKBOX.y + LOCKBOX.d + 2.6, 28])], { size: 0.42 }),
  });
  cylItem("lockbox", 0, LOCKBOX.y + LOCKBOX.d + 2.6 + 1.4, 1.8, 25, 6, { tone: "hi" }, { bevel: 0.25, steps: 18, name: "lockbox.clasp-pin" });
}

// Top Spring-Returned Gate Lever Mechanism
const clevisRear = { x: 76, y: LEVER_Y - 5, w: 8, d: 10, r: 1.2 };
const clevisFront = { x: 100, y: LEVER_Y - 5, w: 8, d: 10, r: 1.2 };
boxItem("gate", clevisRear, GATE_TOP, 10, { tone: "mid" }, { bevel: 0.4, steps: 2, name: "gate.clevis-rear" });
boxItem("gate", clevisFront, GATE_TOP, 10, { tone: "mid" }, { bevel: 0.4, steps: 2, name: "gate.clevis-front" });
cylItem("gate", 104, 4, 1.6, GATE_TOP, 4, { tone: "hi" }, { bevel: 0.2, steps: 16, name: "gate.index-pin" });

// Static tie bar between rear clevis (x=84) and front clevis (x=100)
{
  const guideRodF = G.frameAlong([SPRING_ANCHOR_X, LEVER_Y, LEVER_Z], [1, 0, 0]);
  discItem("gate", guideRodF, 0, 16, 1.5, { tone: "mid" }, { steps: 16, name: "gate.guide-rod" });
  // Machined spring-seat flange on +x face of clevis-front (x = 108..109.2) with coil seat ring (r=2.5)
  const seatF = G.frameAlong([108, LEVER_Y, LEVER_Z], [1, 0, 0]);
  discItem("gate", seatF, 0, 1.2, 3.3, { tone: "hi" }, {
    steps: 20,
    name: "gate.spring-seat",
    extra: Ln(G.circleOf(seatF, 1.2, 2.5, P, 20), { tone: "lo" }),
  });
}

// Dynamic Gate Lever handle + sliding rodOut neck + split return spring (x = 109.2 to handle rim)
{
  const id = nameFor("gate.lever");
  const springStart = 109.2;
  const neckF = G.frameAlong([springStart, LEVER_Y, LEVER_Z], [1, 0, 0]);
  const neckLen = LEVER_REST_X - springStart - 3.0; // 6.8 at rest, stretches to 13.8 when pulled
  const neckRod = G.rodOut(neckF, 0, neckLen, 1.4, P, { stroke: LEVER_PULL_X, steps: 16 });
  const c0 = k.coil(springStart, LEVER_REST_X - 2.8, [LEVER_Y, LEVER_Z], 2.5, 4.5, "x", P);
  const handlePaths = k.cylinder(LEVER_REST_X, LEVER_Y, 3.1, LEVER_Z - 2, 14, P, 24, 0.4);
  const handleKnurl = Ln(k.knurl(LEVER_REST_X, LEVER_Y, 3.1, LEVER_Z - 2, LEVER_Z + 12, 22, P), { tone: "lo" });
  const leverSvg =
    `<g data-part="gate-coil-back">${Ln(c0.back, { tone: "lo" })}</g>` +
    `<g data-part="gate-lever">` +
    `<clipPath id="agri-lever-clip"><path data-hold d="${neckRod.clip}"/></clipPath>` +
    `<g clip-path="url(#agri-lever-clip)">${S(neckRod.paths, { tone: "mid", crease: "none" })}</g>` +
    `<g data-part="gate-coil-front-wrap" data-hold>${Ln(c0.front, { tone: "mid" })}</g>` +
    S(handlePaths, { tone: "hi" }) +
    handleKnurl +
    `</g>`;
  const leverShapes = [
    record(A.slide(neckF, 0, neckLen, 1.4, { name: `${id}.neck` })),
    record(A.cylinder(LEVER_REST_X, LEVER_Y, 3.1, LEVER_Z - 2, 14, { name: id })),
  ];
  put("gate", [LEVER_REST_X, LEVER_Y, LEVER_Z + 4], leverSvg, {
    bias: 0.5,
    name: id,
    shapes: leverShapes,
  });
}

// Sliding 7-Day Advisor Brief Card Tray (closed by default at gate=0; slides out along +y when pulled)
{
  const clipPoly = k.boxCorners({ x: TRAY_PLAN.x - 2, y: TRAY_CLIP_Y, w: TRAY_PLAN.w + 4, d: TRAY_STROKE + 4 }, 6.8, 14.4).map(at);
  const hullPts = (() => {
    const pts = [...clipPoly].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [], hi = [];
    for (const p of pts) {
      while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop();
      lo.push(p);
    }
    for (let i = pts.length - 1; i >= 0; i--) {
      const p = pts[i];
      while (hi.length >= 2 && cross(hi[hi.length - 2], hi[hi.length - 1], p) <= 0) hi.pop();
      hi.push(p);
    }
    return k.pathOf([...lo.slice(0, -1), ...hi.slice(0, -1)], true);
  })();

  const trayBody = k.slabOf(TRAY_PLAN, 7, 5, P, 3, 0.4);
  const briefCard = k.slabOf(k.insetPlan(TRAY_PLAN, 2.4), 12, 2.2, P, 3, 0.3);
  const cardInset = k.planOutline(k.insetPlan(TRAY_PLAN, 4.4), 14.2, P, 2);
  const cardRules = [0, 1, 2]
    .map((row) =>
      k.lineOnTop(
        [TRAY_PLAN.x + 6.5, TRAY_PLAN.y + 4 + row * 3.8],
        [TRAY_PLAN.x + (row === 0 ? 31 : row === 1 ? 26 : 20), TRAY_PLAN.y + 4 + row * 3.8],
        14.2,
        P,
      ),
    )
    .join("");
  const frontLip = k.slabOf({ x: TRAY_PLAN.x + 6, y: TRAY_CLIP_Y, w: TRAY_PLAN.w - 12, d: 3.0, r: 1.0 }, 7.5, 5.5, P, 2, 0.3);

  const trayInnerSvg =
    `<clipPath id="agri-tray-clip"><path data-hold d="${hullPts}"/></clipPath>` +
    `<g clip-path="url(#agri-tray-clip)">` +
    S(trayBody, { tone: "mid" }) +
    S(briefCard, { tone: "hi", lit: true }) +
    Ln(cardInset, { tone: "faint" }) +
    Ln(cardRules, { tone: "hi", free: true }) +
    `</g>`;

  const id = nameFor("gate.brief-tray");
  put(
    "gate",
    [TRAY_PLAN.x + TRAY_PLAN.w / 2, TRAY_CLIP_Y + 4, 10],
    `<g data-part="brief-tray">${trayInnerSvg}</g>` + S(frontLip, { tone: "hi" }) + Dots([at([TRAY_PLAN.x + 11, TRAY_CLIP_Y + 1.5, 13]), at([TRAY_PLAN.x + TRAY_PLAN.w - 11, TRAY_CLIP_Y + 1.5, 13])], { size: 0.4 }),
    {
      bias: 0.4,
      name: id,
      shapes: [record(A.slab({ x: TRAY_PLAN.x + 6, y: TRAY_CLIP_Y, w: TRAY_PLAN.w - 12, d: 3.0, r: 1.0 }, 7.5, 5.5, { name: id }, 2))],
    },
  );
}

// ============================================================================
// SETTLE PAINTER'S KEYS & AUDIT
// ============================================================================
A.settle(R, P);
items.sort((a, b) => a.key - b.key);

const ARIA_LABEL =
  "Isometric mechanical illustration of the AgrI Prairie Observation and Stewardship Bench: Stage 01 shows a cutaway Saskatchewan soil monolith with topsoil and root-zone horizons, a sliding moisture probe rod, a rain collector funnel, and a wind vane. Stage 02 shows a local on-farm stewardship lockbox on rails with calibration thumb-knobs and a top radial dial gauge whose needle tracks moisture stress inside an expanding uncertainty sector. Stage 03 shows a spring-returned farmer advisor gate lever connected by a valved conduit to a 7-day advisor brief tray that extends only when pulled.";

const CAPTION =
  "Conceptual bench model: field moisture, rain, and wind observations flow locally into an on-farm lockbox that keeps full records on the farm even during rural link outages. Calibration spread widens or narrows the dial uncertainty sector, while the 7-day advisor brief tray opens only when the producer pulls the gate lever.";

const sortedSvg = items.map((it) => it.svg).join("");
const svg = k.figureSvg({
  width: WIDTH,
  height: HEIGHT,
  label: ARIA_LABEL,
  body: [staticBase.join(""), sortedSvg],
});

// Dual Light/Dark Saskatchewan CSS Custom Properties + Bench Controls Styling
const CSS = `
.iso, [data-anatomy-bench] {
  --anatomy-page: #FAFDF9;
  --anatomy-card: #FFFFFF;
  --anatomy-text: #3A5240;
  --anatomy-strong: #0D1F13;
  --anatomy-muted: #4B6352;
  --anatomy-paper: #FFFFFF;
  --anatomy-face: #F4F9F4;
  --anatomy-top: #FFFFFF;
  --anatomy-shade-0: #DCE6DD;
  --anatomy-shade-1: #E5EDE5;
  --anatomy-shade-2: #EEF4EE;
  --anatomy-shade-3: #F6FAF6;
  --anatomy-lit-top: #E6F4EA;
  --anatomy-lit-shade: #D3E9D9;
  --anatomy-hi: #142B1A;
  --anatomy-mid: #4B6A53;
  --anatomy-lo: #8FA895;
  --anatomy-faint: #C9D9CC;
  --anatomy-lit: #075E20;
  --anatomy-cal-stroke: #A87E00;
  --anatomy-cal-fill: #FDD401;
  --anatomy-halo: #2A4732;
  --anatomy-halo-opacity: 0.22;
  --anatomy-dot: #142B1A;
  --anatomy-red: #C93B3B;
  --anatomy-green: #075E20;
  --anatomy-blue: #2B59A2;
  --anatomy-weight: 0.65px;
  --anatomy-ease: cubic-bezier(0.32, 0.72, 0, 1);
  --anatomy-mono: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
}
@media (prefers-color-scheme: dark) {
  .iso:not([data-theme="light"]), [data-anatomy-bench]:not([data-theme="light"]) {
    --anatomy-page: #051209;
    --anatomy-card: #0D1F13;
    --anatomy-text: #BDD6C4;
    --anatomy-strong: #F2FAF4;
    --anatomy-muted: #8AB597;
    --anatomy-paper: #0D1F13;
    --anatomy-face: #132B1B;
    --anatomy-top: #173320;
    --anatomy-shade-0: #09180E;
    --anatomy-shade-1: #0D2013;
    --anatomy-shade-2: #112718;
    --anatomy-shade-3: #152F1D;
    --anatomy-lit-top: #1C472B;
    --anatomy-lit-shade: #153721;
    --anatomy-hi: #EAF5ED;
    --anatomy-mid: #7DB890;
    --anatomy-lo: #3E6B4C;
    --anatomy-faint: #21422B;
    --anatomy-lit: #5ED183;
    --anatomy-cal-stroke: #FDD401;
    --anatomy-cal-fill: #FDD401;
    --anatomy-halo: #020804;
    --anatomy-halo-opacity: 0.85;
    --anatomy-dot: #EAF5ED;
    --anatomy-green: #5ED183;
  }
}
.iso[data-theme="dark"], [data-anatomy-bench][data-theme="dark"] {
  --anatomy-page: #051209;
  --anatomy-card: #0D1F13;
  --anatomy-text: #BDD6C4;
  --anatomy-strong: #F2FAF4;
  --anatomy-muted: #8AB597;
  --anatomy-paper: #0D1F13;
  --anatomy-face: #132B1B;
  --anatomy-top: #173320;
  --anatomy-shade-0: #09180E;
  --anatomy-shade-1: #0D2013;
  --anatomy-shade-2: #112718;
  --anatomy-shade-3: #152F1D;
  --anatomy-lit-top: #1C472B;
  --anatomy-lit-shade: #153721;
  --anatomy-hi: #EAF5ED;
  --anatomy-mid: #7DB890;
  --anatomy-lo: #3E6B4C;
  --anatomy-faint: #21422B;
  --anatomy-lit: #5ED183;
  --anatomy-cal-stroke: #FDD401;
  --anatomy-cal-fill: #FDD401;
  --anatomy-halo: #020804;
  --anatomy-halo-opacity: 0.85;
  --anatomy-dot: #EAF5ED;
  --anatomy-green: #5ED183;
}
.iso-svg { display: block; width: 100%; height: auto; overflow: visible; }
.iso-svg path, .iso-svg circle { vector-effect: non-scaling-stroke; }
.iso-fill { fill: var(--anatomy-paper); stroke: none; }
.iso-solid[data-lit] > .iso-fill { fill: var(--anatomy-face); }
.iso-shade, .iso-top { stroke: none; }
.iso-shade[data-shade="0"] { fill: var(--anatomy-shade-0); }
.iso-shade[data-shade="1"] { fill: var(--anatomy-shade-1); }
.iso-shade[data-shade="2"] { fill: var(--anatomy-shade-2); }
.iso-shade[data-shade="3"] { fill: var(--anatomy-shade-3); }
.iso-top { fill: var(--anatomy-top); }
.iso-solid[data-lit] > .iso-top { fill: var(--anatomy-lit-top); }
.iso-solid[data-lit] > .iso-shade { fill: var(--anatomy-lit-shade); }
.iso-solid[data-lit] > .iso-edge { stroke: var(--anatomy-lit); }
.iso-halo { fill: var(--anatomy-halo); stroke: none; filter: blur(9px); opacity: var(--anatomy-halo-opacity); transform: translateY(3px); }
.iso-line { fill: none; stroke: var(--anatomy-lo); stroke-width: var(--anatomy-weight); stroke-linecap: round; stroke-linejoin: round; }
.iso-line[data-tone="hi"] { stroke: var(--anatomy-hi); }
.iso-line[data-tone="mid"] { stroke: var(--anatomy-mid); }
.iso-line[data-tone="lo"] { stroke: var(--anatomy-lo); }
.iso-line[data-tone="faint"] { stroke: var(--anatomy-faint); }
.iso-line[data-tone="lit"] { stroke: var(--anatomy-lit); }
.iso-dots circle { fill: var(--anatomy-dot); stroke: none; opacity: 0.34; }
.iso-dots[data-tone="hi"] circle { opacity: 0.85; }
.iso-dots[data-tone="mid"] circle { opacity: 0.45; }
.iso-dots[data-tone="lo"] circle { opacity: 0.22; }
.iso-dots[data-tone="faint"] circle { opacity: 0.12; }
.tb-body { fill: var(--anatomy-shade-2); stroke: none; }
.tb-shine { fill: var(--anatomy-top); stroke: none; }
.tb-shade { fill: var(--anatomy-shade-0); stroke: none; }
.agri-sector { fill: var(--anatomy-cal-fill); fill-opacity: 0.26; stroke: var(--anatomy-cal-stroke); stroke-width: 0.75px; stroke-linejoin: round; vector-effect: non-scaling-stroke; }
@keyframes iso-pulse { 0%, 100% { opacity: 0.18; } 12% { opacity: 1; } 40% { opacity: 0.18; } }
.iso-dots circle[data-pulse] { animation: iso-pulse 1800ms steps(1, end) infinite; animation-delay: var(--pulse-at, 0ms); }
.iso-figure { margin: 0; }
.iso-plate { position: relative; padding: 52px 24px; background: var(--anatomy-card); box-shadow: 0 0 0 1px var(--anatomy-faint); --anatomy-paper: var(--anatomy-card); border-radius: 0.75rem; }
.iso-plate-corners { position: absolute; inset: 16px 20px; pointer-events: none; }
.iso-plate-corner { position: absolute; color: var(--anatomy-muted); font-family: var(--anatomy-mono); font-size: 11px; line-height: 1.2; letter-spacing: 0.04em; white-space: nowrap; }
.iso-plate-corner[data-corner="fig"] { top: 0; left: 0; color: var(--anatomy-strong); font-weight: 600; }
.iso-plate-corner[data-corner="title"] { top: 0; right: 0; text-transform: uppercase; letter-spacing: 0.08em; }
.iso-plate-corner[data-corner="hint"] { bottom: 0; left: 0; text-transform: uppercase; letter-spacing: 0.08em; }
.iso-plate-corner[data-corner="readout"] { right: 0; bottom: 0; color: var(--anatomy-strong); font-variant-numeric: tabular-nums; }
.iso-stage:focus-visible { outline: 2px solid var(--anatomy-lit); outline-offset: 6px; border-radius: 0.5rem; }
[data-anatomy-bench] input[type="range"] { accent-color: var(--anatomy-lit); }
.iso-legend { display: grid; gap: 8px; margin-top: 12px; color: var(--anatomy-muted); font-size: 0.875rem; line-height: 1.55; }
.iso-keys { display: flex; flex-wrap: wrap; gap: 6px 18px; }
.iso-key { display: inline-flex; align-items: center; gap: 7px; }
.iso-swatch { width: 16px; height: 10px; flex: none; overflow: visible; }
.iso-swatch path { fill: none; stroke: var(--anatomy-hi); stroke-width: 1; vector-effect: non-scaling-stroke; stroke-linejoin: round; stroke-linecap: round; }
.iso-swatch[data-mark="raised"] path { stroke: var(--anatomy-mid); }
.iso-swatch[data-mark="lit"] path { stroke: var(--anatomy-lit); }
.iso-swatch[data-mark="cal"] path { stroke: var(--anatomy-cal-stroke); fill: var(--anatomy-cal-fill); fill-opacity: 0.35; }
.iso-swatch-crease { stroke: var(--anatomy-lo) !important; }
@media (max-width: 560px) {
  .iso-plate { padding: 48px 10px 68px; overflow: hidden; }
  .iso-plate .iso-svg { width: 112%; margin-inline-start: -6%; }
  .iso-plate-corner[data-corner="title"] { font-size: 9.5px; }
  .iso-plate-corner[data-corner="hint"] { bottom: 18px; font-size: 9.5px; }
}
@media (prefers-reduced-motion: reduce) {
  .iso-dots circle[data-pulse] { animation: none; }
}
`;

const CONTROLS_SPEC = [
  {
    id: "spread",
    controlAttr: "spread",
    type: "range",
    label: "Soil-Zone Calibration Spread",
    min: 4,
    max: 24,
    step: 1,
    defaultValue: 12,
    unit: "%",
    description: "Adjusts regional soil-zone calibration spread; widens or narrows the physical uncertainty sector on the vernier dial.",
  },
  {
    id: "dryness",
    controlAttr: "dryness",
    type: "range",
    label: "7-Day Wind/Dryness Shift",
    min: 0,
    max: 100,
    step: 1,
    defaultValue: 38,
    unit: "%",
    description: "Simulates 7-day wind and drying stress; drives the wind vane, sliding soil moisture probe, and dial stress needle.",
  },
  {
    id: "link",
    controlAttr: "link",
    type: "toggle",
    label: "Rural Link: Offline vs. Synced",
    options: [
      { value: "offline", label: "Rural Link: Offline (Local Only)" },
      { value: "synced", label: "Rural Link: Synced" },
    ],
    defaultValue: "offline",
    description: "Shows that on-farm processing and local moisture estimates stay operational during rural connectivity drops.",
  },
  {
    id: "gate",
    controlAttr: "gate",
    type: "toggle",
    label: "Pull Farmer Advisor Gate",
    defaultValue: false,
    description: "Closed by default so raw multi-season records stay in the farm lockbox; pulling slides out the 7-day advisor brief card.",
  },
];

// Self-contained vanilla ES/IIFE controllerJs (zero external kit imports, zero moat words)
const CONTROLLER_JS = `(() => {
  const P = ${JSON.stringify(P)};
  const DEG = Math.PI / 180;
  const RADIANS = Math.PI / 180;
  const UNIT = Math.sqrt(1.6);
  const cam = (() => {
    const a = P.azimuth * RADIANS;
    const e = P.elevation * RADIANS;
    return { sinA: Math.sin(a), cosA: Math.cos(a), sinE: Math.sin(e), cosE: Math.cos(e), k: P.scale * UNIT };
  })();
  const iso = ([x, y, z]) => [
    P.origin[0] + (x * cam.sinA - y * cam.cosA) * cam.k,
    P.origin[1] + ((x * cam.cosA + y * cam.sinA) * cam.sinE - z * cam.cosE) * cam.k,
  ];
  const tenth = (v) => {
    const t = (Math.round(v * 10) / 10).toFixed(1).replace(/\\.0$/, "");
    return t === "-0" ? "0" : t;
  };
  const fine = (v) => Math.round(v * 100) / 100;
  const pathOf = (pts, closed = false) =>
    pts.length ? pts.map(([x, y], i) => (i ? "L" : "M") + tenth(x) + " " + tenth(y)).join("") + (closed ? "Z" : "") : "";
  const lineOnTop = (a, b, z) => pathOf([iso([a[0], a[1], z]), iso([b[0], b[1], z])]);
  const segment = (a, b) => pathOf([iso(a), iso(b)]);
  const axisVec = ([dx, dy, dz]) => {
    const o = iso([0, 0, 0]);
    const m = iso([dx, dy, dz]);
    return [m[0] - o[0], m[1] - o[1]];
  };
  const holdStill = (el, [dx, dy]) => {
    if (!el) return;
    const txt = dx || dy ? "translate(" + (-dx) + " " + (-dy) + ")" : "";
    el.querySelectorAll("[data-hold]").forEach((n) => (txt ? n.setAttribute("transform", txt) : n.removeAttribute("transform")));
  };
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  const PROBE_STROKE = ${PROBE_STROKE};
  const VANE_C = ${JSON.stringify(VANE_C)};
  const VANE_TOP_Z = ${VANE_TOP_Z};
  const DIAL_C = ${JSON.stringify(DIAL_C)};
  const DIAL_R = ${DIAL_R};
  const DIAL_TOP = ${DIAL_TOP};
  const KNOB_SPREAD = ${JSON.stringify(KNOB_SPREAD)};
  const KNOB_DRYNESS = ${JSON.stringify(KNOB_DRYNESS)};
  const LOCKBOX_TOP = ${LOCKBOX_TOP};
  const LEVER_Y = ${LEVER_Y};
  const LEVER_Z = ${LEVER_Z};
  const LEVER_REST_X = ${LEVER_REST_X};
  const LEVER_PULL_X = ${LEVER_PULL_X};
  const TRAY_STROKE = ${TRAY_STROKE};

  function coilPaths(from, to, center, radius, turns) {
    const count = Math.max(1, Math.round(turns * 16));
    const back = [], front = [];
    let run = [], near = null;
    for (let i = 0; i <= count; i++) {
      const s = i / count;
      const a = s * turns * Math.PI * 2;
      const pt = [from + (to - from) * s, center[0] + radius * Math.cos(a), center[1] + radius * Math.sin(a)];
      const depth = (Math.cos(a) * cam.sinA) * cam.cosE + Math.sin(a) * cam.sinE;
      const facing = depth > 0;
      const fl = iso(pt);
      if (near === null) near = facing;
      if (facing !== near) {
        run.push(fl);
        (near ? front : back).push(pathOf(run));
        run = [fl];
        near = facing;
        continue;
      }
      run.push(fl);
    }
    if (run.length > 1) (near ? front : back).push(pathOf(run));
    return { back: back.join(""), front: front.join("") };
  }

  function renderLeverInner(leverEl, coilBackEl, coilFrontEl, gateShare) {
    const shiftX = LEVER_PULL_X * gateShare;
    const c = coilPaths(109.2, LEVER_REST_X - 2.8 + shiftX, [LEVER_Y, LEVER_Z], 2.5, 4.5);
    if (coilBackEl) {
      const p = coilBackEl.querySelector("path.iso-line");
      if (p) p.setAttribute("d", c.back);
    }
    if (coilFrontEl) {
      const p = coilFrontEl.querySelector("path.iso-line");
      if (p) p.setAttribute("d", c.front);
    }
    if (!leverEl) return;
    const [dx, dy] = axisVec([shiftX, 0, 0]);
    leverEl.setAttribute("transform", "translate(" + fine(dx) + " " + fine(dy) + ")");
    holdStill(leverEl, [dx, dy]);
    const solids = leverEl.querySelectorAll("g.iso-solid");
    if (solids.length >= 2) {
      if (gateShare > 0.5) solids[1].setAttribute("data-lit", "");
      else solids[1].removeAttribute("data-lit");
    }
  }

  function initRoot(root) {
    if (!root || root.dataset.anatomyInit === "1") return;
    root.dataset.anatomyInit = "1";

    const svg = root.querySelector("svg.iso-svg");
    const stage = root.querySelector(".iso-stage") || svg;
    const readoutEl = root.querySelector("[data-readout]");
    const probeEl = svg?.querySelector('[data-part="probe-rod"]');
    const vaneEl = svg?.querySelector('[data-part="wind-vane"]');
    const linkPinEl = svg?.querySelector('[data-part="link-pin"]');
    const knobSpreadEl = svg?.querySelector('[data-part="knob-spread"]');
    const knobDrynessEl = svg?.querySelector('[data-part="knob-dryness"]');
    const sectorEl = svg?.querySelector('[data-part="uncertainty-sector"]');
    const needleEl = svg?.querySelector('[data-part="dial-needle"]');
    const leverEl = svg?.querySelector('[data-part="gate-lever"]');
    const coilBackEl = svg?.querySelector('[data-part="gate-coil-back"]');
    const coilFrontEl = svg?.querySelector('[data-part="gate-coil-front-wrap"]');
    const trayEl = svg?.querySelector('[data-part="brief-tray"]');

    const spreadInput = root.querySelector('[data-anatomy-control="spread"]');
    const drynessInput = root.querySelector('[data-anatomy-control="dryness"]');
    const linkBtn = root.querySelector('[data-anatomy-control="link"]');
    const gateBtn = root.querySelector('[data-anatomy-control="gate"]');

    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    let visible = true;
    let contentHidden = false;
    let touring = !still.matches;
    let clock = 0;
    let frame = 0;
    let last = 0;
    let idleTimer = 0;

    const target = { spread: 12, dryness: 38, link: 0, gate: 0 };
    const state = { spread: 12, dryness: 38, link: 0, gate: 0, vaneDeg: -25, gateVel: 0 };

    function sectorD(centerDeg, spreadDeg) {
      const [cx, cy] = DIAL_C;
      const rIn = 2.4, rOut = DIAL_R - 3.2, steps = 18;
      const a0 = (centerDeg - spreadDeg) * DEG, a1 = (centerDeg + spreadDeg) * DEG;
      const pts = [];
      for (let i = 0; i <= steps; i++) {
        const a = a0 + ((a1 - a0) * i) / steps;
        pts.push(iso([cx + Math.sin(a) * rOut, cy - Math.cos(a) * rOut, DIAL_TOP + 0.1]));
      }
      for (let i = steps; i >= 0; i--) {
        const a = a0 + ((a1 - a0) * i) / steps;
        pts.push(iso([cx + Math.sin(a) * rIn, cy - Math.cos(a) * rIn, DIAL_TOP + 0.1]));
      }
      return pathOf(pts, true);
    }

    function needleD(deg) {
      const [cx, cy] = DIAL_C;
      const a = deg * DEG;
      return lineOnTop(
        [cx - Math.sin(a) * 3.4, cy + Math.cos(a) * 3.4],
        [cx + Math.sin(a) * (DIAL_R - 3.8), cy - Math.cos(a) * (DIAL_R - 3.8)],
        DIAL_TOP + 0.25,
      );
    }

    function updateVane(deg) {
      if (!vaneEl) return;
      const rad = deg * DEG;
      const cx = VANE_C[0], cy = VANE_C[1];
      const dx = Math.cos(rad), dy = Math.sin(rad);
      const nose = [cx + dx * 10, cy + dy * 10, VANE_TOP_Z];
      const tail = [cx - dx * 12, cy - dy * 12, VANE_TOP_Z];
      const finTop = [cx - dx * 12, cy - dy * 12, VANE_TOP_Z + 5.5];
      const finIn = [cx - dx * 6, cy - dy * 6, VANE_TOP_Z];
      const finInTop = [cx - dx * 6, cy - dy * 6, VANE_TOP_Z + 3.2];
      const finD = pathOf([tail, finTop, finInTop, finIn].map(iso), true);
      const paths = vaneEl.querySelectorAll("path");
      const dots = vaneEl.querySelectorAll("circle");
      const len = paths.length;
      if (len >= 3) {
        paths[len - 3].setAttribute("d", finD);
        paths[len - 2].setAttribute("d", finD);
        paths[len - 1].setAttribute("d", segment(nose, tail));
      }
      if (dots.length >= 1) {
        const nIso = iso(nose);
        dots[0].setAttribute("cx", tenth(nIso[0]));
        dots[0].setAttribute("cy", tenth(nIso[1]));
      }
    }

    function draw() {
      const vwc = 40 - (state.dryness / 100) * 26;
      const effectiveSpread = Math.max(2.5, state.spread - state.link * 2.5);
      const probeDz = clamp(((vwc - 14) / 26) * PROBE_STROKE, 0, PROBE_STROKE);
      if (probeEl) {
        const [dx, dy] = axisVec([0, 0, probeDz]);
        probeEl.setAttribute("transform", "translate(" + fine(dx) + " " + fine(dy) + ")");
        holdStill(probeEl, [dx, dy]);
      }

      const dialDeg = -120 + (state.dryness / 100) * 240;
      const sectorHalfDeg = (effectiveSpread / 24) * 44;
      if (sectorEl) sectorEl.setAttribute("d", sectorD(dialDeg, sectorHalfDeg));
      if (needleEl) needleEl.setAttribute("d", needleD(dialDeg));

      if (knobSpreadEl) {
        const deg = -90 + ((state.spread - 4) / 20) * 180;
        knobSpreadEl.setAttribute("d", lineOnTop(KNOB_SPREAD, [KNOB_SPREAD[0] + Math.cos(deg * DEG) * 5.0, KNOB_SPREAD[1] + Math.sin(deg * DEG) * 5.0], LOCKBOX_TOP + 7.2));
      }
      if (knobDrynessEl) {
        const deg = -90 + (state.dryness / 100) * 180;
        knobDrynessEl.setAttribute("d", lineOnTop(KNOB_DRYNESS, [KNOB_DRYNESS[0] + Math.cos(deg * DEG) * 5.0, KNOB_DRYNESS[1] + Math.sin(deg * DEG) * 5.0], LOCKBOX_TOP + 7.2));
      }

      if (linkPinEl) {
        const [lx, ly] = axisVec([0, 0, state.link * 4.5]);
        linkPinEl.setAttribute("transform", "translate(" + fine(lx) + " " + fine(ly) + ")");
        const solid = linkPinEl.querySelector(".iso-solid");
        if (solid) {
          if (state.link > 0.5) solid.setAttribute("data-lit", "");
          else solid.removeAttribute("data-lit");
        }
      }

      updateVane(state.vaneDeg);
      renderLeverInner(leverEl, coilBackEl, coilFrontEl, state.gate);
      if (trayEl) {
        const [tx, ty] = axisVec([0, TRAY_STROKE * state.gate, 0]);
        trayEl.setAttribute("transform", "translate(" + fine(tx) + " " + fine(ty) + ")");
        holdStill(trayEl, [tx, ty]);
      }

      const linkWord = state.link > 0.5 ? "synced" : "local-only";
      const gateWord = state.gate > 0.5 ? "brief open" : "locked";
      const text = vwc.toFixed(0) + "% VWC ±" + effectiveSpread.toFixed(0) + "% · " + linkWord + " · " + gateWord;
      if (readoutEl && readoutEl.textContent !== text) readoutEl.textContent = text;
    }

    function syncAriaAndControls() {
      if (spreadInput && Number(spreadInput.value) !== target.spread) spreadInput.value = String(target.spread);
      if (drynessInput && Number(drynessInput.value) !== target.dryness) drynessInput.value = String(target.dryness);
      if (linkBtn) {
        linkBtn.setAttribute("aria-pressed", target.link > 0.5 ? "true" : "false");
        const label = linkBtn.querySelector("[data-control-label]");
        if (label) label.textContent = target.link > 0.5 ? "Rural Link: Synced" : "Rural Link: Offline (Local Only)";
      }
      if (gateBtn) {
        gateBtn.setAttribute("aria-pressed", target.gate > 0.5 ? "true" : "false");
        const label = gateBtn.querySelector("[data-control-label]");
        if (label) label.textContent = target.gate > 0.5 ? "Brief Gate: Pulled (7-Day Brief Open)" : "Pull Farmer Advisor Gate";
      }
      if (stage) {
        const vwc = 40 - (target.dryness / 100) * 26;
        stage.setAttribute("aria-valuenow", String(Math.round(target.dryness)));
        stage.setAttribute(
          "aria-valuetext",
          "Estimated moisture " + vwc.toFixed(0) + " percent, uncertainty spread " + target.spread + " percent, link " + (target.link > 0.5 ? "synced" : "offline local only") + ", advisor gate " + (target.gate > 0.5 ? "open" : "closed"),
        );
      }
    }

    function tourAt(t) {
      const cycle = t % 12;
      if (cycle < 4) {
        target.dryness = 26 + 40 * (0.5 - 0.5 * Math.cos((cycle / 4) * Math.PI));
        target.spread = 10;
        target.link = 0;
        target.gate = 0;
      } else if (cycle < 8) {
        target.dryness = 66;
        target.spread = 8 + 14 * (0.5 - 0.5 * Math.cos(((cycle - 4) / 4) * Math.PI));
        target.link = cycle > 6 ? 1 : 0;
        target.gate = 0;
      } else {
        target.dryness = 54;
        target.spread = 10;
        target.link = 1;
        target.gate = cycle < 11 ? 1 : 0;
      }
    }

    function tick(now) {
      const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
      last = now;
      const calm = still.matches;

      if (touring && !calm) {
        clock += dt;
        tourAt(clock);
      }

      const follow = (cur, tgt, tau) => {
        if (calm) return tgt;
        const next = cur + (tgt - cur) * (1 - Math.exp(-dt / tau));
        return Math.abs(tgt - next) < 0.01 ? tgt : next;
      };

      state.spread = follow(state.spread, target.spread, 0.22);
      state.dryness = follow(state.dryness, target.dryness, 0.26);
      state.link = follow(state.link, target.link, 0.16);

      if (calm) {
        state.gate = target.gate;
        state.gateVel = 0;
      } else {
        const stiff = 160, damp = 18;
        for (let i = 0; i < 4; i++) {
          const acc = (target.gate - state.gate) * stiff - state.gateVel * damp;
          state.gateVel += (acc * dt) / 4;
          state.gate += (state.gateVel * dt) / 4;
        }
        if (Math.abs(target.gate - state.gate) < 0.002 && Math.abs(state.gateVel) < 0.002) {
          state.gate = target.gate;
          state.gateVel = 0;
        }
      }

      const wantVane = -30 + state.dryness * 1.4 + (touring ? Math.sin(clock * 1.5) * 14 : 0);
      state.vaneDeg = follow(state.vaneDeg, wantVane, 0.35);

      draw();

      const settled =
        !touring &&
        state.spread === target.spread &&
        state.dryness === target.dryness &&
        state.link === target.link &&
        state.gate === target.gate &&
        state.gateVel === 0 &&
        state.vaneDeg === wantVane;

      frame = visible && !contentHidden && !settled ? requestAnimationFrame(tick) : 0;
    }

    function run() {
      if (!frame && visible && !contentHidden) {
        last = 0;
        frame = requestAnimationFrame(tick);
      }
    }

    function userAct(fn) {
      touring = false;
      fn();
      syncAriaAndControls();
      if (still.matches) {
        state.spread = target.spread;
        state.dryness = target.dryness;
        state.link = target.link;
        state.gate = target.gate;
        state.gateVel = 0;
        draw();
      } else {
        run();
      }
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        if (!still.matches && visible && !contentHidden) {
          touring = true;
          clock = 0;
          run();
        }
      }, 4200);
    }

    if (spreadInput) {
      spreadInput.addEventListener("input", () => userAct(() => { target.spread = clamp(Number(spreadInput.value), 4, 24); }));
    }
    if (drynessInput) {
      drynessInput.addEventListener("input", () => userAct(() => { target.dryness = clamp(Number(drynessInput.value), 0, 100); }));
    }
    if (linkBtn) {
      linkBtn.addEventListener("click", () => userAct(() => { target.link = target.link > 0.5 ? 0 : 1; }));
    }
    if (gateBtn) {
      gateBtn.addEventListener("click", () => userAct(() => { target.gate = target.gate > 0.5 ? 0 : 1; }));
    }

    if (stage) {
      stage.addEventListener("keydown", (e) => {
        if (e.key === "ArrowRight" || e.key === "ArrowUp") {
          e.preventDefault();
          userAct(() => { target.dryness = clamp(target.dryness + (e.shiftKey ? 15 : 5), 0, 100); });
        } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
          e.preventDefault();
          userAct(() => { target.dryness = clamp(target.dryness - (e.shiftKey ? 15 : 5), 0, 100); });
        } else if (e.key === " " || e.key === "Enter") {
          e.preventDefault();
          userAct(() => { target.gate = target.gate > 0.5 ? 0 : 1; });
        } else if (e.key === "Escape") {
          e.preventDefault();
          userAct(() => { target.spread = 12; target.dryness = 38; target.link = 0; target.gate = 0; });
        }
      });
      stage.addEventListener("pointerdown", () => {
        userAct(() => { target.gate = target.gate > 0.5 ? 0 : 1; });
      });
    }

    if ("IntersectionObserver" in window) {
      new IntersectionObserver(
        (entries) => {
          visible = entries[entries.length - 1].isIntersecting;
          if (visible && !contentHidden) run();
        },
        { rootMargin: "120px 0px" },
      ).observe(root);
    }

    root.addEventListener("contentvisibilityautostatechange", (e) => {
      contentHidden = Boolean(e.skipped);
      if (!contentHidden && visible) run();
    });

    still.addEventListener("change", () => {
      if (still.matches) {
        touring = false;
        state.spread = target.spread;
        state.dryness = target.dryness;
        state.link = target.link;
        state.gate = target.gate;
        state.gateVel = 0;
        draw();
      } else {
        run();
      }
    });

    syncAriaAndControls();
    draw();
    if (!still.matches) run();
  }

  function boot() {
    document.querySelectorAll("[data-anatomy-bench]").forEach(initRoot);
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();`;

const fragment = {
  svg,
  css: CSS.trim(),
  controllerJs: CONTROLLER_JS,
  ariaLabel: ARIA_LABEL,
  caption: CAPTION,
  controlsSpec: CONTROLS_SPEC,
};

writeFileSync(OUT_JSON, JSON.stringify(fragment, null, 2), "utf8");
console.log(`wrote ${OUT_JSON} (${(JSON.stringify(fragment).length / 1024).toFixed(1)} KB, ${items.length} sorted items, ${R.solids.length} solids)`);

// Optional temp preview builder (writes ONLY into --preview-dir, never inside site/)
if (PREVIEW_DIR) {
  mkdirSync(PREVIEW_DIR, { recursive: true });
  const themes = PREVIEW_THEME ? [PREVIEW_THEME] : ["light", "dark"];
  for (const theme of themes) {
    const controlsHtml = `
      <div class="agri-controls" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px;margin-top:14px;padding:12px;border:1px solid var(--anatomy-faint);border-radius:8px;background:var(--anatomy-face);">
        <label style="display:grid;gap:4px;font-size:12px;color:var(--anatomy-strong);">
          <span>Soil-Zone Calibration Spread (4–24%)</span>
          <input type="range" data-anatomy-control="spread" min="4" max="24" step="1" value="12" />
        </label>
        <label style="display:grid;gap:4px;font-size:12px;color:var(--anatomy-strong);">
          <span>7-Day Wind/Dryness Shift (0–100%)</span>
          <input type="range" data-anatomy-control="dryness" min="0" max="100" step="1" value="38" />
        </label>
        <button type="button" data-anatomy-control="link" aria-pressed="false" style="padding:8px 12px;border-radius:6px;border:1px solid var(--anatomy-mid);background:var(--anatomy-card);color:var(--anatomy-strong);font-size:12px;cursor:pointer;">
          <span data-control-label>Rural Link: Offline (Local Only)</span>
        </button>
        <button type="button" data-anatomy-control="gate" aria-pressed="false" style="padding:8px 12px;border-radius:6px;border:1px solid var(--anatomy-lit);background:var(--anatomy-card);color:var(--anatomy-strong);font-size:12px;font-weight:600;cursor:pointer;">
          <span data-control-label>Pull Farmer Advisor Gate</span>
        </button>
      </div>
    `;
    const plate = k.plateHtml({
      fig: "Fig. 01",
      title: "AgrI · Prairie Observation & Stewardship Bench",
      hint: "Adjust sliders or pull gate",
      readout: "30% VWC ±12% · local-only · locked",
      keys: [
        { mark: "lit", label: "Active probe tip, dial needle & brief edge" },
        { mark: "cal", label: "Expanding soil-zone uncertainty sector" },
        { mark: "raised", label: "Local lockbox, conduit & gate lever" },
      ],
      caption: CAPTION,
      body: `<div class="iso-stage" tabindex="0" role="slider" aria-label="${ARIA_LABEL.replace(/"/g, "&quot;")}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="38">${svg}</div>${controlsHtml}`,
    });
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Fig. 01 — AgrI Prairie Observation &amp; Stewardship Bench</title><style>*{box-sizing:border-box}body{margin:0;background:var(--anatomy-page);color:var(--anatomy-text);font:14px/1.6 ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif}.iso-page{width:min(760px,100% - 24px);margin:32px auto 64px}${CSS}</style></head><body class="iso" data-theme="${theme}"><main class="iso-page" data-anatomy-bench data-theme="${theme}">${plate}</main><script>${CONTROLLER_JS.replace(/<\/(script)/gi, "<\\/$1")}</script></body></html>`;
    const outHtml = resolve(PREVIEW_DIR, `bench-${theme}.html`);
    writeFileSync(outHtml, html, "utf8");
    console.log(`wrote preview ${outHtml}`);
  }
}

A.auditOrExit(R, P, { cover: ["gate.brief-tray"] });
