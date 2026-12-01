import type { ComponentProps } from "react";
import { Select as SelectPrimitive } from "radix-ui";
declare function Select({ ...props }: ComponentProps<typeof SelectPrimitive.Root>): import("react").JSX.Element;
declare function SelectGroup({ ...props }: ComponentProps<typeof SelectPrimitive.Group>): import("react").JSX.Element;
declare function SelectValue({ ...props }: ComponentProps<typeof SelectPrimitive.Value>): import("react").JSX.Element;
declare function SelectTrigger({ className, size, children, ...props }: ComponentProps<typeof SelectPrimitive.Trigger> & {
    size?: "sm" | "default";
}): import("react").JSX.Element;
declare function SelectContent({ className, children, position, align, ...props }: ComponentProps<typeof SelectPrimitive.Content>): import("react").JSX.Element;
declare function SelectLabel({ className, ...props }: ComponentProps<typeof SelectPrimitive.Label>): import("react").JSX.Element;
declare function SelectItem({ className, children, ...props }: ComponentProps<typeof SelectPrimitive.Item>): import("react").JSX.Element;
declare function SelectSeparator({ className, ...props }: ComponentProps<typeof SelectPrimitive.Separator>): import("react").JSX.Element;
declare function SelectScrollUpButton({ className, ...props }: ComponentProps<typeof SelectPrimitive.ScrollUpButton>): import("react").JSX.Element;
declare function SelectScrollDownButton({ className, ...props }: ComponentProps<typeof SelectPrimitive.ScrollDownButton>): import("react").JSX.Element;
export { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectScrollDownButton, SelectScrollUpButton, SelectSeparator, SelectTrigger, SelectValue, };
