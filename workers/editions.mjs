import { DurableObject } from "cloudflare:workers";
import { initialize, operate, routeEditions } from "./editionStore";

export class Editions extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    initialize(ctx.storage.sql);
  }
  fetch(request) {
    return operate(this.ctx.storage.sql, request, Date.now(), this.env.SHELF_OPERATOR_KEY);
  }
}

export function editions(request, env) {
  return routeEditions(request, req => env.EDITIONS.get(env.EDITIONS.idFromName("shelf-v1")).fetch(req), env.SHELF_OPERATOR_KEY);
}

const localWorker = { fetch: editions };
export default localWorker;
