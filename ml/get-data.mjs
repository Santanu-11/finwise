// Downloads the public data for the category model.
//
//     node ml/get-data.mjs
//
// It writes two files to ml/data/raw, which Git leaves out:
//
// places.tsv        Real names of shops, restaurants, clinics and so on in ten Indian
//                   cities, with what kind of place each one is. From OpenStreetMap,
//                   (c) OpenStreetMap contributors, Open Database License (ODbL):
//                   https://www.openstreetmap.org/copyright
// public_test.json  970 made-up Indian bank narrations with a category (MIT license):
//                   https://huggingface.co/datasets/Karthik-Eswar/indian-transaction-categorization-synthetic
//                   Only for testing. The model never learns from it.
//
// Running it again only downloads what is still missing.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const RAW = path.join(import.meta.dirname, "data", "raw");
const OVERPASS = process.env.OVERPASS_URL ?? "https://overpass-api.de/api/interpreter";
const VIEWER = process.env.HF_VIEWER_URL ?? "https://datasets-server.huggingface.co";
const DATASET = "Karthik-Eswar/indian-transaction-categorization-synthetic";
const PAUSE = Number(process.env.PAUSE_SECONDS ?? 10) * 1000;

// south, west, north, east
const CITIES = {
  Delhi: [28.4, 76.95, 28.8, 77.45],
  Mumbai: [18.89, 72.77, 19.3, 73.05],
  Bengaluru: [12.83, 77.46, 13.14, 77.78],
  Chennai: [12.85, 80.1, 13.2, 80.33],
  Hyderabad: [17.25, 78.3, 17.6, 78.65],
  Kolkata: [22.45, 88.25, 22.7, 88.45],
  Pune: [18.42, 73.72, 18.65, 74.0],
  Ahmedabad: [22.93, 72.47, 23.13, 72.7],
  Jaipur: [26.78, 75.7, 27.0, 75.9],
  Ludhiana: [30.82, 75.75, 30.97, 75.95],
};
const TAGS = ["shop", "amenity", "healthcare", "leisure", "tourism"];
const KINDS = {
  shop: "",
  healthcare: "",
  amenity:
    "restaurant|cafe|fast_food|bar|pub|ice_cream|food_court|pharmacy|clinic|hospital|doctors|dentist|fuel|cinema|theatre|school|college|university|kindergarten|library|language_school|parking|car_wash|car_rental|bicycle_rental",
  leisure: "fitness_centre|sports_centre|bowling_alley|amusement_arcade|water_park|swimming_pool",
  tourism: "hotel|guest_house|hostel|museum|zoo|theme_park|attraction",
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function load(url, init = {}, tries = 5) {
  for (let attempt = 1; ; attempt++) {
    let problem;
    try {
      const res = await fetch(url, {
        ...init,
        headers: { ...init.headers, "User-Agent": "FinWise-category-model/1.0 (personal study project)" }, // Overpass asks for a name
        signal: AbortSignal.timeout(240_000),
      });
      if (res.ok) return await res.text();
      problem = `status ${res.status}`;
      if (res.status < 500 && res.status !== 429) attempt = tries;
    } catch (err) {
      problem = err.cause?.code ?? err.message;
    }
    if (attempt >= tries) throw new Error(`${new URL(url).host}: ${problem}`);
    const wait = PAUSE * 3 * attempt;
    console.log(`   busy (${problem}), trying again in ${Math.round(wait / 1000)} seconds`);
    await sleep(wait);
  }
}

function query(box) {
  const parts = Object.entries(KINDS).map(([tag, kinds]) => `nwr["name"]["${tag}"${kinds ? `~"^(${kinds})$"` : ""}](${box});`);
  return `[out:csv(::type,::id,${["name", ...TAGS].map((t) => `"${t}"`)};true;"\\t")][timeout:200];(${parts.join("")});out;`;
}

async function getPlaces() {
  const parts = path.join(RAW, "places");
  mkdirSync(parts, { recursive: true });
  const seen = new Set();
  const rows = [["city", "name", ...TAGS]];
  for (const [city, box] of Object.entries(CITIES)) {
    const part = path.join(parts, `${city}.tsv`);
    if (!existsSync(part)) {
      console.log(`Shops in ${city}...`);
      const text = await load(OVERPASS, { method: "POST", body: new URLSearchParams({ data: query(box) }) });
      // Overpass can report a problem inside a normal reply.
      if (!text.startsWith("@type\t@id\tname")) throw new Error(`Overpass sent something else: ${text.slice(0, 300)}`);
      writeFileSync(part, text);
      await sleep(PAUSE);
    }
    for (const line of readFileSync(part, "utf8").split("\n").slice(1)) {
      const [type, id, name, ...tags] = line.split("\t");
      if (!name?.trim() || seen.has(type + id)) continue;
      seen.add(type + id);
      rows.push([city, name.trim(), ...tags]);
    }
  }
  writeFileSync(path.join(RAW, "places.tsv"), rows.map((r) => r.join("\t")).join("\n") + "\n");
  console.log(`places.tsv: ${rows.length - 1} places`);
}

async function getPublicTest() {
  const target = path.join(RAW, "public_test.json");
  if (existsSync(target)) return console.log("public_test.json is already there");
  console.log("Labelled narrations...");
  const rows = [];
  for (let total = 1; rows.length < total; ) {
    const where = new URLSearchParams({ dataset: DATASET, config: "default", split: "train", offset: rows.length, length: 100 });
    const page = JSON.parse(await load(`${VIEWER}/rows?${where}`));
    total = page.num_rows_total;
    if (!page.rows.length) throw new Error(`Only ${rows.length} of ${total} rows arrived`);
    rows.push(...page.rows.map(({ row }) => ({ text: row.text, category: row.category })));
  }
  writeFileSync(target, JSON.stringify(rows, null, 1) + "\n");
  console.log(`public_test.json: ${rows.length} narrations`);
}

mkdirSync(RAW, { recursive: true });
for (const step of [getPublicTest, getPlaces]) {
  try {
    await step();
  } catch (err) {
    process.exitCode = 1; // the other file can still work
    console.log(`This didn't work: ${err.message}`);
  }
}
console.log(
  process.exitCode
    ? "\nSomething is missing. What did arrive is kept, so run this again to go on.\nA company network may block these sites. Then try another one, such as your phone's hotspot."
    : "\nDone. The files are in ml/data/raw"
);
