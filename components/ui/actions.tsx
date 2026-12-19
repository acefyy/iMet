import Link from "@/components/shell/navigation-link";
import type { ButtonLinkProps, ButtonProps } from "@/components/base/buttons/button";
import { Button, buttonClasses } from "@/components/ephemera/button";
import { directionalIconClass } from "@/utils/directional-icon";
import { cx } from "@/utils/cx";

const sizes = { medium: "md", small: "sm", xs: "sm" } as const;

const variants = { primary: "ink", secondary: "paper", ghost: "ghost", danger: "danger" } as const;

export function AppButton({ className, variant = "primary", leadingIcon: Leading, trailingIcon: Trailing, children, size = "medium", iconOnly, ...props }: ButtonProps) {
  return <Button {...props} variant={variants[variant]} size={iconOnly ? "icon" : sizes[size]} data-variant={variant} className={cx("imet-button", iconOnly && "imet-icon-button", className)}>
    {Leading && <Leading className={directionalIconClass(Leading)} aria-hidden />}
    {!iconOnly && children}
    {!iconOnly && Trailing && <Trailing className={directionalIconClass(Trailing)} aria-hidden />}
  </Button>;
}

export function AppLink({ children, className, size = "medium", variant = "primary", leadingIcon: Leading, trailingIcon: Trailing, href = "/", ...props }: Omit<ButtonLinkProps, "ref" | "iconOnly">) {
  return <Link {...props} href={href} data-variant={variant} className={buttonClasses(variants[variant], sizes[size], cx("imet-button", className))}>
    {Leading && <Leading className={directionalIconClass(Leading)} aria-hidden />}{children}{Trailing && <Trailing className={directionalIconClass(Trailing)} aria-hidden />}
  </Link>;
}
