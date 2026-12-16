import { DurableObject } from "cloudflare:workers";
import { initialize, operate, routeEditions } from "./editionStore";

export class Editions extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    initialize(ctx.storage.sql);
  }
  fetch(request) {
    return operate(this.ctx.storage.sql, request);
  }
}

export function editions(request, env) {
  return routeEditions(request, req => env.EDITIONS.get(env.EDITIONS.idFromName("shelf-v1")).fetch(req));
}

const localWorker = { fetch: editions };
export default localWorker;
