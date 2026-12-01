import type { ComponentProps } from "react";
import { Switch as SwitchPrimitive } from "radix-ui";
declare function Switch({ className, size, ...props }: ComponentProps<typeof SwitchPrimitive.Root> & {
    size?: "sm" | "default";
}): import("react").JSX.Element;
export { Switch };
