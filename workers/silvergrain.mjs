import next from "../.open-next/worker.js";
import { editions } from "./editions.mjs";
export * from "../.open-next/worker.js";
export { Editions } from "./editions.mjs";

const site = {
  ...next,
  fetch(request, env, ctx) {
    return new URL(request.url).pathname === "/api/editions"
      ? editions(request, env)
      : next.fetch(request, env, ctx);
  }
};
export default site;
