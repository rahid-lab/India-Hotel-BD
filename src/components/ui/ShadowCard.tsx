import type { ReactNode } from "react";

type ShadowCardProps = {
  children: ReactNode;
  className?: string;
  hoverable?: boolean;
};

export default function ShadowCard({
  children,
  className,
  hoverable = true,
}: ShadowCardProps) {
  const classes = [
    "rounded-xl bg-white shadow-card transition-all duration-400 ease-smooth",
    hoverable && "hover:shadow-card-hover",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return <div className={classes}>{children}</div>;
}
