import type { ComponentProps } from "react";
import { AlertDialog as AlertDialogPrimitive } from "radix-ui";
import { Button } from "./button.js";
declare function AlertDialog({ ...props }: ComponentProps<typeof AlertDialogPrimitive.Root>): import("react").JSX.Element;
declare function AlertDialogTrigger({ ...props }: ComponentProps<typeof AlertDialogPrimitive.Trigger>): import("react").JSX.Element;
declare function AlertDialogPortal({ ...props }: ComponentProps<typeof AlertDialogPrimitive.Portal>): import("react").JSX.Element;
declare function AlertDialogOverlay({ className, ...props }: ComponentProps<typeof AlertDialogPrimitive.Overlay>): import("react").JSX.Element;
declare function AlertDialogContent({ className, size, ...props }: ComponentProps<typeof AlertDialogPrimitive.Content> & {
    size?: "default" | "sm";
}): import("react").JSX.Element;
declare function AlertDialogHeader({ className, ...props }: ComponentProps<"div">): import("react").JSX.Element;
declare function AlertDialogFooter({ className, ...props }: ComponentProps<"div">): import("react").JSX.Element;
declare function AlertDialogTitle({ className, ...props }: ComponentProps<typeof AlertDialogPrimitive.Title>): import("react").JSX.Element;
declare function AlertDialogDescription({ className, ...props }: ComponentProps<typeof AlertDialogPrimitive.Description>): import("react").JSX.Element;
declare function AlertDialogMedia({ className, ...props }: ComponentProps<"div">): import("react").JSX.Element;
declare function AlertDialogAction({ className, variant, size, ...props }: ComponentProps<typeof AlertDialogPrimitive.Action> & Pick<ComponentProps<typeof Button>, "variant" | "size">): import("react").JSX.Element;
declare function AlertDialogCancel({ className, variant, size, ...props }: ComponentProps<typeof AlertDialogPrimitive.Cancel> & Pick<ComponentProps<typeof Button>, "variant" | "size">): import("react").JSX.Element;
export { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogMedia, AlertDialogOverlay, AlertDialogPortal, AlertDialogTitle, AlertDialogTrigger, };
