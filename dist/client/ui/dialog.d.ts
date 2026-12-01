import type { ComponentProps } from "react";
import { Dialog as DialogPrimitive } from "radix-ui";
declare function Dialog({ ...props }: ComponentProps<typeof DialogPrimitive.Root>): import("react").JSX.Element;
declare function DialogTrigger({ ...props }: ComponentProps<typeof DialogPrimitive.Trigger>): import("react").JSX.Element;
declare function DialogPortal({ ...props }: ComponentProps<typeof DialogPrimitive.Portal>): import("react").JSX.Element;
declare function DialogClose({ ...props }: ComponentProps<typeof DialogPrimitive.Close>): import("react").JSX.Element;
declare function DialogOverlay({ className, ...props }: ComponentProps<typeof DialogPrimitive.Overlay>): import("react").JSX.Element;
declare function DialogContent({ className, children, showCloseButton, ...props }: ComponentProps<typeof DialogPrimitive.Content> & {
    showCloseButton?: boolean;
}): import("react").JSX.Element;
declare function DialogHeader({ className, ...props }: ComponentProps<"div">): import("react").JSX.Element;
declare function DialogFooter({ className, showCloseButton, children, ...props }: ComponentProps<"div"> & {
    showCloseButton?: boolean;
}): import("react").JSX.Element;
declare function DialogTitle({ className, ...props }: ComponentProps<typeof DialogPrimitive.Title>): import("react").JSX.Element;
declare function DialogDescription({ className, ...props }: ComponentProps<typeof DialogPrimitive.Description>): import("react").JSX.Element;
export { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogOverlay, DialogPortal, DialogTitle, DialogTrigger, };
