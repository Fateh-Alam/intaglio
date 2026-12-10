const baseUrl = process.env.E2E_BASE_URL ?? "http://localhost:3005";

const checks = [
  {
    path: "/",
    includes: ["Silvergrain", "edge-header", "Open the darkroom", "Edit our sample"],
  },
  {
    path: "/editor",
    includes: ["Silvergrain", "Open Photograph", "Open a project"],
  },
  {
    path: "/presets",
    includes: ["Silvergrain Collections", "Look recipes.", "Search recipes"],
  },
  {
    path: "/changelog",
    includes: ["Release Journal", "Silvergrain", "Notes from the darkroom."],
  },
  {
    path: "/manifest.webmanifest",
    includes: ["Silvergrain", "standalone", "file_handlers", ".intaglio"],
  },
  {
    path: "/serwist/sw.js",
    includes: ["intaglio", "libraw.wasm", "/offline"],
  },
  {
    path: "/archive-file.svg",
    includes: ["svg", "#24364a"],
  },
];

const failures = [];

for (const check of checks) {
  const response = await fetch(`${baseUrl}${check.path}`);
  if (!response.ok) {
    failures.push(`${check.path}: HTTP ${response.status}`);
    continue;
  }

  const body = await response.text();
  for (const expected of check.includes) {
    if (!body.includes(expected)) {
      failures.push(`${check.path}: missing "${expected}"`);
    }
  }
}

if (failures.length > 0) {
  console.error(failures.join("\n"));
  process.exit(1);
}

console.log(`E2E smoke checks passed against ${baseUrl}`);
