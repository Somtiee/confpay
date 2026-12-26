import { existsSync } from "node:fs";
import { expect, it } from "vitest";
import {
  type AppModule,
  bottomNavigation,
  employeeModules,
  employerModules,
  isActive,
  navigation,
} from "./modules";

const registries = { employer: employerModules, employee: employeeModules };

it.each(["employer", "employee"] as const)("%s navigation reaches every page once", (workspace) => {
  const modules: AppModule[] = Object.values(registries[workspace]);
  const reachable = navigation[workspace].flatMap((group): AppModule[] => group.modules);
  expect(reachable.map(({ href }) => href).sort()).toEqual(modules.map(({ href }) => href).sort());
  for (const { href } of modules) {
    expect(href.startsWith(`/app/${workspace}/`)).toBe(true);
    expect(existsSync(`src/app${href}/page.tsx`), href).toBe(true);
  }
  for (const { href } of bottomNavigation[workspace]) {
    expect(modules.some((module) => module.href === href)).toBe(true);
  }
});

it("keeps a module active on the pages beneath it, and only those", () => {
  expect(isActive("/app/employer/workforce/123", employerModules.workforce)).toBe(true);
  expect(isActive("/app/employer/workforce-old", employerModules.workforce)).toBe(false);
});
