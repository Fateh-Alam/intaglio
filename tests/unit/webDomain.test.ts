import { unstable_getResponseFromNextConfig } from "next/experimental/testing/server";
import { expect, test } from "vitest";
import nextConfig from "../../next.config";

const silvergrain = "https://silvergrain.fatehalam.com";
const etch = "https://etch.fatehalam.com";

test.each([
  [etch + "/", silvergrain + "/"],
  [etch + "/editor?sample=1&from=bookmark", silvergrain + "/editor?sample=1&from=bookmark"],
  [etch + "/editor?recover=10", silvergrain + "/editor?recover=10"],
  ["http://silvergrain.fatehalam.com/", silvergrain + "/"],
  ["http://silvergrain.fatehalam.com/editor?sample=1", silvergrain + "/editor?sample=1"],
])("permanently redirects %s", async (url, destination) => {
  const response = await unstable_getResponseFromNextConfig({
    url, nextConfig, headers: { "x-forwarded-proto": new URL(url).protocol.slice(0, -1) },
  });
  expect(response.status).toBe(308);
  expect(response.headers.get("location")).toBe(destination);
});

test.each([
  silvergrain + "/editor",
  etch + "/editor?recover=1",
  etch + "/presets?recover=1",
  etch + "/_next/static/chunks/editor.js",
  etch + "/serwist/sw.js",
])("keeps %s on its own origin", async (url) => {
  const response = await unstable_getResponseFromNextConfig({
    url, nextConfig, headers: { "x-forwarded-proto": "https" },
  });
  expect(response.headers.get("location")).toBeNull();
});

test("the edge protocol matcher distinguishes HTTP from HTTPS", async () => {
  const rules = await nextConfig.redirects!();
  const scheme = rules.flatMap(rule => rule.has ?? [])
    .find(condition => condition.type === "header" && condition.key === "x-forwarded-proto");
  expect(scheme?.value).toBeDefined();
  // OpenNext applies the supplied regular expression without adding anchors.
  const pattern = new RegExp(scheme!.value!);
  expect("http").toMatch(pattern);
  expect("https").not.toMatch(pattern);
});
