import type { ComponentProps } from "react";
import { Tooltip as TooltipPrimitive } from "radix-ui";
declare function TooltipProvider({ delayDuration, ...props }: ComponentProps<typeof TooltipPrimitive.Provider>): import("react").JSX.Element;
declare function Tooltip({ ...props }: ComponentProps<typeof TooltipPrimitive.Root>): import("react").JSX.Element;
declare function TooltipTrigger({ ...props }: ComponentProps<typeof TooltipPrimitive.Trigger>): import("react").JSX.Element;
declare function TooltipContent({ className, sideOffset, children, ...props }: ComponentProps<typeof TooltipPrimitive.Content>): import("react").JSX.Element;
export { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger };
