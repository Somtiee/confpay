import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/** False on the server and in the first render, which must not depend on the browser's wallets. */
export const useHydrated = () =>
  useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
