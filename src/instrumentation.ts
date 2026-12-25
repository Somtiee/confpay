/** Validates the environment at boot, so a misconfigured deployment fails before serving traffic. */
export async function register() {
  await Promise.all([import("@/env/client"), import("@/env/server")]);
}
