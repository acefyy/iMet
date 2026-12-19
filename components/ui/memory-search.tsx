"use client";

import { useRef, type KeyboardEvent, type RefObject } from "react";
import { RiCloseLine, RiSearchLine } from "@remixicon/react";
import { Input } from "@/components/base/input/input";
import { AppButton } from "@/components/ui/actions";

interface MemorySearchProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onClear?: () => void;
  onEnter?: () => void;
  inputRef?: RefObject<HTMLInputElement | null>;
}

export function MemorySearch({ label, value, onChange, onClear, onEnter, inputRef }: MemorySearchProps) {
  const localRef = useRef<HTMLInputElement>(null);
  const input = inputRef ?? localRef;
  const onKeyDown = onEnter ? (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== input.current || event.key !== "Enter" || event.nativeEvent.isComposing) return;
    event.preventDefault();
    onEnter();
  } : undefined;

  return <div onKeyDown={onKeyDown}><Input ref={input} label={label} type="search" inputDir="auto" autoComplete="off" maxLength={200}
    placeholder="A name, a place, a conversation…" value={value} onChange={onChange} leadingIcon={RiSearchLine}
    fieldClassName="memory-search" trailingAddon={value ? <AppButton iconOnly variant="ghost" leadingIcon={RiCloseLine}
      aria-label="Clear search" onClick={() => {
        if (onClear) onClear(); else onChange("");
        input.current?.focus();
      }} /> : undefined} /></div>;
}
