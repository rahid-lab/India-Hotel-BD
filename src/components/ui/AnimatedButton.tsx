"use client";

import { motion, type Variants } from "framer-motion";
import { Loader2 } from "lucide-react";
import type { ButtonHTMLAttributes, MouseEventHandler, ReactNode } from "react";

type ButtonVariant = "primary" | "secondary" | "outline" | "danger" | "ghost";
type ButtonSize = "sm" | "md" | "lg";

type AnimatedButtonProps = {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  disabled?: boolean;
  children: ReactNode;
  onClick?: MouseEventHandler<HTMLButtonElement>;
  className?: string;
  type?: ButtonHTMLAttributes<HTMLButtonElement>["type"];
};

const variantClasses: Record<ButtonVariant, { base: string; hover: string }> = {
  primary: {
    base: "bg-blue-700 text-white",
    hover: "hover:bg-blue-800",
  },
  secondary: {
    base: "bg-emerald-600 text-white",
    hover: "hover:bg-emerald-700",
  },
  outline: {
    base: "border-2 border-blue-700 text-blue-700",
    hover: "hover:bg-blue-50 hover:border-blue-800",
  },
  danger: {
    base: "bg-red-600 text-white",
    hover: "hover:bg-red-700",
  },
  ghost: {
    base: "text-blue-700",
    hover: "hover:bg-blue-50",
  },
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: "px-4 py-2 text-sm",
  md: "px-6 py-3 text-base",
  lg: "px-8 py-4 text-lg",
};

const buttonMotionVariants: Variants = {
  rest: { scale: 1 },
  hover: { scale: 1.02 },
  tap: { scale: 0.98 },
};

const shineMotionVariants: Variants = {
  rest: { x: "-150%", opacity: 0 },
  hover: {
    x: ["-150%", "250%"],
    opacity: [0, 0.65, 0],
    transition: { duration: 0.7, ease: "easeInOut" },
  },
  tap: { x: "-150%", opacity: 0 },
};

export default function AnimatedButton({
  variant = "primary",
  size = "md",
  loading = false,
  disabled = false,
  children,
  onClick,
  className,
  type = "button",
}: AnimatedButtonProps) {
  const isDisabled = disabled || loading;
  const hasShine = variant === "primary" || variant === "secondary";
  const classes = [
    "relative inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-all duration-250 ease-smooth",
    variantClasses[variant].base,
    !isDisabled && variantClasses[variant].hover,
    sizeClasses[size],
    isDisabled ? "cursor-not-allowed opacity-50 shadow-none" : "shadow-button hover:shadow-button-hover",
    hasShine && "overflow-hidden",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <motion.button
      type={type}
      className={classes}
      onClick={onClick}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      variants={buttonMotionVariants}
      initial="rest"
      whileHover={isDisabled ? undefined : "hover"}
      whileTap={isDisabled ? undefined : "tap"}
    >
      {hasShine && (
        <motion.span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 z-0 w-1/3 -skew-x-12 bg-gradient-to-r from-transparent via-white/25 to-transparent"
          variants={shineMotionVariants}
        />
      )}
      <span className="relative z-10 inline-flex items-center justify-center gap-2">
        {loading && <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />}
        {children}
      </span>
    </motion.button>
  );
}
