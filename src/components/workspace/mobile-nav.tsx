"use client";

import { Menu } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import type { modulesByWorkspace } from "@/config/modules";
import { NavLinks } from "./nav-links";

export function MobileNav({ workspace }: { workspace: keyof typeof modulesByWorkspace }) {
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open menu">
          <Menu aria-hidden />
        </Button>
      </SheetTrigger>
      <SheetContent title="Menu">
        <NavLinks workspace={workspace} onNavigate={() => setOpen(false)} />
      </SheetContent>
    </Sheet>
  );
}
