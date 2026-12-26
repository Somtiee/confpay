import { beforeEach, expect, it } from "vitest";
import { credentialStore, forgetDecrypted } from "./credential-store";

beforeEach(() => {
  forgetDecrypted();
  localStorage.clear();
});

it("keeps keys, permissions and decrypted amounts off the disk", async () => {
  await credentialStore.set("zama:decrypted:0x1", 250_750_000n);
  expect(await credentialStore.get("zama:decrypted:0x1")).toBe(250_750_000n);
  expect(localStorage).toHaveLength(0);
  forgetDecrypted();
  expect(await credentialStore.get("zama:decrypted:0x1")).toBeNull();
});

it("keeps an unfinished unshield, so that closing the tab cannot strand it", async () => {
  const key = "zama:pending-unshield:0x1";
  await credentialStore.set(key, "0xabc");
  forgetDecrypted();
  expect(await credentialStore.get(key)).toBe("0xabc");
  await credentialStore.delete(key);
  expect(await credentialStore.get(key)).toBeNull();
});
