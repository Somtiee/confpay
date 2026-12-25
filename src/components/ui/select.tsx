"use client";

import { Check, ChevronDown } from "lucide-react";
import { Select as Primitive } from "radix-ui";
import { type ComponentProps, useId } from "react";
import { cn } from "@/lib/utils";
import { controlStyles } from "./field";
import { menuItemStyles, menuStyles } from "./menu-styles";

export function Select({
  label,
  placeholder,
  options,
  className,
  ...props
}: ComponentProps<typeof Primitive.Root> & {
  label: string;
  placeholder?: string;
  options: readonly { value: string; label: string }[];
  className?: string;
}) {
  const id = useId();
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      <Primitive.Root {...props}>
        <Primitive.Trigger
          id={id}
          className={cn(
            controlStyles,
            "group flex items-center justify-between gap-2 text-left data-placeholder:text-muted-foreground",
          )}
        >
          <Primitive.Value placeholder={placeholder} />
          <Primitive.Icon>
            <ChevronDown
              aria-hidden
              className="size-4 transition-transform duration-200 group-data-[state=open]:rotate-180"
            />
          </Primitive.Icon>
        </Primitive.Trigger>
        <Primitive.Portal>
          <Primitive.Content
            position="popper"
            sideOffset={6}
            className={cn(menuStyles, "min-w-(--radix-select-trigger-width)")}
          >
            <Primitive.Viewport>
              {options.map((option) => (
                <Primitive.Item key={option.value} value={option.value} className={menuItemStyles}>
                  <Primitive.ItemText>{option.label}</Primitive.ItemText>
                  <Primitive.ItemIndicator className="ml-auto">
                    <Check aria-hidden className="size-4" />
                  </Primitive.ItemIndicator>
                </Primitive.Item>
              ))}
            </Primitive.Viewport>
          </Primitive.Content>
        </Primitive.Portal>
      </Primitive.Root>
    </div>
  );
}
