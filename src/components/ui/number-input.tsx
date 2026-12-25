"use client";

import { useId, useState } from "react";

import { parseDecimalInput } from "@/lib/format";

import { Input, type InputProps } from "./input";
import { formatDraft, rangeMessage, roundToPrecision, stepPrecision, stepValue } from "./number-utils";

export interface NumberInputProps extends Omit<
  InputProps,
  "value" | "defaultValue" | "onChange" | "type" | "min" | "max" | "step" | "suffix" | "inputMode"
> {
  value?: number | null;
  defaultValue?: number | null;
  /** Called with the parsed number while typing (`null` when empty) and with the rounded value on blur. */
  onValueChange?: (value: number | null) => void;
  min?: number;
  max?: number;
  /** Step for ↑/↓ keys (default 1). */
  step?: number;
  /** Maximum fraction digits kept on blur (default: precision of `step`, at least 1 when step < 1). */
  decimals?: number;
  /** Unit shown inside the field, e.g. "g", "kcal", "kg". */
  unit?: React.ReactNode;
  /** Off where the form words the range error itself. */
  showRangeError?: boolean;
}

/**
 * Numeric text field for German users: accepts "1,5" as well as "1.5" (parsed by
 * `parseDecimalInput` from `@/lib/format`), shows the
 * numeric keypad on mobile (`inputMode="decimal"`). A typed value outside min/max stays as
 * typed and is reported below the field (callers must not submit it). Supports
 * ↑/↓ stepping and an inline unit suffix. Works controlled, uncontrolled and with
 * react-hook-form (`value` / `onValueChange` / `onBlur` / `ref`).
 */
function NumberInput({
  value: valueProp,
  defaultValue = null,
  onValueChange,
  min,
  max,
  step = 1,
  decimals: decimalsProp,
  unit,
  onBlur,
  onKeyDown,
  placeholder,
  showRangeError = true,
  ...props
}: NumberInputProps) {
  const decimals = decimalsProp ?? stepPrecision(step);
  const isControlled = valueProp !== undefined;
  const [internal, setInternal] = useState<number | null>(defaultValue);
  const value = isControlled ? (valueProp ?? null) : internal;
  const [draft, setDraft] = useState(() => formatDraft(value, decimals));

  // Sync external changes (reset, programmatic updates) without clobbering what the user is typing.
  const [prevValue, setPrevValue] = useState(value);
  if (value !== prevValue) {
    setPrevValue(value);
    if (value !== parseDecimalInput(draft)) setDraft(formatDraft(value, decimals));
  }

  // Only once the field is left: "8" on the way to "80" is not a mistake.
  const [focused, setFocused] = useState(false);
  const outOfRange = focused
    ? null
    : rangeMessage(value, { min, max, unit: typeof unit === "string" ? unit : "" });
  const errorId = useId();

  const emit = (next: number | null) => {
    if (!isControlled) setInternal(next);
    onValueChange?.(next);
  };

  return (
    <>
      <Input
        type="text"
        inputMode={decimals === 0 && !(min === undefined || min < 0) ? "numeric" : "decimal"}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="done"
        placeholder={placeholder}
        suffix={unit}
        className="tabular"
        {...props}
        {...(outOfRange && { "aria-invalid": true })}
        {...(outOfRange && showRangeError && { "aria-describedby": errorId })}
        value={draft}
        onChange={(event) => {
          // A leading minus stays visible: dropping it would turn "-5" into a different number.
          const next = event.target.value.replace(/[^\d.,\-]/g, "").replace(/(?!^)-/g, "");
          setDraft(next);
          if (next.trim() === "") {
            if (value !== null) emit(null);
            return;
          }
          const parsed = parseDecimalInput(next);
          if (parsed !== null && parsed !== value) emit(parsed);
        }}
        onFocus={(event) => {
          setFocused(true);
          props.onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          const parsed = parseDecimalInput(draft);
          if (parsed === null) {
            setDraft("");
            if (value !== null) emit(null);
          } else {
            const rounded = roundToPrecision(parsed, decimals);
            setDraft(formatDraft(rounded, decimals));
            if (rounded !== value) emit(rounded);
          }
          onBlur?.(event);
        }}
        onKeyDown={(event) => {
          onKeyDown?.(event);
          if (event.defaultPrevented) return;
          if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
          event.preventDefault();
          const current = parseDecimalInput(draft) ?? value ?? min ?? 0;
          const next = stepValue(current, event.key === "ArrowUp" ? 1 : -1, { step, min, max });
          setDraft(formatDraft(next, decimals));
          if (next !== value) emit(next);
        }}
      />
      {outOfRange && showRangeError && (
        <span id={errorId} role="alert" className="block text-body-sm font-normal text-destructive">
          {outOfRange}
        </span>
      )}
    </>
  );
}

/**
 * Adapter for react-hook-form: `<NumberInput {...numberFieldProps(field)} />`.
 * Maps RHF's `onChange` to `onValueChange` and keeps `ref`/`onBlur`/`name`.
 */
function numberFieldProps(field: {
  value: unknown;
  onChange: (value: number | null) => void;
  onBlur: () => void;
  name: string;
  ref: React.Ref<HTMLInputElement>;
  disabled?: boolean;
}) {
  return {
    value: typeof field.value === "number" ? field.value : null,
    onValueChange: field.onChange,
    onBlur: field.onBlur,
    name: field.name,
    ref: field.ref,
    disabled: field.disabled,
  };
}

export { NumberInput, numberFieldProps };
