/* Adapted from Ephemera by KerrShift. Copyright (c) 2026 KerrShift. MIT License: ./LICENSE. */
import type { ButtonHTMLAttributes, Ref } from "react";
import { cx } from "@/utils/cx";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "ink" | "paper" | "ghost" | "danger";
  size?: "sm" | "md" | "lg" | "icon";
  ref?: Ref<HTMLButtonElement>;
}

export function Button({ variant = "ink", size = "md", className, type = "button", ...props }: ButtonProps) {
  return <button type={type} className={cx("ephemera-button", `ephemera-button--${variant}`, `ephemera-button--${size}`, className)} {...props} />;
}
