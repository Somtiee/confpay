/** Shared by everything that opens a list on top of the page. */
export const menuStyles =
  "z-50 max-h-80 overflow-y-auto rounded-md border bg-raised p-1 text-sm shadow-raised data-[state=closed]:animate-pop-out data-[state=open]:animate-pop-in";

export const menuItemStyles =
  "flex min-h-10 cursor-pointer items-center gap-2.5 rounded-sm px-3 outline-none select-none data-disabled:pointer-events-none data-disabled:opacity-55 data-highlighted:bg-muted [&_svg]:size-4 [&_svg]:shrink-0";
