"use client";

/* Adapted from Ephemera by KerrShift. MIT License: ./LICENSE. */
import * as React from "react";
import { RiArrowLeftSLine, RiArrowRightSLine } from "@remixicon/react";
import { cx } from "@/utils/cx";

export interface CalendarProps extends Omit<React.HTMLAttributes<HTMLDivElement>, "onSelect" | "defaultValue"> {
  selected?: Date;
  onSelect?: (date: Date) => void;
  defaultMonth?: Date;
  weekStartsOn?: 0 | 1;
  disabled?: (date: Date) => boolean;
  locale?: string;
}

const sameDay = (a?: Date, b?: Date) => !!a && !!b && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
const addDays = (date: Date, amount: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + amount);
const startOfMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth(), 1);
const startOfNextMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth() + 1, 1);

export function Calendar({ selected, onSelect, defaultMonth, weekStartsOn = 1, disabled, locale = "en-US", className, ...props }: CalendarProps) {
  const initial = defaultMonth ?? selected;
  const [month, setMonth] = React.useState<Date | undefined>(initial && startOfMonth(initial));
  const [focus, setFocus] = React.useState<Date | undefined>(selected ?? defaultMonth);
  const [today, setToday] = React.useState<Date>();
  const grid = React.useRef<HTMLDivElement>(null);
  const moved = React.useRef(false);

  React.useEffect(() => {
    const now = new Date();
    setToday(now);
    setMonth((current) => current ?? startOfMonth(now));
    setFocus((current) => current ?? now);
  }, []);

  React.useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    grid.current?.querySelector<HTMLButtonElement>('[tabindex="0"]')?.focus();
  }, [focus]);

  const first = month && startOfMonth(month);
  const offset = first ? (first.getDay() - weekStartsOn + 7) % 7 : 0;
  const days = first ? Array.from({ length: 42 }, (_, index) => addDays(first, index - offset)) : [];
  const weeks = Array.from({ length: 6 }, (_, index) => days.slice(index * 7, index * 7 + 7));
  const weekdays = Array.from({ length: 7 }, (_, index) => new Intl.DateTimeFormat(locale, { weekday: "narrow" }).format(new Date(2024, 0, 7 + weekStartsOn + index)));
  const focusInMonth = !!focus && !!month && focus.getMonth() === month.getMonth() && focus.getFullYear() === month.getFullYear();
  const preferred = focusInMonth ? focus : first;
  const tabbable = preferred && disabled?.(preferred)
    ? days.find((day) => day.getMonth() === month?.getMonth() && !disabled(day))
    : preferred;

  const go = (date: Date) => {
    if (disabled?.(date)) return;
    moved.current = true;
    setFocus(date);
    if (!month || date.getMonth() !== month.getMonth() || date.getFullYear() !== month.getFullYear()) setMonth(startOfMonth(date));
  };

  const onKeyDown = (event: React.KeyboardEvent, date: Date) => {
    const movement: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (event.key in movement) {
      event.preventDefault();
      let next = date;
      for (let attempt = 0; attempt < 42; attempt += 1) {
        next = addDays(next, movement[event.key]);
        if (!disabled?.(next)) { go(next); return; }
      }
    } else if (event.key === "PageUp" || event.key === "PageDown") {
      event.preventDefault();
      const targetMonth = new Date(date.getFullYear(), date.getMonth() + (event.key === "PageUp" ? -1 : 1), 1);
      const target = new Date(targetMonth.getFullYear(), targetMonth.getMonth(), Math.min(date.getDate(), new Date(targetMonth.getFullYear(), targetMonth.getMonth() + 1, 0).getDate()));
      go(target);
    }
  };

  const nav = (delta: number) => {
    if (!month) return;
    const next = new Date(month.getFullYear(), month.getMonth() + delta, 1);
    setMonth(next);
    if (!focus || focus < next || focus >= startOfNextMonth(next)) setFocus(next);
  };

  return <div className={cx("imet-calendar", className)} {...props}>
    <div className="imet-calendar__binding" aria-hidden="true"><span /><span /></div>
    <div className="imet-calendar__heading">
      <button type="button" className="imet-calendar__nav" onClick={() => nav(-1)} aria-label="Previous month"><RiArrowLeftSLine size={20} aria-hidden /></button>
      <div className="imet-calendar__month" aria-live="polite"><strong>{month ? new Intl.DateTimeFormat(locale, { month: "long" }).format(month) : " "}</strong><span>{month?.getFullYear() ?? " "}</span></div>
      <button type="button" className="imet-calendar__nav" onClick={() => nav(1)} aria-label="Next month"><RiArrowRightSLine size={20} aria-hidden /></button>
    </div>
    <div ref={grid} role="grid" aria-label={month ? new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }).format(month) : "Calendar"} className="imet-calendar__grid">
      <div role="row" className="imet-calendar__weekdays">{weekdays.map((weekday, index) => <span key={index} role="columnheader">{weekday}</span>)}</div>
      {weeks.map((week, weekIndex) => <div key={weekIndex} role="row" className="imet-calendar__week">{week.map((date) => {
        const outside = date.getMonth() !== month?.getMonth();
        const isSelected = sameDay(date, selected);
        const isToday = sameDay(date, today);
        const isDisabled = disabled?.(date) ?? false;
        return <div key={`${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`} role="gridcell" aria-selected={isSelected || undefined}>
          <button type="button" tabIndex={sameDay(date, tabbable) ? 0 : -1} disabled={isDisabled} onClick={() => { setFocus(date); onSelect?.(date); }} onKeyDown={(event) => onKeyDown(event, date)} aria-label={new Intl.DateTimeFormat(locale, { dateStyle: "full" }).format(date)} aria-current={isToday ? "date" : undefined} className={cx("imet-calendar__day", outside && "is-outside", date.getDay() === 0 && !outside && "is-sunday", isToday && "is-today", isSelected && "is-selected")}>
            {date.getDate()}
            {isSelected && <svg viewBox="0 0 40 40" aria-hidden="true" className="imet-calendar__circle">
              <path d="M22 5 C9 4 3 13 5 23 C7 33 20 37 29 33 C37 29 38 17 32 10 C27 5 18 4 12 8" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
            </svg>}
          </button>
        </div>;
      })}</div>)}
    </div>
  </div>;
}
