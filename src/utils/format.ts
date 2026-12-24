import dayjs from 'dayjs';
import { currencies, usePreferencesStore } from 'src/store/usePreferencesStore';

export type InputNumberValue = string | number | null | undefined;

function processInput(inputValue: InputNumberValue): number | null {
  if (inputValue == null || inputValue === '' || Number.isNaN(Number(inputValue))) return null;
  return Number(inputValue);
}

export function getCurrencyConfig() {
  const { currencyCode } = usePreferencesStore.getState();
  return currencies.find((c) => c.code === currencyCode) || currencies[0];
}

export function getNumberFormatLocale(): string {
  const { numberFormat } = usePreferencesStore.getState();
  return numberFormat === 'dot-comma' ? 'pt-BR' : 'en-US';
}

export function fNumber(inputValue: InputNumberValue, options?: Intl.NumberFormatOptions): string {
  const number = processInput(inputValue);
  if (number === null) return '';

  const style = usePreferencesStore.getState().numberFormat;
  const fixed = number.toFixed(options?.minimumFractionDigits ?? 2);
  const [intPart, decPart] = fixed.split('.');

  if (style === 'dot-comma') {
    const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return decPart ? `${formattedInt},${decPart}` : formattedInt;
  } else {
    const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return decPart ? `${formattedInt}.${decPart}` : formattedInt;
  }
}

export function fCurrency(inputValue: InputNumberValue): string {
  const number = processInput(inputValue);
  if (number === null) return '';
  const { symbol } = getCurrencyConfig();
  return `${symbol} ${fNumber(number, { minimumFractionDigits: 2 })}`;
}

export function fNumberToCurrency(inputValue: InputNumberValue): string {
  return fCurrency(inputValue);
}

export function fShortenNumber(inputValue: InputNumberValue): string {
  const number = processInput(inputValue);
  if (number === null) return '';
  const abs = Math.abs(number);
  if (abs >= 1_000_000) {
    return `${(number / 1_000_000).toFixed(1)}m`;
  }
  if (abs >= 1_000) {
    return `${(number / 1_000).toFixed(1)}k`;
  }
  return number.toFixed(0);
}

export function parseLocalDate(date: string | Date): dayjs.Dayjs {
  if (typeof date === 'string') {
    const match = date.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (match) {
      return dayjs(new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
    }
  }
  return dayjs(date);
}

export function fDate(date: string | Date | null | undefined): string {
  if (!date) return '';
  const { dateFormat } = usePreferencesStore.getState();
  const d = parseLocalDate(date);
  if (!d.isValid()) return String(date);
  return d.format(dateFormat);
}

export function getContrastColor(hexColor: string): string {
  if (!hexColor || hexColor.length < 7) return '#FFFFFF';
  const r = parseInt(hexColor.substring(1, 3), 16);
  const g = parseInt(hexColor.substring(3, 5), 16);
  const b = parseInt(hexColor.substring(5, 7), 16);
  const yiq = (r * 299 + g * 587 + b * 114) / 1000;
  return yiq >= 128 ? '#1F2937' : '#FFFFFF';
}

export function hexWithAlpha(hex: string, alpha: number): string {
  if (!hex || !hex.startsWith('#') || hex.length < 7) return `rgba(24, 119, 242, ${alpha})`;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function getGoalDeadlineCount(deadline: number | string): number {
  const parsedDeadline = Number(deadline);
  return Number.isNaN(parsedDeadline) ? 0 : parsedDeadline;
}

export function getGoalDeadlineInMonths(deadline: number | string, monthYear: boolean): number {
  const count = getGoalDeadlineCount(deadline);
  return monthYear ? count : count * 12;
}

export function formatGoalDeadline(
  t: (key: string, options?: Record<string, unknown>) => string,
  deadline: number | string,
  monthYear: boolean
): string {
  const count = getGoalDeadlineCount(deadline);
  if (monthYear) {
    const unit = t(count === 1 ? 'settings.goals.time.month' : 'settings.goals.time.months');
    return `${count} ${unit.toLowerCase()}`;
  }
  const unit = t(count === 1 ? 'settings.goals.time.year' : 'settings.goals.time.years');
  return `${count} ${unit.toLowerCase()}`;
}

export function getEffectivePaidInstallments(
  realPaidInstallments: number,
  totalInstallments: number,
  selectedMonth: number,
  selectedYear: number,
  startDate?: string | Date | null,
  paymentDay?: number,
  creditCard?: DebtCreditCardSchedule | null
): number {
  if (startDate) {
    const first = getFirstInstallmentMonthInfo(
      realPaidInstallments,
      paymentDay ?? 1,
      startDate,
      creditCard
    );
    const monthsSinceFirst =
      (selectedYear - first.year) * 12 + (selectedMonth - 1 - first.month);
    if (monthsSinceFirst < 0) return 0;
    const projectedBeforeSelected = Math.min(totalInstallments, monthsSinceFirst);
    const maxUpToSelected = Math.min(totalInstallments, monthsSinceFirst + 1);
    return Math.max(
      projectedBeforeSelected,
      Math.min(realPaidInstallments, maxUpToSelected)
    );
  }

  const now = new Date();
  const offsetFromNow =
    (selectedYear - now.getFullYear()) * 12 + (selectedMonth - 1 - now.getMonth());

  if (offsetFromNow > 0) {
    return Math.min(totalInstallments, realPaidInstallments + offsetFromNow);
  }

  const selectedIndex = realPaidInstallments + offsetFromNow;
  if (selectedIndex < 0) return 0;
  const clampedIndex = Math.min(selectedIndex, totalInstallments);
  return Math.min(realPaidInstallments, clampedIndex);
}

export type DebtCreditCardSchedule = {
  closingDay?: number | null;
  dueDay?: number | null;
};

export function parseDebtStartDate(startDate?: string | Date | null): Date | null {
  if (!startDate) return null;
  if (startDate instanceof Date) {
    return Number.isNaN(startDate.getTime()) ? null : startDate;
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(startDate);
  if (match) {
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  }
  const parsed = new Date(startDate);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function getFirstInstallmentMonthInfo(
  realPaidInstallments: number,
  paymentDay: number,
  startDate?: string | Date | null,
  creditCard?: DebtCreditCardSchedule | null
): { year: number; month: number; paymentDay: number } {
  const parsedStart = parseDebtStartDate(startDate);
  if (!parsedStart) {
    const now = new Date();
    const fallback = new Date(now.getFullYear(), now.getMonth() - realPaidInstallments, 1);
    return {
      year: fallback.getFullYear(),
      month: fallback.getMonth(),
      paymentDay: creditCard?.dueDay ?? paymentDay,
    };
  }

  const startYear = parsedStart.getFullYear();
  const startMonth = parsedStart.getMonth();
  const startDay = parsedStart.getDate();

  let startMonthOffset = 0;
  let effectivePaymentDay = paymentDay;

  if (creditCard) {
    const closingDay = creditCard.closingDay ?? null;
    const dueDay = creditCard.dueDay ?? paymentDay;
    effectivePaymentDay = dueDay;

    const invoiceCloseOffset = closingDay != null && startDay >= closingDay ? 1 : 0;
    const dueAfterCloseOffset = closingDay != null && dueDay < closingDay ? 1 : 0;
    startMonthOffset = invoiceCloseOffset + dueAfterCloseOffset;
  }

  const first = new Date(startYear, startMonth + startMonthOffset, 1);
  return {
    year: first.getFullYear(),
    month: first.getMonth(),
    paymentDay: effectivePaymentDay,
  };
}

export function getInstallmentDate(
  index: number,
  realPaidInstallments: number,
  paymentDay: number,
  startDate?: string | Date | null,
  creditCard?: DebtCreditCardSchedule | null
): string {
  const first = getFirstInstallmentMonthInfo(realPaidInstallments, paymentDay, startDate, creditCard);
  const targetMonth = first.month + index;
  const lastDayOfTargetMonth = new Date(first.year, targetMonth + 1, 0).getDate();
  const clampedDay = Math.min(Math.max(1, first.paymentDay), lastDayOfTargetMonth);
  const date = new Date(first.year, targetMonth, clampedDay);
  return fDate(date);
}

const TRANSLATABLE_PREFIXES = [
  'group.transfer.sent_to|',
  'transfer.sent_to|',
  'transfer.received_from|',
  'deposit.salary|',
];

export function translateTransactionDescription(
  t: (key: string, options?: Record<string, unknown>) => string,
  description: string,
  isTranslatable?: boolean
): string {
  if (!description) return '';
  const hasKnownPipePrefix = TRANSLATABLE_PREFIXES.some((prefix) =>
    description.startsWith(prefix)
  );
  if (!isTranslatable && !hasKnownPipePrefix) {
    return description;
  }

  if (description.includes('|')) {
    const [key, ...rest] = description.split('|');
    const arg = rest.join('|');
    const resolvedName =
      key === 'group.transfer.sent_to' ? arg : arg ? t(arg) : '';
    return arg ? t(key, { name: resolvedName }) : t(key);
  }

  return t(description);
}
