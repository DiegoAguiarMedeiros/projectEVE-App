import { TFunction } from 'i18next';
import { fCurrency, fDate } from 'src/utils/format';
import { SyncConflictDTO } from 'src/offline/types';

export type ConflictValueTone = 'success' | 'warning' | 'error' | 'info' | 'default';

export interface FormattedConflictValue {
  text: string;
  tone?: ConflictValueTone;
  colorDot?: string;
}

export interface ConflictRecordChip {
  key: string;
  label: string;
  colorDot?: string;
  tone?: ConflictValueTone;
  icon:
    | 'amount'
    | 'envelope'
    | 'date'
    | 'payment'
    | 'card'
    | 'status'
    | 'type'
    | 'type_debit'
    | 'type_credit';
  paymentMethodKey?: string;
}

export interface EnvelopeLookupItem {
  id: string;
  name: string;
  color?: string;
}

export interface CreditCardLookupItem {
  id: string;
  name: string;
  flag?: string;
}

export interface ConflictFormatContext {
  t: TFunction;
  envelopesMap?: Record<string, EnvelopeLookupItem>;
  cardsMap?: Record<string, CreditCardLookupItem>;
}

const CURRENCY_FIELDS = new Set([
  'amount',
  'amountTotal',
  'fixedAmount',
  'totalIncomeProcessed',
]);

const DATE_FIELDS = new Set(['date', 'startDate']);

const SKIP_FIELDS = new Set([
  'id',
  'userId',
  'version',
  'entries',
  'splits',
  'createdAt',
  'updatedAt',
  'deletedAt',
]);

export function getStatusTone(status: string): ConflictValueTone {
  const normalized = status.toLowerCase();
  if (normalized.includes('completed') || normalized.includes('paid')) {
    return 'success';
  }
  if (normalized.includes('pending')) {
    return 'warning';
  }
  if (normalized.includes('overdue') || normalized.includes('cancelled')) {
    return 'error';
  }
  return 'default';
}

export function formatConflictFieldValue(
  field: string,
  value: unknown,
  ctx: ConflictFormatContext
): FormattedConflictValue {
  const { t, envelopesMap, cardsMap } = ctx;

  if (value === undefined || value === null || value === '') {
    return { text: t('sync.values.none') };
  }

  if (typeof value === 'boolean') {
    return { text: value ? t('sync.values.yes') : t('sync.values.no') };
  }

  if (CURRENCY_FIELDS.has(field)) {
    const formatted = fCurrency(value as string | number);
    return { text: formatted || String(value) };
  }

  if (field === 'percentage') {
    const num = Number(value);
    return { text: Number.isNaN(num) ? String(value) : `${num}%` };
  }

  if (DATE_FIELDS.has(field)) {
    const formatted = fDate(String(value));
    return { text: formatted || String(value) };
  }

  if (field === 'status') {
    const raw = String(value);
    const tone = getStatusTone(raw);
    if (raw.startsWith('transaction.status.')) {
      return { text: t(raw, raw.replace('transaction.status.', '')), tone };
    }
    if (raw.startsWith('debt.status.')) {
      const suffix = raw.replace('debt.status.', '');
      return { text: t(`sync.values.debt_status_${suffix}`, t(raw, suffix)), tone };
    }
    return {
      text: t(`transaction.status.${raw}`, t(`sync.values.debt_status_${raw}`, raw)),
      tone,
    };
  }

  if (field === 'paymentMethod') {
    const raw = String(value);
    const key = raw.startsWith('envelope.transaction.payment_method.')
      ? raw
      : `envelope.transaction.payment_method.${raw}`;
    const fallback = raw.replace(/^envelope\.transaction\.payment_method\./, '');
    return {
      text: t(key, fallback),
    };
  }

  if (field === 'envelopeId') {
    const id = String(value);
    const env = envelopesMap?.[id];
    if (env) {
      return { text: t(env.name, env.name), colorDot: env.color };
    }
    return { text: id.length > 10 ? `${id.slice(0, 8)}…` : id };
  }

  if (field === 'creditCardId') {
    const id = String(value);
    const card = cardsMap?.[id];
    if (card) {
      return { text: card.flag ? `${card.name} (${card.flag})` : card.name };
    }
    return { text: id.length > 10 ? `${id.slice(0, 8)}…` : id };
  }

  if (field === 'type') {
    const raw = String(value).toLowerCase();
    if (raw === 'debit') return { text: t('sync.values.type_debit'), tone: 'error' };
    if (raw === 'credit') return { text: t('sync.values.type_credit'), tone: 'success' };
    if (raw === 'both') return { text: t('sync.values.type_both') };
    return { text: String(value) };
  }

  if (field === 'allocationType') {
    const raw = String(value).toLowerCase();
    if (raw === 'percentage') return { text: t('sync.values.alloc_percentage') };
    if (raw === 'fixed') return { text: t('sync.values.alloc_fixed') };
    return { text: String(value) };
  }

  if (field === 'debtType') {
    const raw = String(value);
    return { text: t(`sync.values.debt_type_${raw}`, raw) };
  }

  if (field === 'month' || field === 'referenceMonth') {
    const num = Number(value);
    if (!Number.isNaN(num) && num >= 1 && num <= 12) {
      return { text: String(num).padStart(2, '0') };
    }
    return { text: String(value) };
  }

  if (field === 'color') {
    const hex = String(value);
    return { text: hex, colorDot: hex.startsWith('#') ? hex : undefined };
  }

  if (typeof value === 'object') {
    return { text: JSON.stringify(value) };
  }

  return { text: String(value) };
}

export function getConflictRecordTitle(
  conflict: SyncConflictDTO,
  t: TFunction
): string {
  const snap =
    conflict.autoMergedSnapshot ||
    conflict.localSnapshot ||
    conflict.remoteSnapshot ||
    conflict.baseSnapshot;
  if (snap?.description) {
    const desc = String(snap.description);
    if (snap.isTranslatable || desc.includes('|')) {
      const [key, arg] = desc.split('|');
      return arg ? t(key, { name: t(arg, arg) }) : t(key, desc);
    }
    return desc;
  }
  if (snap?.name) {
    const name = String(snap.name);
    return t(name, name);
  }
  return t(`sync.entities.${conflict.entityType}`, conflict.entityType);
}

export function getConflictDisplayFields(conflict: SyncConflictDTO): string[] {
  if (conflict.conflictingFields && conflict.conflictingFields.length > 0) {
    return conflict.conflictingFields;
  }

  if (
    conflict.conflictKind === 'MODIFY_DELETE' &&
    conflict.baseSnapshot &&
    conflict.localSnapshot
  ) {
    const changed: string[] = [];
    for (const k of Object.keys(conflict.localSnapshot)) {
      if (SKIP_FIELDS.has(k)) continue;
      if (
        JSON.stringify(conflict.baseSnapshot[k]) !==
        JSON.stringify(conflict.localSnapshot[k])
      ) {
        changed.push(k);
      }
    }
    if (changed.length > 0) return changed;
  }

  if (
    conflict.conflictKind === 'DELETE_MODIFY' &&
    conflict.baseSnapshot &&
    conflict.remoteSnapshot
  ) {
    const changed: string[] = [];
    for (const k of Object.keys(conflict.remoteSnapshot)) {
      if (SKIP_FIELDS.has(k)) continue;
      if (
        JSON.stringify(conflict.baseSnapshot[k]) !==
        JSON.stringify(conflict.remoteSnapshot[k])
      ) {
        changed.push(k);
      }
    }
    if (changed.length > 0) return changed;
  }

  const keys = new Set<string>();
  for (const src of [
    conflict.baseSnapshot,
    conflict.localSnapshot,
    conflict.remoteSnapshot,
  ]) {
    if (!src) continue;
    for (const k of Object.keys(src)) {
      if (!SKIP_FIELDS.has(k)) keys.add(k);
    }
  }
  return Array.from(keys);
}

export function extractRecordSummaryChips(
  conflict: SyncConflictDTO,
  ctx: ConflictFormatContext
): ConflictRecordChip[] {
  const snap =
    conflict.autoMergedSnapshot ||
    conflict.localSnapshot ||
    conflict.remoteSnapshot ||
    conflict.baseSnapshot;
  if (!snap) return [];

  const chips: ConflictRecordChip[] = [];

  if (snap.amount !== undefined && snap.amount !== null && snap.amount !== '') {
    const val = formatConflictFieldValue('amount', snap.amount, ctx);
    chips.push({ key: 'amount', label: val.text, icon: 'amount' });
  } else if (
    snap.fixedAmount !== undefined &&
    snap.fixedAmount !== null &&
    snap.fixedAmount !== ''
  ) {
    const val = formatConflictFieldValue('fixedAmount', snap.fixedAmount, ctx);
    chips.push({ key: 'fixedAmount', label: val.text, icon: 'amount' });
  } else if (
    snap.totalIncomeProcessed !== undefined &&
    snap.totalIncomeProcessed !== null &&
    snap.totalIncomeProcessed !== ''
  ) {
    const val = formatConflictFieldValue(
      'totalIncomeProcessed',
      snap.totalIncomeProcessed,
      ctx
    );
    chips.push({ key: 'totalIncomeProcessed', label: val.text, icon: 'amount' });
  }

  if (snap.envelopeId) {
    const val = formatConflictFieldValue('envelopeId', snap.envelopeId, ctx);
    if (ctx.envelopesMap?.[String(snap.envelopeId)]) {
      chips.push({
        key: 'envelopeId',
        label: val.text,
        colorDot: val.colorDot,
        icon: 'envelope',
      });
    }
  }

  if (snap.date) {
    const val = formatConflictFieldValue('date', snap.date, ctx);
    chips.push({ key: 'date', label: val.text, icon: 'date' });
  } else if (snap.referenceMonth && snap.referenceYear) {
    const m = String(snap.referenceMonth).padStart(2, '0');
    chips.push({
      key: 'refDate',
      label: `${m}/${snap.referenceYear}`,
      icon: 'date',
    });
  } else if (snap.month && snap.year) {
    const m = String(snap.month).padStart(2, '0');
    chips.push({ key: 'monthYear', label: `${m}/${snap.year}`, icon: 'date' });
  } else if (snap.startDate) {
    const val = formatConflictFieldValue('startDate', snap.startDate, ctx);
    chips.push({ key: 'startDate', label: val.text, icon: 'date' });
  }

  if (snap.paymentMethod) {
    const raw = String(snap.paymentMethod);
    const paymentMethodKey = raw.startsWith('envelope.transaction.payment_method.')
      ? raw
      : `envelope.transaction.payment_method.${raw}`;
    const val = formatConflictFieldValue('paymentMethod', snap.paymentMethod, ctx);
    chips.push({
      key: 'paymentMethod',
      label: val.text,
      icon: 'payment',
      paymentMethodKey,
    });
  }

  if (snap.creditCardId && ctx.cardsMap?.[String(snap.creditCardId)]) {
    const val = formatConflictFieldValue('creditCardId', snap.creditCardId, ctx);
    chips.push({ key: 'creditCardId', label: val.text, icon: 'card' });
  }

  if (snap.type) {
    const rawType = String(snap.type).toLowerCase();
    const val = formatConflictFieldValue('type', snap.type, ctx);
    chips.push({
      key: 'type',
      label: val.text,
      tone: val.tone,
      icon:
        rawType === 'debit'
          ? 'type_debit'
          : rawType === 'credit'
          ? 'type_credit'
          : 'type',
    });
  }

  if (
    snap.status &&
    conflict.conflictKind !== 'FIELD_COLLISION' &&
    !conflict.conflictingFields?.includes('status')
  ) {
    const val = formatConflictFieldValue('status', snap.status, ctx);
    chips.push({
      key: 'status',
      label: val.text,
      tone: val.tone,
      icon: 'status',
    });
  }

  return chips;
}

export interface BudgetReallocationContext {
  targetEnvelopeId: string;
  year: number;
  month: number;
  requiredDelta: number;
}

export function extractBudgetReallocationContext(
  conflict: SyncConflictDTO,
  fallbackYear?: number,
  fallbackMonth?: number
): BudgetReallocationContext | null {
  if (
    conflict.conflictKind !== 'DOMAIN_RULE' ||
    conflict.errorCode !== 'errors.transactions.exceeds_budget'
  ) {
    return null;
  }

  const merged = {
    ...(conflict.baseSnapshot || {}),
    ...(conflict.remoteSnapshot || {}),
    ...(conflict.localSnapshot || {}),
    ...(conflict.autoMergedSnapshot || {}),
  };

  if (!merged.envelopeId) {
    return null;
  }

  const now = new Date();
  let year = fallbackYear ?? now.getFullYear();
  let month = fallbackMonth ?? now.getMonth() + 1;

  if (
    Number(merged.referenceYear) > 0 &&
    Number(merged.referenceMonth) >= 1 &&
    Number(merged.referenceMonth) <= 12
  ) {
    year = Number(merged.referenceYear);
    month = Number(merged.referenceMonth);
  } else if (typeof merged.date === 'string') {
    const match = merged.date.match(/^(\d{4})-(\d{1,2})-/);
    if (match) {
      const parsedYear = Number(match[1]);
      const parsedMonth = Number(match[2]);
      if (parsedYear > 0 && parsedMonth >= 1 && parsedMonth <= 12) {
        year = parsedYear;
        month = parsedMonth;
      }
    }
  }

  const round2 = (n: number) => Math.round(n * 100) / 100;
  const nextAmount = Number(
    conflict.autoMergedSnapshot?.amount ??
      conflict.localSnapshot?.amount ??
      conflict.remoteSnapshot?.amount ??
      conflict.baseSnapshot?.amount ??
      0
  );
  const prevSnap = conflict.remoteSnapshot || conflict.baseSnapshot;
  const prevAmount = Number(prevSnap?.amount ?? 0);
  const prevCompleted = prevSnap?.status === 'transaction.status.completed';
  const nextStatus =
    conflict.autoMergedSnapshot?.status ??
    conflict.localSnapshot?.status ??
    prevSnap?.status;
  const nextCompleted = nextStatus === 'transaction.status.completed';

  let requiredDelta: number;
  if (conflict.action === 'CREATE') {
    requiredDelta = Math.max(0, round2(nextAmount));
  } else {
    const oldCompleted = prevCompleted ? prevAmount : 0;
    const newCompleted = nextCompleted ? nextAmount : 0;
    const delta = round2(newCompleted - oldCompleted);
    requiredDelta = delta > 0 ? delta : Math.max(0, round2(nextAmount));
  }

  return {
    targetEnvelopeId: String(merged.envelopeId),
    year,
    month,
    requiredDelta,
  };
}
