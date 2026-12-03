// One-shot: fetch latin woff2 subsets from Google Fonts so the panel self-hosts.
// Usage: node scripts/fetch-fonts.mjs
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 " +
  "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const CSS_URL =
  "https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@500;600;700" +
  "&family=JetBrains+Mono:wght@400..600&display=swap";

const OUT = join(process.cwd(), "src", "fonts");
await mkdir(OUT, { recursive: true });

const css = await fetch(CSS_URL, { headers: { "User-Agent": UA } }).then((r) => {
  if (!r.ok) throw new Error(`CSS ${r.status}`);
  return r.text();
});

const faces = [...css.matchAll(/@font-face\s*\{([^}]+)\}/g)].map(([, body]) => {
  const get = (prop) => body.match(new RegExp(`${prop}:\\s*([^;]+);`))?.[1].trim();
  return {
    family: get("font-family")?.replaceAll("'", ""),
    weight: get("font-weight")?.replaceAll(" ", "-"),
    url: body.match(/url\((https:\/\/[^)]+\.woff2)\)/)?.[1],
    range: get("unicode-range") ?? "",
  };
});

const latin = faces.filter((f) => f.url && f.range.includes("U+0000-00FF"));
if (!latin.length) throw new Error("No latin faces found");

for (const face of latin) {
  const slug = face.family.toLowerCase().replaceAll(" ", "-");
  const name = `${slug}-${face.weight}.woff2`;
  const bytes = Buffer.from(await fetch(face.url).then((r) => r.arrayBuffer()));
  await writeFile(join(OUT, name), bytes);
  console.log(`${name}  ${bytes.length} B`);
}

await writeFile(join(OUT, ".source"), `${CSS_URL}\n${new Date().toISOString()}\n`);
