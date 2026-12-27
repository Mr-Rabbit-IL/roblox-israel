// node build.mjs <api address> <site folder>   (needs: npm i esbuild three)
// Every build gets a version in the addresses of its files, so a browser never mixes files of two versions.
import { build } from "esbuild";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
const [api, out] = process.argv.slice(2);
const here = process.env.SRC ?? import.meta.dirname;
const names = ["app.js", "world.js", "index.html", "style.css"];
const src = Object.fromEntries(await Promise.all(names.map(async (n) => [n, await readFile(`${here}/${n}`, "utf8")])));
const heavy = await Promise.all(["world.glb", "light.webp", "light-s.webp"].map((n) => readFile(`${out}/${n}`)));
const version = createHash("sha256").update(api + names.map((n) => src[n]).join("")).update(Buffer.concat(heavy)).digest("hex").slice(0, 8);
const fill = (n) => src[n].replaceAll("%API%", api).replaceAll("%V%", version);
await build({
  stdin: { contents: fill("app.js"), resolveDir: here, loader: "js" }, bundle: true, minify: true, format: "esm", target: "es2022", outfile: `${out}/app.js`, legalComments: "eof",
  nodePaths: (process.env.NODE_PATH ?? "").split(";").filter(Boolean),
  plugins: [{ name: "world", setup: (b) => b.onLoad({ filter: /world\.js$/ }, () => ({ contents: fill("world.js"), loader: "js" })) }],
});
await writeFile(`${out}/index.html`, fill("index.html"));
await writeFile(`${out}/style.css`, fill("style.css"));
console.log("version", version);
