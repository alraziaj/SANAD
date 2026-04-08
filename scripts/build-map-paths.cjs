const fs = require("fs");
const path = require("path");

// Same projection used by region-map.tsx (viewBox 0 0 800 500):
//   x = (lon - 22) * (800 / 38)   // 22°E .. 60°E
//   y = (33 - lat) * (500 / 21)   // 33°N .. 12°N
const project = ([lon, lat]) => {
  const x = (lon - 22) * (800 / 38);
  const y = (33 - lat) * (500 / 21);
  return [x, y];
};

const round = (n) => Math.round(n * 10) / 10;

// Convert one ring of [lon,lat] points to an SVG path command sequence.
// Optional simplification: drop points whose perpendicular distance to the
// line between their neighbours is below `eps` (Visvalingam-style for speed).
const ringToPath = (ring, eps = 0.4) => {
  const projected = ring.map(project);
  // simple thinning: drop points too close to the previous one
  const thinned = [];
  for (const [x, y] of projected) {
    if (thinned.length === 0) {
      thinned.push([x, y]);
      continue;
    }
    const [px, py] = thinned[thinned.length - 1];
    const dx = x - px;
    const dy = y - py;
    if (dx * dx + dy * dy >= eps * eps) thinned.push([x, y]);
  }
  if (thinned.length < 3) return null;
  let d = `M ${round(thinned[0][0])} ${round(thinned[0][1])}`;
  for (let i = 1; i < thinned.length; i++) {
    d += ` L ${round(thinned[i][0])} ${round(thinned[i][1])}`;
  }
  d += " Z";
  return d;
};

// A multi-polygon country becomes one main path (the largest ring) plus a
// list of "extra" paths for the smaller pieces (e.g. islands, exclaves).
const featureToPaths = (feature) => {
  const geom = feature.geometry;
  const polygons = geom.type === "Polygon"
    ? [geom.coordinates]
    : geom.coordinates;
  // Each polygon is [outerRing, ...holes]; we only render outer rings.
  const rings = polygons.map((poly) => poly[0]);
  // Sort by approximate area (largest first) so the main outline is first.
  const withArea = rings.map((ring) => {
    let area = 0;
    for (let i = 0; i < ring.length - 1; i++) {
      const [x1, y1] = ring[i];
      const [x2, y2] = ring[i + 1];
      area += x1 * y2 - x2 * y1;
    }
    return { ring, area: Math.abs(area) };
  });
  withArea.sort((a, b) => b.area - a.area);
  // Skip very tiny rings (likely sliver islands that just clutter the map).
  const minArea = withArea[0].area * 0.01;
  const paths = withArea
    .filter((w) => w.area >= minArea)
    .map((w) => ringToPath(w.ring))
    .filter(Boolean);
  return { main: paths[0], extras: paths.slice(1) };
};

const COUNTRIES = [
  { iso: "EGY", id: "eg" },
  { iso: "SAU", id: "sa" },
  { iso: "KWT", id: "kw" },
  { iso: "BHR", id: "bh" },
  { iso: "QAT", id: "qa" },
  { iso: "ARE", id: "ae" },
  { iso: "OMN", id: "om" },
  { iso: "YEM", id: "ye" },
];

// Bahrain isn't available individually — pull it from the combined world file.
const worldPath = path.join(__dirname, "geo-tmp", "world.geo.json");
const world = JSON.parse(fs.readFileSync(worldPath, "utf8"));

const out = {};
for (const { iso, id } of COUNTRIES) {
  let feature;
  const filePath = path.join(__dirname, "geo-tmp", `${iso}.geo.json`);
  if (fs.existsSync(filePath)) {
    const raw = JSON.parse(fs.readFileSync(filePath, "utf8"));
    feature = raw.type === "FeatureCollection" ? raw.features[0] : raw;
  } else {
    feature = world.features.find((f) => f.id === iso);
  }
  if (!feature) {
    console.error(`missing feature for ${iso}`);
    continue;
  }
  const { main, extras } = featureToPaths(feature);
  out[id] = { main, extras };
  console.log(`${id}: ${main ? "ok" : "FAIL"}, extras=${extras.length}`);
}

fs.writeFileSync(
  path.join(__dirname, "geo-tmp", "paths.json"),
  JSON.stringify(out, null, 2)
);
console.log("wrote paths.json");
