"use client";

import { CircleAlert, CircleCheck, Info, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Toast as Primitive } from "radix-ui";
import { createContext, type ReactNode, useCallback, useContext, useRef, useState } from "react";
import { cn } from "@/lib/utils";

type ToastInput = { title: string; description?: string; tone?: "info" | "success" | "danger" };
type ToastEntry = ToastInput & { id: number };

const TONES = {
  info: { icon: Info, className: "text-accent-text" },
  success: { icon: CircleCheck, className: "text-success" },
  danger: { icon: CircleAlert, className: "text-danger" },
};

const ToastContext = createContext<((toast: ToastInput) => void) | null>(null);

/** Returns a function that shows a toast. For outcomes only: a form's errors belong in the form. */
export function useToast() {
  const show = useContext(ToastContext);
  if (!show) throw new Error("useToast must be used within <ToastProvider>");
  return show;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastEntry[]>([]);
  const nextId = useRef(0);

  const show = useCallback((toast: ToastInput) => {
    const id = nextId.current++;
    // Three at once is as many as anyone reads.
    setToasts((current) => [...current.slice(-2), { ...toast, id }]);
  }, []);
  const dismiss = (id: number) => setToasts((current) => current.filter((t) => t.id !== id));

  return (
    <ToastContext value={show}>
      <Primitive.Provider duration={6000}>
        {children}
        <AnimatePresence>
          {toasts.map(({ id, title, description, tone = "info" }) => {
            const { icon: Icon, className } = TONES[tone];
            return (
              <Primitive.Root
                key={id}
                asChild
                forceMount
                type={tone === "danger" ? "foreground" : "background"}
                onOpenChange={(open) => !open && dismiss(id)}
              >
                <motion.li
                  layout
                  initial={{ opacity: 0, y: 24, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.15 } }}
                  transition={{ type: "spring", bounce: 0.1, duration: 0.4 }}
                  className="flex items-start gap-3 rounded-md border bg-raised p-4 shadow-overlay"
                >
                  <Icon aria-hidden className={cn("mt-0.5 size-4 shrink-0", className)} />
                  <div className="min-w-0 flex-1 text-sm">
                    <Primitive.Title className="font-medium">{title}</Primitive.Title>
                    {description ? (
                      <Primitive.Description className="mt-0.5 text-muted-foreground">
                        {description}
                      </Primitive.Description>
                    ) : null}
                  </div>
                  <Primitive.Close
                    aria-label="Dismiss"
                    className="-m-2 rounded-sm p-3 text-muted-foreground hover:text-foreground"
                  >
                    <X aria-hidden className="size-4" />
                  </Primitive.Close>
                </motion.li>
              </Primitive.Root>
            );
          })}
        </AnimatePresence>
        <Primitive.Viewport className="fixed inset-x-4 bottom-24 z-60 flex flex-col gap-2 outline-none sm:right-6 sm:bottom-6 sm:left-auto sm:w-96" />
      </Primitive.Provider>
    </ToastContext>
  );
}
