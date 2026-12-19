"use client";

/* Adapted from Ephemera by KerrShift. MIT License: ./LICENSE. */
import { useId, useRef, useState } from "react";
import { Popover } from "radix-ui";
import { RiCalendarLine, RiCloseLine } from "@remixicon/react";
import { AppButton } from "@/components/ui/actions";
import { Calendar } from "./calendar";

interface DatePickerProps {
  label: string;
  value?: Date;
  onChange: (date?: Date) => void;
  disabled?: (date: Date) => boolean;
  locale?: string;
  placeholder?: string;
}

export function DatePicker({ label, value, onChange, disabled, locale = "en-US", placeholder = "Pick a date" }: DatePickerProps) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const date = value?.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });

  return <div className="imet-date-field">
    <label className="form-label" id={`${id}-label`} htmlFor={id}>{label}</label>
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Anchor className="imet-date-shell">
        <Popover.Trigger ref={trigger} type="button" id={id} aria-labelledby={`${id}-label ${id}-value`} className="imet-date-trigger">
          <RiCalendarLine size={18} aria-hidden />
          <span id={`${id}-value`} className={date ? undefined : "muted"}>{date ?? placeholder}</span>
        </Popover.Trigger>
        {value && <AppButton iconOnly variant="ghost" leadingIcon={RiCloseLine} aria-label={`Clear date: ${label}`} onClick={() => {
          onChange(undefined);
          setOpen(false);
          trigger.current?.focus();
        }} />}
      </Popover.Anchor>
      <Popover.Portal>
        <Popover.Content className="imet-date-popover" aria-label={label} align="start" sideOffset={12} collisionPadding={12}
          onOpenAutoFocus={(event) => {
            if (!(event.currentTarget instanceof HTMLElement)) return;
            const day = event.currentTarget.querySelector<HTMLButtonElement>('[role="grid"] button[tabindex="0"]');
            if (day) { event.preventDefault(); day.focus(); }
          }}>
          <Calendar selected={value} defaultMonth={value ?? new Date()} locale={locale} disabled={disabled}
            onSelect={(day) => { onChange(day); setOpen(false); }} />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  </div>;
}
