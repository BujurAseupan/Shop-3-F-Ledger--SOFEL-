import type { ComponentProps } from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-semibold transition-colors cursor-pointer disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B4332] focus-visible:ring-offset-2",
  {
    variants: {
      variant: {
        default: "bg-[#1B4332] text-white hover:bg-[#2D6A4F] shadow-xs",
        destructive: "bg-[#DC2626] text-white hover:bg-[#B91C1C] shadow-xs",
        outline:
          "border border-[#D4DFD8] bg-white text-[#0F172A] hover:bg-[#F1F5F3] hover:text-[#1B4332]",
        secondary:
          "bg-[#E8F5EE] text-[#1B4332] hover:bg-[#D5ECDF]",
        ghost: "text-[#334155] hover:bg-[#F1F5F3] hover:text-[#1B4332]",
        link: "text-[#1B4332] underline-offset-4 hover:underline",
        "destructive-outline":
          "border border-red-200 bg-red-50/60 text-[#DC2626] hover:bg-red-100/80",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-8 rounded-md px-3 text-xs",
        lg: "min-h-11 px-5 py-2.5 text-sm",
        icon: "size-10",
        "icon-sm": "size-8",
        "icon-lg": "size-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export type ButtonProps = ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  };

export function Button({
  className,
  variant,
  size,
  asChild = false,
  type = "button",
  ...props
}: ButtonProps) {
  const Comp = asChild ? Slot : "button";
  return (
    <Comp
      type={asChild ? undefined : type}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { buttonVariants };
