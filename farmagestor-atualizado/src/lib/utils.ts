import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(value: number) {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value);
}

export function onlyDigits(value: string) {
  return value.replace(/\D/g, '');
}

export function formatBRLCashInput(value: string) {
  const digits = onlyDigits(value).replace(/^0+(?=\d)/, '');

  if (!digits) {
    return '';
  }

  const numericValue = Number(digits) / 100;

  return numericValue.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function parseBRLCashInput(value: string) {
  const digits = onlyDigits(value).replace(/^0+(?=\d)/, '');

  if (!digits) {
    return 0;
  }

  return Number(digits) / 100;
}

export const formatCurrencyInput = formatBRLCashInput;
export const parseCurrencyToNumber = parseBRLCashInput;

export function numberToBRLCashDigits(value?: number | string | null) {
  if (value === undefined || value === null || value === '') {
    return '';
  }

  if (typeof value === 'string' && /\D/.test(value)) {
    return onlyDigits(value).replace(/^0+(?=\d)/, '');
  }

  const numericValue = Number(value);

  if (!Number.isFinite(numericValue) || numericValue <= 0) {
    return '';
  }

  return String(Math.round(numericValue * 100));
}

export function getCurrencyCaretPosition(value: string, digitsBeforeCaret: number) {
  if (digitsBeforeCaret <= 0) {
    return 0;
  }

  let digitsSeen = 0;

  for (let index = 0; index < value.length; index += 1) {
    if (/\d/.test(value[index])) {
      digitsSeen += 1;
    }

    if (digitsSeen >= digitsBeforeCaret) {
      return index + 1;
    }
  }

  return value.length;
}
