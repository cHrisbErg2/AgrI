import { mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const KIT_DIR = join(homedir(), ".gemini", "config", "skills", "anatomy", "kit");
const kitImport = (file) => import(pathToFileURL(join(KIT_DIR, file)).href);
const k = await kitImport("iso-kit.mjs");
const G = await kitImport("lathe.mjs");
const { tubePieces, tubeSvg } = await kitImport("tube.mjs");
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

const WIDTH = 740;
const HEIGHT = 480;
const AZIMUTH = 42;
const ELEVATION = 33;
const DEG = Math.PI / 180;

// Base diorama bench
const BENCH = { x: -185, y: -155, w: 370, d: 310, r: 10 };
const PLATE_H = 12;
const FOOT_H = 6;

// Lower half: Isometric Prairie Field Parcel
const FIELD = { x: -152, y: 8, w: 304, d: 132, r: 7 };
const FIELD_TOP = 6;

// 5 Distributed Golden-Yellow Field Acquisition Units (knolls & hollows)
const FIELD_UNITS = [
  { id: "u0", x: -96, y: 52, z: FIELD_TOP },
  { id: "u1", x: -24, y: 36, z: FIELD_TOP + 2.2 }, // knoll
  { id: "u2", x: -34, y: 94, z: FIELD_TOP },
  { id: "u3", x: 48, y: 52, z: FIELD_TOP + 2.2 }, // knoll
  { id: "u4", x: 36, y: 108, z: FIELD_TOP },
];
const UNIT_HEAD_Z = 15; // height above local ground

// Field Edge Relay Mast (far-right corner of field)
const MAST_C = [126, 26];
const MAST_RX_Z = FIELD_TOP + 42;
const MAST_TOP_Z = FIELD_TOP + 54;

// Upper-Right: Farmyard Gateway Plinth
const GW_PLINTH = { x: 86, y: -136, w: 80, d: 92, r: 5 };
const GATEWAY = { x: 100, y: -112, w: 52, d: 38, r: 3 };
const PLINTH_TOP = 5;

// Upper-Center: Operations Plinth (Local Database, Cloud Bridge, Desktop Monitor + Smartphone)
const OPS_PLINTH = { x: -46, y: -144, w: 116, d: 112, r: 5 };
const DB_BOX = { x: 24, y: -92, w: 34, d: 34, r: 3 };
const CLOUD_C = [41, -129];
const BRIDGE_PLAN = { x: 36, y: -102, w: 10, d: 10, r: 1.5 };
const BRIDGE_Z0 = 22;
const BRIDGE_SLIDE_Y = -12;

// Application Desktop Monitor + Smartphone/Tablet on front of OPS_PLINTH
const MON_BASE = { x: -36, y: -74, w: 30, d: 18, r: 2 };
const MON_CASE = { x: -40, y: -72, w: 46, d: 12, r: 2.5 };
const MON_Z0 = 13;
const MON_H = 30;
const MON_FRONT = MON_CASE.y + MON_CASE.d; // y = -60
const PHONE_DOCK = { x: 10, y: -56, w: 11, d: 10, r: 1.5 };
const PHONE_BODY = { x: 11.5, y: -54, w: 8, d: 4, r: 1.0 };

// Upper-Left: Farmer Advisor Share Gate Lever & Agronomist Review Console
const ADV_PLINTH = { x: -172, y: -124, w: 110, d: 92, r: 5 };
const GATE_BOX = { x: -102, y: -90, w: 34, d: 32, r: 3 };
const GATE_TOP = 24;
const LEVER_Y = -74;
const LEVER_Z = 29;
const LEVER_REST_X = -70;
const LEVER_PULL_X = 7;

const CONSOLE_BOX = { x: -164, y: -94, w: 46, d: 38, r: 3 };
const CONSOLE_TOP = 26;
const BRIEF_PLAN = { x: -158, y: -78, w: 34, d: 22, r: 1.8 };
const BRIEF_CLIP_Y = CONSOLE_BOX.y + CONSOLE_BOX.d; // y = -56
const BRIEF_STROKE = 20;

const P = k.fitProjection(
  [
    ...k.boxCorners(BENCH, -PLATE_H - FOOT_H, 0),
    [MAST_C[0], MAST_C[1], MAST_TOP_Z + 12],
    [CLOUD_C[0], CLOUD_C[1] - 12, 48],
    [-10, -72, MON_Z0 + MON_H + 6],
    [136, -112, 48],
  ],
  WIDTH,
  HEIGHT,
  { pad: 24, headroom: 8, azimuth: AZIMUTH, elevation: ELEVATION },
);

const at = (pt) => k.iso(pt, P);
const S = (paths, style) => k.solidSvg(paths, style);
const Ln = (d, style) => k.lineSvg(d, style);
const Dots = (pts, style) => k.dotsSvg(pts, style);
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
// 0. BASE DIORAMA BENCH & REFERENCE FRAME (~16 parts)
// ============================================================================
const staticBase = [];
staticBase.push(`<path class="iso-halo" d="${k.haloOf(BENCH, -PLATE_H - FOOT_H, PLATE_H, P)}"/>`);
for (const [fx, fy] of byDepth(k.corners(BENCH, 28))) {
  staticBase.push(S(k.cylinder(fx, fy, 9, -PLATE_H - FOOT_H, 2.0, P, 28), { tone: "lo" }));
  staticBase.push(S(k.cylinder(fx, fy, 6.8, -PLATE_H - FOOT_H + 2.0, FOOT_H - 2.0, P, 28), { tone: "mid" }));
  record(A.cylinder(fx, fy, 9, -PLATE_H - FOOT_H, FOOT_H, { name: "bench.foot", ground: true }));
}
staticBase.push(S(k.slabOf(BENCH, -PLATE_H, PLATE_H, P, 8, 1.6), { tone: "mid" }));
record(A.slab(BENCH, -PLATE_H, PLATE_H, { name: "bench.plate", ground: true }, 8));

staticBase.push(Ln(k.planOutline(k.insetPlan(BENCH, 6), 0, P, 8), { tone: "lo" }));
const benchScrews = k.corners(BENCH, 13);
staticBase.push(Ln(benchScrews.map(([x, y]) => k.ring(x, y, 2.5, 0, P, 16)).join(""), { tone: "lo" }));
staticBase.push(Dots(benchScrews.map(([x, y]) => at([x, y, 0])), { size: 0.52 }));

// Front-left scale ruler strip
const STRIP = { x: -158, y: BENCH.y + BENCH.d - 11, w: 224, d: 6, r: 1 };
staticBase.push(S(k.slabOf(STRIP, 0, 0.7, P, 3), { tone: "lo", crease: "none" }));
const stripTicks = k.topTicks(STRIP.x + 6, STRIP.x + STRIP.w - 6, 4, 5, STRIP.y + 0.7, 0.7, [1.8, 3.4], P);
staticBase.push(Ln(stripTicks.minor, { tone: "lo" }), Ln(stripTicks.major, { tone: "mid" }));
staticBase.push(Dots([at([STRIP.x + 2.5, STRIP.y + 3, 0.7]), at([STRIP.x + STRIP.w - 2.5, STRIP.y + 3, 0.7])], { size: 0.45 }));

// Front-right 3-rule engraved label plate (free: true)
const LABEL = { x: 86, y: BENCH.y + BENCH.d - 13, w: 68, d: 9, r: 1.4 };
staticBase.push(S(k.slabOf(LABEL, 0, 0.8, P, 3), { tone: "mid" }));
staticBase.push(
  Ln(
    [0, 1, 2]
      .map((row) =>
        k.lineOnTop(
          [LABEL.x + 5, LABEL.y + 2.4 + row * 2.1],
          [LABEL.x + (row === 0 ? 52 : row === 1 ? 40 : 28), LABEL.y + 2.4 + row * 2.1],
          0.8,
          P,
        ),
      )
      .join(""),
    { tone: "lo", free: true },
  ),
);
staticBase.push(Dots([at([LABEL.x + LABEL.w - 3.2, LABEL.y + LABEL.d / 2, 0.8])], { size: 0.45 }));

// ============================================================================
// 1. PRAIRIE FIELD PARCEL, SHELTERBELT TREES & 5 FIELD UNITS (~34 parts)
// ============================================================================
// Field plinth + terraced knolls + closed crop strip outlines
boxItem("field", FIELD, 0, FIELD_TOP, { tone: "mid" }, {
  bevel: 0.8,
  steps: 6,
  name: "field.parcel",
  extra: Ln(k.planOutline(k.insetPlan(FIELD, 4), FIELD_TOP, P, 5), { tone: "faint" }),
});
// Two gentle Prairie knolls under u1 and u3
boxItem("field", { x: -46, y: 20, w: 46, d: 34, r: 6 }, FIELD_TOP, 2.2, { tone: "mid" }, { bevel: 0.5, steps: 4, name: "field.knoll-west" });
boxItem("field", { x: 26, y: 36, w: 46, d: 34, r: 6 }, FIELD_TOP, 2.2, { tone: "mid" }, { bevel: 0.5, steps: 4, name: "field.knoll-east" });

// Closed crop-row strips across the field (closed outlines -> 0 floating ends)
const cropStrips = [
  { x: -126, y: 24, w: 58, d: 14, r: 2 },
  { x: -126, y: 78, w: 58, d: 14, r: 2 },
  { x: -48, y: 112, w: 56, d: 14, r: 2 },
  { x: 64, y: 92, w: 58, d: 14, r: 2 },
];
for (const strip of cropStrips) {
  put("field", [strip.x + strip.w / 2, strip.y + strip.d / 2, FIELD_TOP + 0.1], Ln(k.planOutline(strip, FIELD_TOP, P, 3), { tone: "faint" }), {
    bias: 0.1,
    name: nameFor("field.crop-strip"),
    shapes: [record(A.slab(strip, FIELD_TOP, 0.2, { name: nameFor("field.crop-strip.s") }, 3))],
  });
}

// Sculpted Saskatchewan shelterbelt trees (trunk cylinder + smooth analytic ovoid canopy)
function treeAt(x, y, z0, scale = 1.0) {
  const trunkH = 6.5 * scale;
  const canopyH = 11.5 * scale;
  const canopyR = 5.4 * scale;
  cylItem("field", x, y, 1.2 * scale, z0, trunkH, { tone: "lo" }, { steps: 14, name: "field.tree-trunk" });
  const tf = G.frameOf([x, y, z0 + trunkH], [0, 0, 1], [1, 0, 0], [0, 1, 0]);
  const rFn = (s) => {
    const t = Math.max(-1, Math.min(1, (s - canopyH * 0.45) / (canopyH * 0.55)));
    return canopyR * Math.sqrt(Math.max(1e-4, 1 - t * t));
  };
  const rSlope = (s) => {
    const t = Math.max(-0.98, Math.min(0.98, (s - canopyH * 0.45) / (canopyH * 0.55)));
    return (-canopyR * t) / (canopyH * 0.55 * Math.sqrt(1 - t * t));
  };
  const prof = Array.from({ length: 13 }, (_, i) => {
    const s = (canopyH * i) / 12;
    return [s, i === 0 || i === 12 ? 0 : rFn(s), i > 0 && i < 12 ? 1 : 0];
  });
  const id = nameFor("field.tree-crown");
  const paths = G.solidOf(prof, tf, P, { smooth: { slope: rSlope, rows: 4 }, steps: 24 });
  const shape = record(A.solid(tf, prof, { name: id, radius: rFn }));
  put("field", [x, y, z0 + trunkH + canopyH * 0.5], S(paths, { tone: "hi", lit: true }), {
    name: id,
    shapes: [shape],
  });
}

// Shelterbelt borders (kept well clear of the 5 sensor units & mesh links)
const TREES = [
  [-138, 22, FIELD_TOP, 1.0],
  [-140, 44, FIELD_TOP, 0.88],
  [-138, 108, FIELD_TOP, 1.05],
  [-120, 126, FIELD_TOP, 0.92],
  [-74, 18, FIELD_TOP, 0.95],
  [16, 18, FIELD_TOP, 0.9],
  [84, 20, FIELD_TOP, 0.98],
  [136, 62, FIELD_TOP, 0.95],
  [136, 94, FIELD_TOP, 1.05],
  [124, 122, FIELD_TOP, 0.92],
  [-6, 124, FIELD_TOP, 0.86],
];
for (const [tx, ty, tz, sc] of TREES) {
  treeAt(tx, ty, tz, sc);
}

// 5 Golden-Yellow Field Acquisition Units on Stakes
const unitTopPts = {};
for (const u of FIELD_UNITS) {
  cylItem("units", u.x, u.y, 3.0, u.z, 1.8, { tone: "mid" }, { bevel: 0.3, steps: 18, name: `units.${u.id}-base` });
  cylItem("units", u.x, u.y, 1.1, u.z + 1.8, UNIT_HEAD_Z - 5.8, { tone: "mid", crease: "none" }, { steps: 14, name: `units.${u.id}-stake` });
  const headZ = u.z + UNIT_HEAD_Z - 4.0;
  const id = nameFor(`units.${u.id}-head`);
  const paths = k.cylinder(u.x, u.y, 3.4, headZ, 4.2, P, 24, 0.4);
  const shape = record(A.cylinder(u.x, u.y, 3.4, headZ, 4.2, { name: id }));
  const topPt = [u.x, u.y, headZ + 4.2];
  unitTopPts[u.id] = topPt;
  put(
    "units",
    [u.x, u.y, headZ + 2.1],
    `<g data-part="field-unit" data-unit="${u.id}">${S(paths, { tone: "hi", className: "agri-unit" })}${Dots([at(topPt)], { size: 1.35, tone: "hi" })}</g>`,
    { bias: 0.4, name: id, shapes: [shape] },
  );
}

// Field Edge Wireless Relay Mast (far-right corner of field, split cleanly around rx-ring)
cylItem("mast", MAST_C[0], MAST_C[1], 6.4, FIELD_TOP, 3.6, { tone: "mid" }, { bevel: 0.5, steps: 24, name: "mast.base" });
cylItem("mast", MAST_C[0], MAST_C[1], 3.2, FIELD_TOP + 3.6, 4.5, { tone: "mid" }, { bevel: 0.3, steps: 20, name: "mast.collar" });
cylItem("mast", MAST_C[0], MAST_C[1], 1.8, FIELD_TOP + 8.1, MAST_RX_Z - 2 - (FIELD_TOP + 8.1), { tone: "hi", crease: "none" }, {
  steps: 18,
  name: "mast.tower-low",
  inner: Ln([22, 34].map((z) => k.sideArc(MAST_C[0], MAST_C[1], 1.8, z, P, 14)).join(""), { tone: "faint" }),
});
cylItem("mast", MAST_C[0], MAST_C[1], 3.6, MAST_RX_Z - 2, 4.0, { tone: "hi" }, {
  bevel: 0.3,
  steps: 20,
  name: "mast.rx-ring",
  extra: Ln(k.sideArc(MAST_C[0], MAST_C[1], 3.6, MAST_RX_Z, P, 16), { tone: "lo" }),
});
cylItem("mast", MAST_C[0], MAST_C[1], 1.8, MAST_RX_Z + 2, MAST_TOP_Z - (MAST_RX_Z + 2), { tone: "hi", crease: "none" }, {
  steps: 18,
  name: "mast.tower-high",
});
cylItem("mast", MAST_C[0], MAST_C[1], 2.6, MAST_TOP_Z, 3.2, { tone: "hi", lit: true }, {
  bevel: 0.3,
  steps: 18,
  name: "mast.beacon",
  extra: Dots([at([MAST_C[0], MAST_C[1], MAST_TOP_Z + 3.2])], { size: 1.0, tone: "hi" }),
});

// Wind/Dryness Vane arm mounted on top of Mast Beacon (rotates with dryness/wind!)
function mastVaneSvg(deg) {
  const rad = deg * DEG;
  const cx = MAST_C[0], cy = MAST_C[1], z = MAST_TOP_Z + 5.2;
  const dx = Math.cos(rad), dy = Math.sin(rad);
  const nose = [cx + dx * 9, cy + dy * 9, z];
  const tail = [cx - dx * 10, cy - dy * 10, z];
  const finTop = [cx - dx * 10, cy - dy * 10, z + 4.5];
  const finIn = [cx - dx * 4.5, cy - dy * 4.5, z];
  const finInTop = [cx - dx * 4.5, cy - dy * 4.5, z + 2.6];
  const finPoly = k.pathOf([tail, finTop, finInTop, finIn].map(at), true);
  return (
    S(k.cylinder(cx, cy, 0.9, MAST_TOP_Z + 3.2, 2.0, P, 12), { tone: "hi" }) +
    `<path class="iso-top" d="${finPoly}"/><path class="iso-line" data-tone="hi" d="${finPoly}"/>` +
    Ln(k.segment(nose, tail, P), { tone: "hi" }) +
    Dots([at(nose)], { size: 0.85, tone: "hi" })
  );
}
{
  const id = nameFor("mast.wind-vane");
  const initDeg = -25;
  const vDir = dir(initDeg);
  const vSide = [-vDir[1], vDir[0], 0];
  put("mast", [MAST_C[0], MAST_C[1], MAST_TOP_Z + 5], `<g data-part="wind-vane">${mastVaneSvg(initDeg)}</g>`, {
    bias: 0.4,
    name: id,
    shapes: [
      record(A.cylinder(MAST_C[0], MAST_C[1], 1.2, MAST_TOP_Z + 3.2, 2.0, { name: id })),
      record(A.orientedBox([MAST_C[0], MAST_C[1], MAST_TOP_Z + 7.2], [vDir, vSide, [0, 0, 1]], [10, 1.0, 2.0], { name: `${id}.boom` })),
    ],
  });
}

// Wireless Mesh Links between Field Units & Mast (recorded as tubes so no solid sink/cycle)
const MAST_PORT = [MAST_C[0], MAST_C[1], MAST_RX_Z];
const MESH_EDGES = [
  [unitTopPts.u0, unitTopPts.u1],
  [unitTopPts.u0, unitTopPts.u2],
  [unitTopPts.u1, unitTopPts.u2],
  [unitTopPts.u1, unitTopPts.u3],
  [unitTopPts.u2, unitTopPts.u3],
  [unitTopPts.u2, unitTopPts.u4],
  [unitTopPts.u3, unitTopPts.u4],
  [unitTopPts.u1, MAST_PORT],
  [unitTopPts.u3, MAST_PORT],
];
{
  const meshPaths = MESH_EDGES.map(([a, b]) =>
    k.wireSvg(at(a), at(b), { tone: "lit", dashed: true, flow: true, ends: "both", size: 1.3 }),
  ).join("");
  const id = nameFor("field.mesh-links");
  put("mesh", [0, 50, 26], `<g data-part="field-mesh">${meshPaths}</g>`, {
    bias: 4.0,
    name: id,
    shapes: MESH_EDGES.map(([a, b], i) => A.tube([a, b], 0.35, { name: `${id}.${i}` })),
  });
}

// ============================================================================
// 2. FARMYARD GATEWAY & LOCAL DATABASE + WIRELESS BRIDGE (~22 parts)
// ============================================================================
// Upper-Right Gateway Plinth
boxItem("gateway", GW_PLINTH, 0, PLINTH_TOP, { tone: "mid" }, {
  bevel: 0.6,
  steps: 4,
  name: "gateway.plinth",
  extra: Dots(k.corners(GW_PLINTH, 5).map(([x, y]) => at([x, y, PLINTH_TOP])), { size: 0.45 }),
});

// Gateway chassis + twin dipole antennas + LED status dotGrid
const GW_TOP = PLINTH_TOP + 18;
const gwSeam = k.sideSeam(GATEWAY, PLINTH_TOP + 9, P, 4);
const gwDots = Dots(k.dotGrid(GATEWAY.x + 10, GATEWAY.y + 24, 4, 1, 5.2, GW_TOP, P), { size: 0.65, tone: "hi", pulse: true });
boxItem("gateway", GATEWAY, PLINTH_TOP, 18, { tone: "mid" }, {
  bevel: 0.8,
  steps: 4,
  name: "gateway.box",
  inner: Ln(gwSeam, { tone: "faint" }),
  extra: Ln(k.planOutline(k.insetPlan(GATEWAY, 3.2), GW_TOP, P, 3), { tone: "lo" }) + gwDots,
});
// Twin gateway antennas
for (const [ax, ay] of [
  [GATEWAY.x + 12, GATEWAY.y + 8],
  [GATEWAY.x + GATEWAY.w - 12, GATEWAY.y + 8],
]) {
  cylItem("gateway", ax, ay, 2.4, GW_TOP, 3.0, { tone: "mid" }, { bevel: 0.3, steps: 16, name: "gateway.ant-base" });
  cylItem("gateway", ax, ay, 1.1, GW_TOP + 3.0, 16, { tone: "hi" }, { steps: 14, name: "gateway.ant-rod" });
}
// Wireless link from Mast Beacon/Port -> Gateway front antenna receiver
{
  const gwRx = [GATEWAY.x + 12, GATEWAY.y + 8, GW_TOP + 19.4];
  put(
    "mesh",
    [120, -40, 42],
    k.wireSvg(at(MAST_PORT), at(gwRx), { tone: "lit", dashed: true, flow: true, ends: "both", size: 1.4 }),
    {
      bias: 4.0,
      name: "mesh.mast-to-gateway",
      shapes: [record(A.tube([MAST_PORT, gwRx], 0.5, { name: "mesh.mast-to-gateway.s" }))],
    },
  );
}

// Upper-Center Operations Plinth
boxItem("ops", OPS_PLINTH, 0, PLINTH_TOP, { tone: "mid" }, {
  bevel: 0.6,
  steps: 4,
  name: "ops.plinth",
  extra: Dots(k.corners(OPS_PLINTH, 5).map(([x, y]) => at([x, y, PLINTH_TOP])), { size: 0.45 }),
});

// Conduit: Gateway -> Local Database (at y = -86, z = 15: cleanly on flat walls)
{
  const cStart = [GATEWAY.x, -86, 15];
  const cEnd = [DB_BOX.x + DB_BOX.w, -86, 15];
  const cRoute = [cStart, cEnd];
  const cTot = G.pathLength(cRoute);
  const fT = 1.5;
  const cId = tubeItems("conduit", cRoute, 1.7, { name: "conduit.gw-to-db", tone: "mid", maxLength: 18, gaps: [[0, fT], [cTot - fT, cTot]], rims: [2.8, 2.8] });
  discItem("conduit", G.frameAlong(cStart, [-1, 0, 0]), 0, fT, 2.8, { tone: "hi" }, { name: "conduit.gw-flange", owner: cId });
  discItem("conduit", G.frameAlong(cEnd, [-1, 0, 0]), -fT, 0, 2.8, { tone: "hi" }, { name: "conduit.db-flange", owner: cId });
}

// Local Database Server Tower
const DB_TOP = PLINTH_TOP + 34;
const dbSeam1 = k.sideSeam(DB_BOX, PLINTH_TOP + 12, P, 3);
const dbSeam2 = k.sideSeam(DB_BOX, PLINTH_TOP + 24, P, 3);
const dbSlots = [0, 1].map((i) =>
  k.planOutline({ x: DB_BOX.x + 6, y: DB_BOX.y + 6 + i * 7, w: 22, d: 3.2, r: 1.0 }, DB_TOP, P, 2),
).join("");
const dbDots = Dots(k.dotGrid(DB_BOX.x + 8, DB_BOX.y + 22, 4, 1, 5.2, DB_TOP, P), { size: 0.65, tone: "hi", pulse: true });
boxItem("ops", DB_BOX, PLINTH_TOP, 34, { tone: "mid" }, {
  bevel: 0.8,
  steps: 4,
  name: "ops.database",
  inner: Ln(dbSeam1 + dbSeam2, { tone: "faint" }),
  extra: Ln(dbSlots, { tone: "lo" }) + dbDots,
});
// Local stewardship clasp on front face of Database (+y)
boxItem("ops", { x: DB_BOX.x + 11, y: DB_BOX.y + DB_BOX.d, w: 12, d: 2.4, r: 0.7 }, PLINTH_TOP + 12, 10, { tone: "hi" }, {
  bevel: 0.25,
  steps: 2,
  name: "ops.db-clasp",
  extra: Dots([at([DB_BOX.x + 17, DB_BOX.y + DB_BOX.d + 2.4, PLINTH_TOP + 17])], { size: 0.45 }),
});

// ============================================================================
// 3. CLOUD RELAY, INTERNET BRIDGE & APPLICATION TERMINALS (~26 parts)
// ============================================================================
// Cloud Relay Pedestal + Sculpted 3-Lobe Tangent Cloud Node
cylItem("cloud", CLOUD_C[0], CLOUD_C[1], 11.5, PLINTH_TOP, 5, { tone: "mid" }, { bevel: 0.4, steps: 28, name: "cloud.pedestal" });
cylItem("cloud", CLOUD_C[0], CLOUD_C[1], 4.2, PLINTH_TOP + 5, 7.5, { tone: "mid" }, { steps: 20, name: "cloud.stem" });
{
  const cR = 7.4;
  const sR = 5.4;
  const cz = PLINTH_TOP + 12.5 + cR;
  const cMain = [CLOUD_C[0], CLOUD_C[1], cz];
  const cLeft = [CLOUD_C[0] - (cR + sR), CLOUD_C[1], cz - 1.0];
  const cRight = [CLOUD_C[0] + (cR + sR), CLOUD_C[1], cz - 1.0];
  const cloudSvg =
    `<g data-part="cloud-node">` +
    S(G.sphereOf(cRight, sR, P, { steps: 28 }), { tone: "hi" }) +
    S(G.sphereOf(cMain, cR, P, { steps: 36 }), { tone: "hi" }) +
    S(G.sphereOf(cLeft, sR, P, { steps: 28 }), { tone: "hi" }) +
    `</g>`;
  put("cloud", cMain, cloudSvg, {
    bias: 0.5,
    name: "cloud.dome",
    shapes: [
      record(A.ball(cRight, sR, { name: "cloud.r" })),
      record(A.ball(cMain, cR, { name: "cloud.m" })),
      record(A.ball(cLeft, sR, { name: "cloud.l" })),
    ],
  });
}

// Physical Internet Connectivity Bridge (retracted on bridge-a when Offline; slides -12 along -y to span to bridge-b when Synced)
boxItem("cloud", { x: 35, y: -97, w: 12, d: 5, r: 1.0 }, PLINTH_TOP, BRIDGE_Z0 - PLINTH_TOP, { tone: "mid" }, { bevel: 0.3, steps: 2, name: "cloud.bridge-a" });
boxItem("cloud", { x: 35, y: -117, w: 12, d: 5, r: 1.0 }, PLINTH_TOP, BRIDGE_Z0 - PLINTH_TOP, { tone: "mid" }, { bevel: 0.3, steps: 2, name: "cloud.bridge-b" });
{
  const id = nameFor("cloud.link-bridge");
  const bridgePaths = k.slabOf(BRIDGE_PLAN, BRIDGE_Z0, 4.2, P, 3, 0.4);
  const bridgeShape = record(A.slab(BRIDGE_PLAN, BRIDGE_Z0, 4.2, { name: id }, 3));
  put(
    "cloud",
    [41, -97, BRIDGE_Z0 + 2],
    `<g data-part="link-bridge">${S(bridgePaths, { tone: "hi" })}${Dots([at([41, -97, BRIDGE_Z0 + 4.2])], { size: 0.55, tone: "hi" })}</g>`,
    { bias: 0.6, name: id, shapes: [bridgeShape] },
  );
}

// Application Desktop Monitor (on OPS_PLINTH front-left)
boxItem("app", MON_BASE, PLINTH_TOP, 3.0, { tone: "mid" }, { bevel: 0.4, steps: 3, name: "app.mon-base" });
boxItem("app", { x: -24, y: -68, w: 10, d: 7, r: 1.2 }, PLINTH_TOP + 3.0, MON_Z0 - PLINTH_TOP - 3.0, { tone: "mid" }, { bevel: 0.3, steps: 2, name: "app.mon-stand" });
// Monitor Case + Recessed Live Screen in +y plane
const screenPlane = k.sideMatrix([0, MON_FRONT], 0, P, "left");
function monitorScreenSvg(vwcPct, spreadPct) {
  // Screen local coordinates: x in [MON_CASE.x + 4, MON_CASE.x + MON_CASE.w - 4] = [-36, 2]
  // y in [- (MON_Z0 + MON_H - 4), -(MON_Z0 + 4)] = [-39, -17]
  const sx0 = -36, sx1 = 2, sy0 = -39, sy1 = -17;
  const sw = sx1 - sx0; // 38
  const barX0 = sx0 + 3, barW = sw - 6; // 32
  const vwcShare = Math.max(0.08, Math.min(0.95, (vwcPct - 10) / 35));
  const halfBand = Math.max(1.2, Math.min(8.5, (spreadPct / 24) * 8.5));
  const barCenter = barX0 + barW * vwcShare;
  const bandX0 = Math.max(barX0, barCenter - halfBand);
  const bandX1 = Math.min(barX0 + barW, barCenter + halfBand);
  const frameD = k.pathOf([[sx0, sy0], [sx1, sy0], [sx1, sy1], [sx0, sy1]], true);
  const trackD = k.pathOf([[barX0, -27], [barX0 + barW, -27], [barX0 + barW, -23], [barX0, -23]], true);
  const bandD = k.pathOf([[bandX0, -28.5], [bandX1, -28.5], [bandX1, -21.5], [bandX0, -21.5]], true);
  const needleD = k.pathOf([[barCenter - 0.9, -29.5], [barCenter + 0.9, -29.5], [barCenter + 0.9, -20.5], [barCenter - 0.9, -20.5]], true);
  const labelTxt = `${Math.round(vwcPct)}% ±${Math.round(spreadPct)}%`;
  return (
    `<g transform="${screenPlane}">` +
    `<path class="iso-fill" d="${frameD}"/>` +
    `<path class="iso-line" data-tone="lo" d="${frameD}"/>` +
    `<path class="iso-shade" data-shade="1" d="${trackD}"/>` +
    `<path data-part="screen-band" class="agri-sector" d="${bandD}"/>` +
    `<path data-part="screen-bar" class="iso-solid" data-lit="" style="fill:var(--anatomy-lit)" d="${needleD}"/>` +
    `<text data-part="screen-readout" class="iso-face-text" data-tone="hi" x="${sx0 + 3}" y="-32.5" font-size="4.4">${labelTxt}</text>` +
    `</g>`
  );
}
boxItem("app", MON_CASE, MON_Z0, MON_H, { tone: "hi" }, {
  bevel: 0.7,
  steps: 3,
  name: "app.monitor",
  extra: monitorScreenSvg(30, 12),
});

// Application Smartphone / Tablet beside Monitor
boxItem("app", PHONE_DOCK, PLINTH_TOP, 3.0, { tone: "mid" }, { bevel: 0.3, steps: 2, name: "app.phone-dock" });
{
  const pFront = PHONE_BODY.y + PHONE_BODY.d;
  const pPlane = k.sideMatrix([0, pFront], 0, P, "left");
  const pFrame = k.pathOf([[PHONE_BODY.x + 1.4, -22], [PHONE_BODY.x + PHONE_BODY.w - 1.4, -22], [PHONE_BODY.x + PHONE_BODY.w - 1.4, -10.5], [PHONE_BODY.x + 1.4, -10.5]], true);
  boxItem("app", PHONE_BODY, PLINTH_TOP + 3.0, 16, { tone: "hi" }, {
    bevel: 0.35,
    steps: 2,
    name: "app.phone",
    extra: `<g transform="${pPlane}"><path class="iso-fill" d="${pFrame}"/><path class="iso-line" data-tone="lo" d="${pFrame}"/></g>`,
  });
}

// Conduit: Local Database -> Application Monitor (at z = 18 so flanges land cleanly on flat wall!)
{
  const cStart = [DB_BOX.x, -66, 18];
  const cEnd = [MON_CASE.x + MON_CASE.w, -66, 18];
  const cRoute = [cStart, cEnd];
  const cTot = G.pathLength(cRoute);
  const fT = 1.4;
  const cId = tubeItems("conduit", cRoute, 1.4, { name: "conduit.db-to-app", tone: "mid", maxLength: 16, gaps: [[0, fT], [cTot - fT, cTot]], rims: [2.4, 2.4] });
  discItem("conduit", G.frameAlong(cStart, [-1, 0, 0]), 0, fT, 2.4, { tone: "hi" }, { name: "conduit.db-app-flange-a", owner: cId });
  discItem("conduit", G.frameAlong(cEnd, [-1, 0, 0]), -fT, 0, 2.4, { tone: "hi" }, { name: "conduit.db-app-flange-b", owner: cId });
}

// ============================================================================
// 4. FARMER ADVISOR SHARE GATE & AGRONOMIST REVIEW CONSOLE (~22 parts)
// ============================================================================
boxItem("advisor", ADV_PLINTH, 0, PLINTH_TOP, { tone: "mid" }, {
  bevel: 0.6,
  steps: 4,
  name: "advisor.plinth",
  extra: Dots(k.corners(ADV_PLINTH, 5).map(([x, y]) => at([x, y, PLINTH_TOP])), { size: 0.45 }),
});

// Gate Housing on right side of Advisor Plinth
boxItem("advisor", GATE_BOX, PLINTH_TOP, GATE_TOP - PLINTH_TOP, { tone: "mid" }, {
  bevel: 0.6,
  steps: 3,
  name: "advisor.gate-box",
  inner: Ln(k.sideSeam(GATE_BOX, 14, P, 3), { tone: "faint" }),
  extra: Ln(k.planOutline(k.insetPlan(GATE_BOX, 2.8), GATE_TOP, P, 3), { tone: "lo" }),
});

// Conduit: OPS Monitor -> Advisor Gate Box -> Agronomist Console (straight horizontal runs)
{
  const gStart = [MON_CASE.x, -66, 18];
  const gEnd = [GATE_BOX.x + GATE_BOX.w, -66, 18];
  const gRoute = [gStart, gEnd];
  const gTot = G.pathLength(gRoute);
  const fT = 1.3;
  const gId = tubeItems("conduit", gRoute, 1.4, { name: "conduit.app-to-gate", tone: "mid", maxLength: 16, gaps: [[0, fT], [gTot - fT, gTot]], rims: [2.4, 2.4] });
  discItem("conduit", G.frameAlong(gStart, [-1, 0, 0]), 0, fT, 2.4, { tone: "hi" }, { name: "conduit.app-gate-flange-a", owner: gId });
  discItem("conduit", G.frameAlong(gEnd, [-1, 0, 0]), -fT, 0, 2.4, { tone: "hi" }, { name: "conduit.app-gate-flange-b", owner: gId });

  const aStart = [GATE_BOX.x, -74, 16];
  const aEnd = [CONSOLE_BOX.x + CONSOLE_BOX.w, -74, 16];
  const aRoute = [aStart, aEnd];
  const aTot = G.pathLength(aRoute);
  const aId = tubeItems("conduit", aRoute, 1.5, { name: "conduit.gate-to-agronomist", tone: "mid", maxLength: 14, gaps: [[0, fT], [aTot - fT, aTot]], rims: [2.5, 2.5] });
  discItem("conduit", G.frameAlong(aStart, [-1, 0, 0]), 0, fT, 2.5, { tone: "hi" }, { name: "conduit.gate-adv-flange-a", owner: aId });
  discItem("conduit", G.frameAlong(aEnd, [-1, 0, 0]), -fT, 0, 2.5, { tone: "hi" }, { name: "conduit.gate-adv-flange-b", owner: aId });
}

// Spring-Returned Advisor Share Gate Lever on top of GATE_BOX
boxItem("advisor", { x: -98, y: LEVER_Y - 4.5, w: 7, d: 9, r: 1.0 }, GATE_TOP, 9, { tone: "mid" }, { bevel: 0.3, steps: 2, name: "advisor.clevis-rear" });
boxItem("advisor", { x: -83, y: LEVER_Y - 4.5, w: 6, d: 9, r: 1.0 }, GATE_TOP, 9, { tone: "mid" }, { bevel: 0.3, steps: 2, name: "advisor.clevis-front" });
{
  const tieF = G.frameAlong([-91, LEVER_Y, LEVER_Z], [1, 0, 0]);
  discItem("advisor", tieF, 0, 8, 1.3, { tone: "mid" }, { steps: 14, name: "advisor.tie-bar" });
  const seatF = G.frameAlong([-77, LEVER_Y, LEVER_Z], [1, 0, 0]);
  discItem("advisor", seatF, 0, 1.0, 3.0, { tone: "hi" }, {
    steps: 18,
    name: "advisor.spring-seat",
    extra: Ln(G.circleOf(seatF, 1.0, 2.3, P, 18), { tone: "lo" }),
  });
}
{
  const id = nameFor("advisor.lever");
  const springStart = -76.0;
  const neckF = G.frameAlong([springStart, LEVER_Y, LEVER_Z], [1, 0, 0]);
  const neckLen = LEVER_REST_X - springStart - 2.8;
  const neckRod = G.rodOut(neckF, 0, neckLen, 1.3, P, { stroke: LEVER_PULL_X, steps: 16 });
  const c0 = k.coil(springStart, LEVER_REST_X - 2.6, [LEVER_Y, LEVER_Z], 2.3, 4.0, "x", P);
  const handlePaths = k.cylinder(LEVER_REST_X, LEVER_Y, 2.8, LEVER_Z - 2, 12, P, 22, 0.35);
  const handleKnurl = Ln(k.knurl(LEVER_REST_X, LEVER_Y, 2.8, LEVER_Z - 2, LEVER_Z + 10, 20, P), { tone: "lo" });
  const leverSvg =
    `<g data-part="gate-coil-back">${Ln(c0.back, { tone: "lo" })}</g>` +
    `<g data-part="gate-lever">` +
    `<clipPath id="agri-gate-clip"><path data-hold d="${neckRod.clip}"/></clipPath>` +
    `<g clip-path="url(#agri-gate-clip)">${S(neckRod.paths, { tone: "mid", crease: "none" })}</g>` +
    `<g data-part="gate-coil-front-wrap" data-hold>${Ln(c0.front, { tone: "mid" })}</g>` +
    S(handlePaths, { tone: "hi" }) +
    handleKnurl +
    `</g>`;
  put("advisor", [LEVER_REST_X, LEVER_Y, LEVER_Z + 3], leverSvg, {
    bias: 0.5,
    name: id,
    shapes: [
      record(A.slide(neckF, 0, neckLen, 1.3, { name: `${id}.neck` })),
      record(A.cylinder(LEVER_REST_X, LEVER_Y, 2.8, LEVER_Z - 2, 12, { name: id })),
    ],
  });
}

// Agronomist Review Console + Sliding 7-Day Advisor Brief Card Tray
boxItem("advisor", CONSOLE_BOX, PLINTH_TOP, CONSOLE_TOP - PLINTH_TOP, { tone: "mid" }, {
  bevel: 0.7,
  steps: 4,
  name: "advisor.console",
  inner: Ln(k.sideSeam(CONSOLE_BOX, 15, P, 4), { tone: "faint" }),
  extra: Ln(k.planOutline(k.insetPlan(CONSOLE_BOX, 3), CONSOLE_TOP, P, 3), { tone: "lo" }) + Dots([at([CONSOLE_BOX.x + 6, CONSOLE_BOX.y + 6, CONSOLE_TOP]), at([CONSOLE_BOX.x + CONSOLE_BOX.w - 6, CONSOLE_BOX.y + 6, CONSOLE_TOP])], { size: 0.42 }),
});
{
  const clipPoly = k.boxCorners({ x: BRIEF_PLAN.x - 2, y: BRIEF_CLIP_Y, w: BRIEF_PLAN.w + 4, d: BRIEF_STROKE + 4 }, 6.8, 14.0).map(at);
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
  const trayBody = k.slabOf(BRIEF_PLAN, 7, 4.5, P, 3, 0.35);
  const briefCard = k.slabOf(k.insetPlan(BRIEF_PLAN, 2.2), 11.5, 2.0, P, 3, 0.25);
  const cardInset = k.planOutline(k.insetPlan(BRIEF_PLAN, 4.0), 13.5, P, 2);
  const cardRules = [0, 1, 2]
    .map((row) =>
      k.lineOnTop(
        [BRIEF_PLAN.x + 6, BRIEF_PLAN.y + 4 + row * 3.5],
        [BRIEF_PLAN.x + (row === 0 ? 27 : row === 1 ? 22 : 17), BRIEF_PLAN.y + 4 + row * 3.5],
        13.5,
        P,
      ),
    )
    .join("");
  const frontLip = k.slabOf({ x: BRIEF_PLAN.x + 5, y: BRIEF_CLIP_Y, w: BRIEF_PLAN.w - 10, d: 2.8, r: 0.9 }, 7.5, 5.2, P, 2, 0.3);

  const trayInnerSvg =
    `<clipPath id="agri-tray-clip"><path data-hold d="${hullPts}"/></clipPath>` +
    `<g clip-path="url(#agri-tray-clip)">` +
    S(trayBody, { tone: "mid" }) +
    S(briefCard, { tone: "hi", lit: true }) +
    Ln(cardInset, { tone: "faint" }) +
    Ln(cardRules, { tone: "hi", free: true }) +
    `</g>`;

  const id = nameFor("advisor.brief-tray");
  put(
    "advisor",
    [BRIEF_PLAN.x + BRIEF_PLAN.w / 2, BRIEF_CLIP_Y + 4, 10],
    `<g data-part="brief-tray">${trayInnerSvg}</g>` + S(frontLip, { tone: "hi" }) + Dots([at([BRIEF_PLAN.x + 9, BRIEF_CLIP_Y + 1.4, 12.7]), at([BRIEF_PLAN.x + BRIEF_PLAN.w - 9, BRIEF_CLIP_Y + 1.4, 12.7])], { size: 0.4 }),
    {
      bias: 0.4,
      name: id,
      shapes: [record(A.slab({ x: BRIEF_PLAN.x + 5, y: BRIEF_CLIP_Y, w: BRIEF_PLAN.w - 10, d: 2.8, r: 0.9 }, 7.5, 5.2, { name: id }, 2))],
    },
  );
}

// ============================================================================
// SETTLE PAINTER'S KEYS & AUDIT
// ============================================================================
A.settle(R, P);
items.sort((a, b) => a.key - b.key);

const ARIA_LABEL =
  "Isometric architectural ecosystem of AgrI from Prairie field to farmer decision tools: in the foreground, a Prairie field parcel with shelterbelts holds five distributed golden field acquisition units linked wirelessly to a corner relay mast. Behind the field sit a farmyard gateway, a local on-farm database, an optional internet bridge to a cloud node, desktop and mobile application screens displaying moisture and uncertainty spread, and a farmer-controlled advisor share gate lever that releases a 7-day brief to an agronomist console only when pulled.";

const CAPTION =
  "End-to-end Prairie field ecosystem: distributed in-field units relay soil and microclimate observations through a field-edge mast into an on-farm gateway and local database. Local processing and application screens keep running when the rural internet bridge is offline, calibration spread adjusts the uncertainty band, and the 7-day advisor brief leaves the farm only when the grower pulls the share gate.";

const sortedSvg = items.map((it) => it.svg).join("");
const svg = k.figureSvg({
  width: WIDTH,
  height: HEIGHT,
  label: ARIA_LABEL,
  body: [staticBase.join(""), sortedSvg],
});

// Dual Light/Dark Saskatchewan CSS Custom Properties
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
.agri-unit > .iso-top { fill: var(--anatomy-cal-fill); }
.agri-unit > .iso-shade { fill: var(--anatomy-cal-fill); fill-opacity: 0.48; }
.agri-unit > .iso-edge { stroke: var(--anatomy-cal-stroke); }
.iso-halo { fill: var(--anatomy-halo); stroke: none; filter: blur(9px); opacity: var(--anatomy-halo-opacity); transform: translateY(3px); }
.iso-line { fill: none; stroke: var(--anatomy-lo); stroke-width: var(--anatomy-weight); stroke-linecap: round; stroke-linejoin: round; }
.iso-line[data-tone="hi"] { stroke: var(--anatomy-hi); }
.iso-line[data-tone="mid"] { stroke: var(--anatomy-mid); }
.iso-line[data-tone="lo"] { stroke: var(--anatomy-lo); }
.iso-line[data-tone="faint"] { stroke: var(--anatomy-faint); }
.iso-line[data-tone="lit"] { stroke: var(--anatomy-lit); }
.iso-line[data-dashed] { stroke-dasharray: 3 3; }
.iso-line[data-flow] { stroke-dasharray: 2 5; }
.iso-wire-end { fill: var(--anatomy-paper); stroke: var(--anatomy-lo); stroke-width: var(--anatomy-weight); }
.iso-wire[data-tone="lit"] .iso-wire-end { stroke: var(--anatomy-lit); }
.iso-dots circle { fill: var(--anatomy-dot); stroke: none; opacity: 0.34; }
.iso-dots[data-tone="hi"] circle { opacity: 0.85; }
.iso-dots[data-tone="mid"] circle { opacity: 0.45; }
.iso-dots[data-tone="lo"] circle { opacity: 0.22; }
.iso-dots[data-tone="faint"] circle { opacity: 0.12; }
.iso-face-text { fill: var(--anatomy-mid); font-family: var(--anatomy-mono); letter-spacing: 0.04em; }
.iso-face-text[data-tone="hi"] { fill: var(--anatomy-hi); }
.tb-body { fill: var(--anatomy-shade-2); stroke: none; }
.tb-shine { fill: var(--anatomy-top); stroke: none; }
.tb-shade { fill: var(--anatomy-shade-0); stroke: none; }
.agri-sector { fill: var(--anatomy-cal-fill); fill-opacity: 0.32; stroke: var(--anatomy-cal-stroke); stroke-width: 0.75px; stroke-linejoin: round; vector-effect: non-scaling-stroke; }
@keyframes iso-flow { to { stroke-dashoffset: -28; } }
@keyframes iso-pulse { 0%, 100% { opacity: 0.18; } 12% { opacity: 1; } 40% { opacity: 0.18; } }
.iso-line[data-flow] { animation: iso-flow 1600ms linear infinite; }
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
.iso-swatch[data-mark="cal"] path { stroke: var(--anatomy-cal-stroke); fill: var(--anatomy-cal-fill); fill-opacity: 0.4; }
.iso-swatch-crease { stroke: var(--anatomy-lo) !important; }
@media (max-width: 560px) {
  .iso-plate { padding: 48px 10px 68px; overflow: hidden; }
  .iso-plate .iso-svg { width: 112%; margin-inline-start: -6%; }
  .iso-plate-corner[data-corner="title"] { font-size: 9.5px; }
  .iso-plate-corner[data-corner="hint"] { bottom: 18px; font-size: 9.5px; }
}
@media (prefers-reduced-motion: reduce) {
  .iso-line[data-flow], .iso-dots circle[data-pulse] { animation: none; }
}
`;

const CONTROLS_SPEC = [
  {
    id: "spread",
    controlAttr: "spread",
    type: "range",
    label: "Calibration Uncertainty",
    min: 4,
    max: 24,
    step: 1,
    defaultValue: 12,
    unit: "%",
    description: "Adjusts regional soil-zone calibration spread; widens or narrows the uncertainty band on the application monitor.",
  },
  {
    id: "dryness",
    controlAttr: "dryness",
    type: "range",
    label: "Field Dryness Shift",
    min: 0,
    max: 100,
    step: 1,
    defaultValue: 38,
    unit: "%",
    description: "Simulates 7-day wind and drying shift; rotates the field-edge mast vane and updates root-zone moisture on the application screen.",
  },
  {
    id: "link",
    controlAttr: "link",
    type: "toggle",
    label: "Rural Link: Offline vs. Synced",
    options: [
      { value: "offline", label: "Rural Link: Offline On-Farm" },
      { value: "synced", label: "Rural Link: Synced" },
    ],
    defaultValue: "offline",
    description: "Opens or closes the physical internet bridge between the local database and cloud relay while field sensors keep logging locally.",
  },
  {
    id: "gate",
    controlAttr: "gate",
    type: "toggle",
    label: "Farmer Advisor Share",
    defaultValue: false,
    description: "Locked by default; pulling the spring-returned share gate slides out the 7-day advisor brief card on the agronomist console.",
  },
];

// Self-contained controllerJs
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

  const MAST_C = ${JSON.stringify(MAST_C)};
  const MAST_TOP_Z = ${MAST_TOP_Z};
  const LEVER_Y = ${LEVER_Y};
  const LEVER_Z = ${LEVER_Z};
  const LEVER_REST_X = ${LEVER_REST_X};
  const LEVER_PULL_X = ${LEVER_PULL_X};
  const BRIEF_STROKE = ${BRIEF_STROKE};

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
    const c = coilPaths(-76.0, LEVER_REST_X - 2.6 + shiftX, [LEVER_Y, LEVER_Z], 2.3, 4.0);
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
    const vaneEl = svg?.querySelector('[data-part="wind-vane"]');
    const bridgeEl = svg?.querySelector('[data-part="link-bridge"]');
    const cloudEl = svg?.querySelector('[data-part="cloud-node"]');
    const screenBandEl = svg?.querySelector('[data-part="screen-band"]');
    const screenBarEl = svg?.querySelector('[data-part="screen-bar"]');
    const screenTextEl = svg?.querySelector('[data-part="screen-readout"]');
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

    function updateVane(deg) {
      if (!vaneEl) return;
      const rad = deg * DEG;
      const cx = MAST_C[0], cy = MAST_C[1], z = MAST_TOP_Z + 5.2;
      const dx = Math.cos(rad), dy = Math.sin(rad);
      const nose = [cx + dx * 9, cy + dy * 9, z];
      const tail = [cx - dx * 10, cy - dy * 10, z];
      const finTop = [cx - dx * 10, cy - dy * 10, z + 4.5];
      const finIn = [cx - dx * 4.5, cy - dy * 4.5, z];
      const finInTop = [cx - dx * 4.5, cy - dy * 4.5, z + 2.6];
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

      // Update Desktop Monitor screen bar, uncertainty band, and readout text
      const barX0 = -33, barW = 32;
      const vwcShare = clamp((vwc - 10) / 35, 0.08, 0.95);
      const halfBand = clamp((effectiveSpread / 24) * 8.5, 1.2, 8.5);
      const barCenter = barX0 + barW * vwcShare;
      const bandX0 = Math.max(barX0, barCenter - halfBand);
      const bandX1 = Math.min(barX0 + barW, barCenter + halfBand);
      if (screenBandEl) screenBandEl.setAttribute("d", pathOf([[bandX0, -28.5], [bandX1, -28.5], [bandX1, -21.5], [bandX0, -21.5]], true));
      if (screenBarEl) screenBarEl.setAttribute("d", pathOf([[barCenter - 0.9, -29.5], [barCenter + 0.9, -29.5], [barCenter + 0.9, -20.5], [barCenter - 0.9, -20.5]], true));
      if (screenTextEl) screenTextEl.textContent = Math.round(vwc) + "% ±" + Math.round(effectiveSpread) + "%";

      // Internet connectivity bridge (retracted on bridge-a when Offline; slides -12 along -y to close onto bridge-b when Synced)
      if (bridgeEl) {
        const [bx, by] = axisVec([0, state.link * -12.0, 0]);
        bridgeEl.setAttribute("transform", "translate(" + fine(bx) + " " + fine(by) + ")");
        const solid = bridgeEl.querySelector(".iso-solid");
        if (solid) {
          if (state.link > 0.5) solid.setAttribute("data-lit", "");
          else solid.removeAttribute("data-lit");
        }
      }
      if (cloudEl) {
        cloudEl.querySelectorAll(".iso-solid").forEach((s) => {
          if (state.link > 0.5) s.setAttribute("data-lit", "");
          else s.removeAttribute("data-lit");
        });
      }

      updateVane(state.vaneDeg);
      renderLeverInner(leverEl, coilBackEl, coilFrontEl, state.gate);
      if (trayEl) {
        const [tx, ty] = axisVec([0, BRIEF_STROKE * state.gate, 0]);
        trayEl.setAttribute("transform", "translate(" + fine(tx) + " " + fine(ty) + ")");
        holdStill(trayEl, [tx, ty]);
      }

      const linkWord = state.link > 0.5 ? "synced" : "local-only";
      const gateWord = state.gate > 0.5 ? "brief shared" : "locked";
      const text = vwc.toFixed(0) + "% VWC ±" + effectiveSpread.toFixed(0) + "% · " + linkWord + " · " + gateWord;
      if (readoutEl && readoutEl.textContent !== text) readoutEl.textContent = text;
    }

    function syncAriaAndControls() {
      if (spreadInput && Number(spreadInput.value) !== target.spread) spreadInput.value = String(target.spread);
      if (drynessInput && Number(drynessInput.value) !== target.dryness) drynessInput.value = String(target.dryness);
      if (linkBtn) {
        linkBtn.setAttribute("aria-pressed", target.link > 0.5 ? "true" : "false");
        const label = linkBtn.querySelector("[data-control-label]");
        if (label) label.textContent = target.link > 0.5 ? "Rural Link: Synced" : "Rural Link: Offline On-Farm";
      }
      if (gateBtn) {
        gateBtn.setAttribute("aria-pressed", target.gate > 0.5 ? "true" : "false");
        const label = gateBtn.querySelector("[data-control-label]");
        if (label) label.textContent = target.gate > 0.5 ? "Advisor Share: 7-Day Brief Open" : "Farmer Advisor Share: Locked";
      }
      if (stage) {
        const vwc = 40 - (target.dryness / 100) * 26;
        stage.setAttribute("aria-valuenow", String(Math.round(target.dryness)));
        stage.setAttribute(
          "aria-valuetext",
          "Estimated moisture " + vwc.toFixed(0) + " percent, calibration uncertainty " + target.spread + " percent, rural link " + (target.link > 0.5 ? "synced" : "offline on-farm") + ", advisor share " + (target.gate > 0.5 ? "open" : "locked"),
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

      const wantVane = -25 + state.dryness * 1.4 + (touring ? Math.sin(clock * 1.5) * 14 : 0);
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

    if (spreadInput) spreadInput.addEventListener("input", () => userAct(() => { target.spread = clamp(Number(spreadInput.value), 4, 24); }));
    if (drynessInput) drynessInput.addEventListener("input", () => userAct(() => { target.dryness = clamp(Number(drynessInput.value), 0, 100); }));
    if (linkBtn) linkBtn.addEventListener("click", () => userAct(() => { target.link = target.link > 0.5 ? 0 : 1; }));
    if (gateBtn) gateBtn.addEventListener("click", () => userAct(() => { target.gate = target.gate > 0.5 ? 0 : 1; }));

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
      stage.addEventListener("pointerdown", () => userAct(() => { target.gate = target.gate > 0.5 ? 0 : 1; }));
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

if (PREVIEW_DIR) {
  mkdirSync(PREVIEW_DIR, { recursive: true });
  const themes = PREVIEW_THEME ? [PREVIEW_THEME] : ["light", "dark"];
  for (const theme of themes) {
    const controlsHtml = `
      <div class="agri-controls" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px;margin-top:14px;padding:12px;border:1px solid var(--anatomy-faint);border-radius:8px;background:var(--anatomy-face);">
        <label style="display:grid;gap:4px;font-size:12px;color:var(--anatomy-strong);">
          <span>Calibration Uncertainty (4–24%)</span>
          <input type="range" data-anatomy-control="spread" min="4" max="24" step="1" value="12" />
        </label>
        <label style="display:grid;gap:4px;font-size:12px;color:var(--anatomy-strong);">
          <span>Field Dryness Shift (0–100%)</span>
          <input type="range" data-anatomy-control="dryness" min="0" max="100" step="1" value="38" />
        </label>
        <button type="button" data-anatomy-control="link" aria-pressed="false" style="padding:8px 12px;border-radius:6px;border:1px solid var(--anatomy-mid);background:var(--anatomy-card);color:var(--anatomy-strong);font-size:12px;cursor:pointer;">
          <span data-control-label>Rural Link: Offline On-Farm</span>
        </button>
        <button type="button" data-anatomy-control="gate" aria-pressed="false" style="padding:8px 12px;border-radius:6px;border:1px solid var(--anatomy-lit);background:var(--anatomy-card);color:var(--anatomy-strong);font-size:12px;font-weight:600;cursor:pointer;">
          <span data-control-label>Farmer Advisor Share: Locked</span>
        </button>
      </div>
    `;
    const plate = k.plateHtml({
      fig: "Fig. 01",
      title: "AgrI · Prairie Field-to-Application Ecosystem",
      hint: "Adjust uncertainty or toggle rural link / share gate",
      readout: "30% VWC ±12% · local-only · locked",
      keys: [
        { mark: "cal", label: "Field acquisition units & calibration uncertainty band" },
        { mark: "lit", label: "Wireless field links, shelterbelts & active readouts" },
        { mark: "raised", label: "Gateway, local database, cloud bridge & advisor console" },
      ],
      caption: CAPTION,
      body: `<div class="iso-stage" tabindex="0" role="slider" aria-label="${ARIA_LABEL.replace(/"/g, "&quot;")}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="38">${svg}</div>${controlsHtml}`,
    });
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Fig. 01 — AgrI Prairie Field-to-Application Ecosystem</title><style>*{box-sizing:border-box}body{margin:0;background:var(--anatomy-page);color:var(--anatomy-text);font:14px/1.6 ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif}.iso-page{width:min(820px,100% - 24px);margin:32px auto 64px}${CSS}</style></head><body class="iso" data-theme="${theme}"><main class="iso-page" data-anatomy-bench data-theme="${theme}">${plate}</main><script>${CONTROLLER_JS.replace(/<\/(script)/gi, "<\\/$1")}</script></body></html>`;
    const outHtml = resolve(PREVIEW_DIR, `eco-${theme}.html`);
    writeFileSync(outHtml, html, "utf8");
    console.log(`wrote preview ${outHtml}`);
  }
}

A.auditOrExit(R, P, { cover: ["advisor.brief-tray"] });
