import Link from "@/components/shell/navigation-link";
import { Button, buttonStyles, type ButtonProps, type ButtonLinkProps } from "@/components/base/buttons/button";
import { cx } from "@/utils/cx";

export function AppButton({ className, variant = "primary", ...props }: ButtonProps) {
  return <Button {...props} variant={variant} data-variant={variant} className={cx("imet-button", props.iconOnly && "imet-icon-button", className)} />;
}

export function AppLink({ children, className, variant = "primary", leadingIcon: Leading, trailingIcon: Trailing, href = "/", ...props }: Omit<ButtonLinkProps, "ref" | "iconOnly" | "size">) {
  return <Link {...props} href={href} data-variant={variant} className={cx(buttonStyles.base, buttonStyles.size.medium, buttonStyles.variant[variant], "imet-button", className)}>
    {Leading && <Leading aria-hidden />}{children}{Trailing && <Trailing aria-hidden />}
  </Link>;
}
