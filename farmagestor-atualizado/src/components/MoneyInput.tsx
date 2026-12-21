import React, { useEffect, useRef, useState } from 'react';
import { cn, formatBRLCashInput, getCurrencyCaretPosition, numberToBRLCashDigits, onlyDigits, parseBRLCashInput } from '../lib/utils';

type MoneyInputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'inputMode' | 'value' | 'defaultValue' | 'onChange'> & {
  value?: string;
  defaultValue?: number | string;
  onValueChange?: (digits: string, numericValue: number) => void;
  wrapperClassName?: string;
  symbolClassName?: string;
  inputClassName?: string;
};

export default function MoneyInput({
  value,
  defaultValue,
  onValueChange,
  wrapperClassName,
  symbolClassName,
  inputClassName,
  className,
  name,
  ...props
}: MoneyInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const isControlled = value !== undefined;
  const [internalDigits, setInternalDigits] = useState(() => numberToBRLCashDigits(defaultValue));
  const digits = isControlled ? onlyDigits(value || '') : internalDigits;

  useEffect(() => {
    if (!isControlled) {
      setInternalDigits(numberToBRLCashDigits(defaultValue));
    }
  }, [defaultValue, isControlled]);

  const commitDigits = (nextDigits: string, caretDigitIndex = nextDigits.length) => {
    const normalizedDigits = onlyDigits(nextDigits).replace(/^0+(?=\d)/, '').slice(0, 12);

    if (!isControlled) {
      setInternalDigits(normalizedDigits);
    }

    onValueChange?.(normalizedDigits, parseBRLCashInput(normalizedDigits));

    requestAnimationFrame(() => {
      const input = inputRef.current;
      if (!input) return;

      const nextDisplayValue = formatBRLCashInput(normalizedDigits);
      const nextCaret = getCurrencyCaretPosition(nextDisplayValue, Math.min(caretDigitIndex, normalizedDigits.length));
      input.setSelectionRange(nextCaret, nextCaret);
    });
  };

  const getSelection = (input: HTMLInputElement) => {
    const start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? start;

    return {
      start: Math.min(onlyDigits(input.value.slice(0, start)).length, digits.length),
      end: Math.min(onlyDigits(input.value.slice(0, end)).length, digits.length)
    };
  };

  const handleBeforeInput = (event: React.FormEvent<HTMLInputElement>) => {
    const inputEvent = event.nativeEvent as InputEvent;
    const nextInput = onlyDigits(inputEvent.data || '');

    if (!nextInput) {
      if (inputEvent.data) {
        event.preventDefault();
      }
      return;
    }

    event.preventDefault();

    const selection = getSelection(event.currentTarget);
    commitDigits(`${digits.slice(0, selection.start)}${nextInput}${digits.slice(selection.end)}`, selection.start + nextInput.length);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    if (event.key === 'Backspace' || event.key === 'Delete') {
      event.preventDefault();

      const selection = getSelection(event.currentTarget);
      let nextStart = selection.start;
      let nextEnd = selection.end;

      if (nextStart === nextEnd) {
        if (event.key === 'Backspace') {
          nextStart = Math.max(0, nextStart - 1);
        } else {
          nextEnd = Math.min(digits.length, nextEnd + 1);
        }
      }

      commitDigits(`${digits.slice(0, nextStart)}${digits.slice(nextEnd)}`, nextStart);
      return;
    }

    if (/^\d$/.test(event.key) || ['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Tab', 'Escape'].includes(event.key)) {
      return;
    }

    event.preventDefault();
  };

  const handlePaste = (event: React.ClipboardEvent<HTMLInputElement>) => {
    const pastedDigits = onlyDigits(event.clipboardData.getData('text'));

    event.preventDefault();

    if (!pastedDigits) return;

    const selection = getSelection(event.currentTarget);
    commitDigits(`${digits.slice(0, selection.start)}${pastedDigits}${digits.slice(selection.end)}`, selection.start + pastedDigits.length);
  };

  return (
    <div className={cn('relative', wrapperClassName)}>
      {name && <input type="hidden" name={name} value={digits ? parseBRLCashInput(digits) : ''} />}
      <span className={cn('absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 font-bold', symbolClassName)}>R$</span>
      <input
        {...props}
        ref={inputRef}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        className={cn('input-field pl-10 text-right tabular-nums', className, inputClassName)}
        placeholder={props.placeholder || '0,00'}
        value={formatBRLCashInput(digits)}
        onBeforeInput={handleBeforeInput}
        onChange={() => undefined}
        onKeyDown={handleKeyDown}
        onPaste={handlePaste}
      />
    </div>
  );
}
