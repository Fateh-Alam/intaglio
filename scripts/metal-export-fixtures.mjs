// Generate matched inputs for Metal and browser QA, outside the timed pass.
// Usage: node scripts/metal-export-fixtures.mjs <empty scratch directory>
import { createRequire } from "node:module";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";

const require = createRequire(import.meta.url);
const sharp = require(require.resolve("sharp", { paths: [require.resolve("next")] }));
const target = process.argv[2];
if (!target) throw Error("Supply an empty scratch directory.");
sharp.concurrency(1);
sharp.cache(false);
for (const [mp, width, height] of [[24, 6000, 4000], [100, 10000, 10000]]) {
  for (const variant of ["a", "b"]) {
    const source = sharp("public/demo.jpg", { sequentialRead: true });
    if (variant === "b") source.flop();
    const jpeg = await source
      .resize(width, height, { fit: "fill", kernel: "linear" })
      .jpeg({ quality: 95, chromaSubsampling: "4:4:4" })
      .toBuffer();
    const name = `demo-${mp}-${variant}.jpg`;
    await writeFile(join(target, name), jpeg, { flag: "wx" });
    console.log(name, jpeg.length);
  }
}
