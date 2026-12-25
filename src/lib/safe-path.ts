import type { Route } from "next";

const ALLOWED = /^\/(app|onboarding|welcome|start|invite)(\/[a-z0-9/-]*)?$/;

/**
 * Where to go after signing in, taken from the address bar and therefore from anyone. Only plain
 * paths of our own pages pass, so a link cannot bounce people to another site.
 */
export function safeNextPath(value: unknown): Route {
  return typeof value === "string" && ALLOWED.test(value) ? (value as Route) : "/app";
}
