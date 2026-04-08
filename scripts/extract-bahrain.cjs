const fs = require("fs");
const w = JSON.parse(fs.readFileSync("/tmp/world.geo.json", "utf8"));
const bh = w.features.find(f => f.id === "BHR" || f.properties?.name === "Bahrain");
if (!bh) { console.error("not found"); process.exit(1); }
fs.writeFileSync("/tmp/BHR.geo.json", JSON.stringify(bh));
console.log("ok");
