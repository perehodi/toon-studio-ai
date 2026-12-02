import { mkdir, cp, readFile, readdir } from "node:fs/promises";
import { execFileSync } from "node:child_process";
const source = [
  "app.js",
  "providers.js",
  ...(await readdir("src"))
    .filter((f) => f.endsWith(".js"))
    .map((f) => `src/${f}`),
];
for (const file of source) {
  execFileSync(process.execPath, ["--check", file]);
  const code = await readFile(file, "utf8");
  for (const [, path] of code.matchAll(/from\s+['"](\.[^'"]+)['"]/g))
    await readFile(new URL(path, new URL(file, `file://${process.cwd()}/`)));
}
await mkdir("dist", { recursive: true });
for (const file of ["index.html", "style.css", "app.js", "providers.js", "src"])
  await cp(file, `dist/${file}`, { recursive: true });
console.log(
  "Static Pages build: module syntax/imports checked, files copied to dist/.",
);
