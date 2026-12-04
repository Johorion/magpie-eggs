import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

/* 徽标统一胶囊形，与按钮同一套圆角语言 */
const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full border px-2.5 py-[3px] text-[12px] font-medium leading-relaxed whitespace-nowrap transition-colors focus:outline-none",
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary text-primary-foreground",
        secondary: "border-transparent bg-code text-ink-2",
        destructive: "border-transparent bg-destructive text-destructive-foreground",
        outline: "border-border text-ink-2",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  )
}

export { Badge, badgeVariants }
