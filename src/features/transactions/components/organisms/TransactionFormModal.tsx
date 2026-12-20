import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import { useAppTheme } from 'src/theme';
import {
  BaseFormModal,
  CurrencyInput,
  DatePickerField,
  FormInput,
} from 'src/shared/ui';
import {
  useCreateTransactions,
  useDeleteTransactions,
  useUpdateTransactions,
} from 'src/features/transactions/api/useTransactionsApi';
import { useListCreditCards } from 'src/features/settings/api/useSettingsApi';
import { useGroups, useTransferGroupFunds } from 'src/features/groups/api/useGroupsApi';
import { useUser } from 'src/features/profile/api/useProfileApi';
import {
  allPaymentMethod,
  Envelopes,
  filterCardsByPaymentMethod,
  PaymentMethod,
  Transactions,
  TransactionSplitInput,
  TransactionsStatus,
} from 'src/types';
import { fCurrency, translateTransactionDescription } from 'src/utils/format';

export interface TransactionFormModalProps {
  visible: boolean;
  onClose: () => void;
  envelopeId: string;
  envelopeBalance?: number;
  envelopes?: Envelopes[];
  showEnvelopeSelector?: boolean;
  defaultCreditCardId?: string;
  hidePaymentMethod?: boolean;
  referenceYear?: number;
  referenceMonth?: number;
  data?: Transactions | null;
  supportsEntries?: boolean;
}

type EntryDraft = {
  id?: string;
  amount: string;
  date: Date;
  note: string;
  status: TransactionsStatus;
  paymentMethod: PaymentMethod;
  creditCardId: string;
};

function parseDateValue(value?: string | null): Date {
  if (!value) return new Date();
  const match = String(value).match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (match) {
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  }
  const d = dayjs(value);
  return d.isValid() ? new Date(d.year(), d.month(), d.date()) : new Date();
}

export const TransactionFormModal: React.FC<TransactionFormModalProps> = ({
  visible,
  onClose,
  envelopeId,
  envelopeBalance,
  envelopes = [],
  showEnvelopeSelector = false,
  defaultCreditCardId,
  hidePaymentMethod = false,
  referenceYear,
  referenceMonth,
  data,
  supportsEntries = true,
}) => {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const createMutation = useCreateTransactions();
  const updateMutation = useUpdateTransactions();
  const deleteMutation = useDeleteTransactions();
  const transferMutation = useTransferGroupFunds();
  const { data: creditCardsData } = useListCreditCards();
  const creditCards = useMemo(() => creditCardsData?.data ?? [], [creditCardsData?.data]);
  const { data: groups = [] } = useGroups();
  const { data: currentUser } = useUser();

  const memberOptions = useMemo(() => {
    const list: Array<{
      key: string;
      groupId: string;
      groupName: string;
      userId: string;
      name: string;
    }> = [];
    for (const group of groups) {
      for (const member of group.members ?? []) {
        if (member.status === 'accepted' && member.userId !== currentUser?.id) {
          list.push({
            key: `${group.id}::${member.userId}`,
            groupId: group.id,
            groupName: group.name,
            userId: member.userId,
            name: member.name,
          });
        }
      }
    }
    return list;
  }, [groups, currentUser?.id]);

  const [isGroupTransfer, setIsGroupTransfer] = useState(false);
  const [selectedMemberKey, setSelectedMemberKey] = useState('');
  const [errMember, setErrMember] = useState<string | null>(null);

  const [splitEnabled, setSplitEnabled] = useState(false);
  const [splitMode, setSplitMode] = useState<'equal' | 'percentage' | 'fixed'>('equal');
  const [selectedSplitKeys, setSelectedSplitKeys] = useState<string[]>([]);
  const [splitValues, setSplitValues] = useState<Record<string, string>>({});
  const [errSplit, setErrSplit] = useState<string | null>(null);

  const [selectedEnvelopeId, setSelectedEnvelopeId] = useState(
    data?.envelopeId || envelopeId || envelopes[0]?.id || ''
  );
  const [errEnvelope, setErrEnvelope] = useState<string | null>(null);

  const effectiveEnvelopeId = showEnvelopeSelector
    ? selectedEnvelopeId
    : envelopeId;

  const selectedEnvelope = useMemo(
    () => envelopes.find((env) => env.id === effectiveEnvelopeId),
    [envelopes, effectiveEnvelopeId]
  );

  const effectiveSupportsEntries = showEnvelopeSelector
    ? selectedEnvelope?.name !== 'debts' && selectedEnvelope?.name !== 'goals'
    : supportsEntries;

  const effectiveEnvelopeBalance = showEnvelopeSelector
    ? selectedEnvelope?.amount
    : envelopeBalance;

  const defaultCardDefaults = useMemo(() => {
    if (!defaultCreditCardId) {
      return {
        paymentMethod: 'envelope.transaction.payment_method.DebitCard' as PaymentMethod,
        creditCardId: creditCards[0]?.id ?? '',
      };
    }
    return {
      paymentMethod: 'envelope.transaction.payment_method.CreditCard' as PaymentMethod,
      creditCardId: defaultCreditCardId,
    };
  }, [defaultCreditCardId, creditCards]);

  const [description, setDescription] = useState('');
  const [entries, setEntries] = useState<EntryDraft[]>([
    {
      amount: '',
      date: new Date(),
      note: '',
      status: 'transaction.status.pending',
      paymentMethod: 'envelope.transaction.payment_method.DebitCard',
      creditCardId: '',
    },
  ]);
  const [status, setStatus] = useState<TransactionsStatus>(
    'transaction.status.pending'
  );
  const [errDesc, setErrDesc] = useState<string | null>(null);
  const [errAmount, setErrAmount] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setSelectedEnvelopeId(
        data?.envelopeId || envelopeId || envelopes[0]?.id || ''
      );
      setErrEnvelope(null);
      setDescription(
        data
          ? translateTransactionDescription(t, data.description, data.isTranslatable)
          : ''
      );
      const fallbackMethod: PaymentMethod =
        data?.paymentMethod ?? defaultCardDefaults.paymentMethod;
      const defaultCardId = defaultCardDefaults.creditCardId;
      if (effectiveSupportsEntries && data?.entries && data.entries.length > 0) {
        setEntries(
          data.entries.map((entry) => ({
            id: entry.id,
            amount: String(entry.amount ?? ''),
            date: parseDateValue(entry.date),
            note: entry.note ?? '',
            status: entry.status ?? data.status ?? 'transaction.status.pending',
            paymentMethod: entry.paymentMethod ?? fallbackMethod,
            creditCardId:
              entry.creditCardId ??
              (entry.paymentMethod ? defaultCardId : data.creditCardId ?? defaultCardId),
          }))
        );
      } else {
        setEntries([
          {
            amount: data?.amount ? String(data.amount) : '',
            date: parseDateValue(data?.date),
            note: '',
            status: data?.status ?? 'transaction.status.pending',
            paymentMethod: fallbackMethod,
            creditCardId: data?.creditCardId ?? defaultCardId,
          },
        ]);
      }
      setStatus(data?.status ?? 'transaction.status.pending');
      setIsGroupTransfer(false);
      setSelectedMemberKey('');
      setErrMember(null);
      setSplitEnabled(false);
      setSplitMode('equal');
      setSelectedSplitKeys([]);
      setSplitValues({});
      setErrSplit(null);
      setErrDesc(null);
      setErrAmount(null);
    }
  }, [
    visible,
    data,
    envelopeId,
    envelopes,
    defaultCardDefaults,
    effectiveSupportsEntries,
    t,
  ]);

  const availableMethods = allPaymentMethod.filter((m) => {
    if (m === 'envelope.transaction.payment_method.Reallocation') return false;
    if (
      m === 'envelope.transaction.payment_method.CreditCard' &&
      filterCardsByPaymentMethod(creditCards, m).length === 0
    ) {
      return false;
    }
    return true;
  });

  const totalAmount = useMemo(
    () =>
      entries.reduce((sum, item) => {
        const val = Number(item.amount);
        return sum + (Number.isNaN(val) ? 0 : val);
      }, 0),
    [entries]
  );

  const handleAddEntry = () => {
    setEntries((prev) => [
      ...prev,
      {
        amount: '',
        date: new Date(),
        note: '',
        status: 'transaction.status.pending',
        paymentMethod: defaultCardDefaults.paymentMethod,
        creditCardId: defaultCardDefaults.creditCardId,
      },
    ]);
  };

  const handleRemoveEntry = (idx: number) => {
    setEntries((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== idx)));
  };

  const handleUpdateEntry = <K extends keyof EntryDraft>(
    idx: number,
    field: K,
    value: EntryDraft[K]
  ) => {
    setEntries((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, [field]: value } : item))
    );
  };

  const canTransferToMember =
    !data && !hidePaymentMethod && memberOptions.length > 0 && entries.length === 1;

  const computedSplits = useMemo(() => {
    if (!splitEnabled || selectedSplitKeys.length === 0 || totalAmount <= 0) {
      return [] as Array<{
        key: string;
        groupId: string;
        participantUserId: string;
        name: string;
        amount: number;
        percentage: number;
      }>;
    }
    const count = selectedSplitKeys.length + 1;
    return selectedSplitKeys
      .map((key) => {
        const member = memberOptions.find((m) => m.key === key);
        if (!member) return null;
        let shareAmount = 0;
        let sharePct = 0;
        if (splitMode === 'equal') {
          sharePct = Math.round((100 / count) * 100) / 100;
          shareAmount = Math.round((totalAmount / count) * 100) / 100;
        } else if (splitMode === 'percentage') {
          const pct = Number(splitValues[key] || 0);
          sharePct = Number.isNaN(pct) ? 0 : Math.round(pct * 100) / 100;
          shareAmount = Math.round(((totalAmount * sharePct) / 100) * 100) / 100;
        } else {
          const amt = Number(splitValues[key] || 0);
          shareAmount = Number.isNaN(amt) ? 0 : Math.round(amt * 100) / 100;
          sharePct =
            totalAmount > 0
              ? Math.round((shareAmount / totalAmount) * 100 * 100) / 100
              : 0;
        }
        return {
          key,
          groupId: member.groupId,
          participantUserId: member.userId,
          name: member.name,
          amount: shareAmount,
          percentage: sharePct,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
  }, [splitEnabled, selectedSplitKeys, totalAmount, splitMode, splitValues, memberOptions]);

  const totalParticipantsShare = useMemo(
    () => Math.round(computedSplits.reduce((sum, s) => sum + s.amount, 0) * 100) / 100,
    [computedSplits]
  );
  const ownerShareAmount = Math.max(
    0,
    Math.round((totalAmount - totalParticipantsShare) * 100) / 100
  );
  const ownerSharePct =
    totalAmount > 0
      ? Math.max(0, Math.round((ownerShareAmount / totalAmount) * 100 * 100) / 100)
      : 0;

  const handleToggleSplitEnabled = (val: boolean) => {
    setSplitEnabled(val);
    setErrSplit(null);
    if (val && selectedSplitKeys.length === 0 && memberOptions.length === 1) {
      setSelectedSplitKeys([memberOptions[0].key]);
    }
  };

  const handleToggleSplitMember = (key: string) => {
    setErrSplit(null);
    setSelectedSplitKeys((prev) => {
      const next = prev.includes(key)
        ? prev.filter((k) => k !== key)
        : [...prev, key];
      if (splitMode === 'percentage' && next.length > 0) {
        const defaultPct = String(Math.round((100 / (next.length + 1)) * 100) / 100);
        setSplitValues((vals) => {
          const updated = { ...vals };
          for (const k of next) {
            if (!updated[k]) updated[k] = defaultPct;
          }
          return updated;
        });
      }
      return next;
    });
  };

  const handleChangeSplitMode = (mode: 'equal' | 'percentage' | 'fixed') => {
    setSplitMode(mode);
    setErrSplit(null);
    if (selectedSplitKeys.length > 0) {
      const count = selectedSplitKeys.length + 1;
      const nextVals: Record<string, string> = {};
      for (const k of selectedSplitKeys) {
        if (mode === 'percentage') {
          nextVals[k] = String(Math.round((100 / count) * 100) / 100);
        } else if (mode === 'fixed' && totalAmount > 0) {
          nextVals[k] = String(Math.round((totalAmount / count) * 100) / 100);
        }
      }
      setSplitValues(nextVals);
    }
  };

  const handleSubmit = async () => {
    if (showEnvelopeSelector && !effectiveEnvelopeId) {
      setErrEnvelope(t('envelope.validation.envelope_required'));
      return;
    }
    setErrEnvelope(null);

    if (isGroupTransfer) {
      const val = Number(entries[0]?.amount);
      if (!entries[0]?.amount.trim() || Number.isNaN(val) || val <= 0) {
        setErrAmount(t('envelope.validation.amount_required'));
        return;
      }
      setErrAmount(null);

      const selectedMember = memberOptions.find((m) => m.key === selectedMemberKey);
      if (!selectedMember) {
        setErrMember(t('groups.transfer.select_recipient_error'));
        return;
      }
      setErrMember(null);

      try {
        await transferMutation.mutateAsync({
          groupId: selectedMember.groupId,
          data: {
            toUserId: selectedMember.userId,
            fromEnvelopeId: effectiveEnvelopeId,
            amount: val,
            year: referenceYear ?? dayjs().year(),
            month: referenceMonth ?? dayjs().month() + 1,
            description: description.trim() || undefined,
          },
        });
        onClose();
      } catch {
        // handled by mutation onError toast
      }
      return;
    }

    if (!description.trim()) {
      setErrDesc(t('envelope.validation.description_required'));
      return;
    }
    setErrDesc(null);

    for (const entry of entries) {
      const val = Number(entry.amount);
      if (!entry.amount.trim() || Number.isNaN(val) || val <= 0) {
        setErrAmount(t('envelope.validation.amount_required'));
        return;
      }
    }
    setErrAmount(null);

    let splitsPayload: TransactionSplitInput[] | undefined;
    if (!data && splitEnabled) {
      if (selectedSplitKeys.length === 0) {
        setErrSplit(t('bill_split.validation.select_member'));
        return;
      }
      if (computedSplits.some((s) => s.amount <= 0)) {
        setErrSplit(t('bill_split.validation.invalid_amount'));
        return;
      }
      if (totalParticipantsShare > totalAmount) {
        setErrSplit(t('bill_split.validation.exceeds_total'));
        return;
      }
      setErrSplit(null);
      splitsPayload = computedSplits.map((s) => ({
        groupId: s.groupId,
        participantUserId: s.participantUserId,
        amount: s.amount,
        percentage: s.percentage,
      }));
    }

    const formattedEntries = entries.map((entry) => {
      const isCardMethod =
        entry.paymentMethod === 'envelope.transaction.payment_method.CreditCard' ||
        entry.paymentMethod === 'envelope.transaction.payment_method.DebitCard';
      return {
        id: entry.id,
        amount: Number(entry.amount),
        date: dayjs(entry.date).format('YYYY-MM-DD'),
        note: entry.note.trim() || undefined,
        status: data && entries.length === 1 ? status : entry.status,
        paymentMethod: entry.paymentMethod,
        creditCardId: isCardMethod ? entry.creditCardId || undefined : undefined,
      };
    });

    const singleEntry =
      formattedEntries.length === 1 ? formattedEntries[0] : undefined;

    const latestDate = entries.reduce<Date>(
      (latest, curr) => (curr.date.getTime() > latest.getTime() ? curr.date : latest),
      entries[0].date
    );
    const isoDate = dayjs(latestDate).format('YYYY-MM-DD');

    try {
      if (data) {
        const unchangedTranslatable =
          !!data.isTranslatable &&
          description.trim() ===
            translateTransactionDescription(t, data.description, data.isTranslatable);
        await updateMutation.mutateAsync({
          id: data.id,
          description: unchangedTranslatable ? data.description : description.trim(),
          amount: String(totalAmount),
          status,
          envelopeId: effectiveEnvelopeId,
          paymentMethod: singleEntry?.paymentMethod,
          creditCardId: singleEntry?.creditCardId,
          date: isoDate,
          referenceYear: data.referenceYear ?? referenceYear,
          referenceMonth: data.referenceMonth ?? referenceMonth,
          type: data.type ?? 'Debit',
          isTranslatable: unchangedTranslatable,
          ...(effectiveSupportsEntries ? { entries: formattedEntries } : {}),
        });
      } else {
        await createMutation.mutateAsync({
          description: description.trim(),
          amount: String(totalAmount),
          status: 'transaction.status.pending',
          envelopeId: effectiveEnvelopeId,
          paymentMethod: singleEntry?.paymentMethod,
          creditCardId: singleEntry?.creditCardId,
          date: isoDate,
          referenceYear,
          referenceMonth,
          type: 'Debit',
          ...(effectiveSupportsEntries ? { entries: formattedEntries } : {}),
          ...(splitsPayload && splitsPayload.length > 0 ? { splits: splitsPayload } : {}),
        });
      }
      onClose();
    } catch {
      // handled by mutation onError toast
    }
  };

  const handleDelete = async () => {
    if (!data) return;
    try {
      await deleteMutation.mutateAsync(data.id);
      onClose();
    } catch {
      // handled by mutation onError toast
    }
  };

  const isCompleted = status === 'transaction.status.completed';
  const isReallocation =
    data?.paymentMethod === 'envelope.transaction.payment_method.Reallocation';

  const isDebit = !data || data.type === 'Debit';
  const wasCompleted = data?.status === 'transaction.status.completed';
  const neededAmount = wasCompleted
    ? totalAmount - Number(data.amount)
    : totalAmount;
  const exceedsBalance =
    isDebit &&
    effectiveEnvelopeBalance !== undefined &&
    !Number.isNaN(totalAmount) &&
    neededAmount > 0 &&
    neededAmount > effectiveEnvelopeBalance;

  return (
    <BaseFormModal
      visible={visible}
      onClose={onClose}
      title={
        data
          ? translateTransactionDescription(t, data.description, data.isTranslatable)
          : t('envelope.transaction.tabs.transaction')
      }
      onSubmit={handleSubmit}
      submitLabel={data ? t('common.save') : t('common.add')}
      loading={
        createMutation.isPending ||
        updateMutation.isPending ||
        transferMutation.isPending
      }
      onDelete={data ? handleDelete : undefined}
      deleteLoading={deleteMutation.isPending}
    >
      <FormInput
        testID="transaction-description-input"
        label={t('envelope.transaction.description')}
        placeholder={t('envelope.transaction.placeholder.description')}
        value={description}
        onChangeText={setDescription}
        error={errDesc}
      />

      {showEnvelopeSelector && envelopes.length > 0 && (
        <View style={{ marginBottom: 14 }}>
          <Text style={[styles.fieldTitle, { color: colors.text.secondary }]}>
            {t('cards_page.table.envelope')}
          </Text>
          <View style={styles.chipsWrap}>
            {envelopes.map((env) => {
              const active = selectedEnvelopeId === env.id;
              const chipColor = env.color || colors.primary.main;
              return (
                <TouchableOpacity
                  key={env.id}
                  testID={`transaction-envelope-chip-${env.id}`}
                  onPress={() => {
                    setSelectedEnvelopeId(env.id);
                    setErrEnvelope(null);
                  }}
                  style={[
                    styles.optionChip,
                    {
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 6,
                      backgroundColor: active
                        ? chipColor
                        : colors.background.paper,
                      borderColor: active ? chipColor : colors.border,
                    },
                  ]}
                >
                  <View
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: 4,
                      backgroundColor: active ? '#FFF' : chipColor,
                    }}
                  />
                  <Text
                    style={{
                      color: active ? '#FFF' : colors.text.primary,
                      fontWeight: '600',
                      fontSize: 12,
                    }}
                  >
                    {t(env.name)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
          {errEnvelope && (
            <Text style={{ color: colors.error.main, fontSize: 12, marginTop: 4 }}>
              {errEnvelope}
            </Text>
          )}
        </View>
      )}

      {effectiveSupportsEntries && (
        <View style={styles.entriesHeader}>
          <Text style={[styles.fieldTitle, { color: colors.text.secondary, marginBottom: 0 }]}>
            {t('transaction.entries.section_title')}
          </Text>
          {entries.length > 1 && (
            <Text style={[styles.totalText, { color: colors.primary.main }]}>
              {t('transaction.entries.total')}: {fCurrency(totalAmount)}
            </Text>
          )}
        </View>
      )}

      {entries.map((entry, idx) => (
        <View
          key={entry.id ?? idx}
          style={[
            styles.entryCard,
            entries.length > 1 && {
              backgroundColor: colors.background.neutral,
              borderColor: colors.border,
              borderWidth: 1,
              padding: 10,
              borderRadius: 10,
              marginBottom: 10,
            },
          ]}
        >
          {entries.length > 1 && (
            <View style={styles.entryCardTop}>
              <Text style={{ fontSize: 12, fontWeight: '700', color: colors.text.secondary }}>
                #{idx + 1}
              </Text>
              <TouchableOpacity onPress={() => handleRemoveEntry(idx)}>
                <MaterialIcons name="delete-outline" size={18} color={colors.error.main} />
              </TouchableOpacity>
            </View>
          )}

          <CurrencyInput
            testID={idx === 0 ? 'transaction-amount-input' : `transaction-amount-input-${idx}`}
            label={t('envelope.transaction.amount')}
            value={entry.amount}
            onChange={(val) => handleUpdateEntry(idx, 'amount', val)}
            error={!!errAmount && (!entry.amount.trim() || Number(entry.amount) <= 0)}
            helperText={
              !!errAmount && (!entry.amount.trim() || Number(entry.amount) <= 0)
                ? errAmount
                : null
            }
          />

          <DatePickerField
            label={t('envelope.transaction.date')}
            value={entry.date}
            onChange={(d) => handleUpdateEntry(idx, 'date', d)}
          />

          {!hidePaymentMethod && (
            <>
              <Text style={[styles.fieldTitle, { color: colors.text.secondary, marginTop: 8 }]}>
                {t('envelope.transaction.payment_method_label')}
              </Text>
              <View style={styles.chipsWrap}>
                {availableMethods.map((m) => {
                  const active = !(isGroupTransfer && idx === 0) && entry.paymentMethod === m;
                  return (
                    <TouchableOpacity
                      key={m}
                      onPress={() => {
                        if (isGroupTransfer) {
                          setIsGroupTransfer(false);
                          setErrMember(null);
                        }
                        handleUpdateEntry(idx, 'paymentMethod', m);
                      }}
                      style={[
                        styles.optionChip,
                        {
                          backgroundColor: active
                            ? colors.primary.main
                            : colors.background.paper,
                          borderColor: active ? colors.primary.main : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: active ? '#FFF' : colors.text.primary,
                          fontWeight: '600',
                          fontSize: 12,
                        }}
                      >
                        {t(m)}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
                {canTransferToMember && idx === 0 && (
                  <TouchableOpacity
                    onPress={() => {
                      setIsGroupTransfer(true);
                      setSplitEnabled(false);
                      setErrSplit(null);
                      setErrDesc(null);
                      setErrMember(null);
                      if (!selectedMemberKey && memberOptions.length === 1) {
                        setSelectedMemberKey(memberOptions[0].key);
                      }
                    }}
                    style={[
                      styles.optionChip,
                      {
                        backgroundColor: isGroupTransfer
                          ? colors.primary.main
                          : colors.background.paper,
                        borderColor: isGroupTransfer
                          ? colors.primary.main
                          : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: isGroupTransfer ? '#FFF' : colors.text.primary,
                        fontWeight: '600',
                        fontSize: 12,
                      }}
                    >
                      {t('envelope.transaction.payment_method.GroupTransfer')}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>

              {isGroupTransfer && idx === 0 && (
                <View style={{ marginTop: 12 }}>
                  <Text style={[styles.fieldTitle, { color: colors.text.secondary }]}>
                    {t('groups.transfer.recipient_label')}
                  </Text>
                  <View style={styles.chipsWrap}>
                    {memberOptions.map((member) => {
                      const active = selectedMemberKey === member.key;
                      return (
                        <TouchableOpacity
                          key={member.key}
                          onPress={() => {
                            setSelectedMemberKey(member.key);
                            setErrMember(null);
                          }}
                          style={[
                            styles.optionChip,
                            {
                              backgroundColor: active
                                ? colors.primary.main
                                : colors.background.paper,
                              borderColor: active ? colors.primary.main : colors.border,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              color: active ? '#FFF' : colors.text.primary,
                              fontWeight: '600',
                              fontSize: 12,
                            }}
                          >
                            {groups.length > 1
                              ? `${member.name} (${member.groupName})`
                              : member.name}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                  {errMember && (
                    <Text style={{ color: colors.error.main, fontSize: 12, marginTop: 4 }}>
                      {errMember}
                    </Text>
                  )}
                  <Text style={{ color: colors.text.secondary, fontSize: 12, marginTop: 8 }}>
                    {t('groups.transfer.explanation')}
                  </Text>
                </View>
              )}

              {!(isGroupTransfer && idx === 0) && (() => {
                const entryCards = filterCardsByPaymentMethod(
                  creditCards,
                  entry.paymentMethod
                );
                if (entryCards.length === 0) return null;
                return (
                  <View style={{ marginTop: 10 }}>
                    <Text style={[styles.fieldTitle, { color: colors.text.secondary }]}>
                      {t(entry.paymentMethod)}
                    </Text>
                    <View style={styles.chipsWrap}>
                      {entryCards.map((card) => {
                        const active = entry.creditCardId === card.id;
                        return (
                          <TouchableOpacity
                            key={card.id}
                            onPress={() =>
                              handleUpdateEntry(idx, 'creditCardId', card.id)
                            }
                            style={[
                              styles.optionChip,
                              {
                                backgroundColor: active
                                  ? colors.primary.main
                                  : colors.background.paper,
                                borderColor: active
                                  ? colors.primary.main
                                  : colors.border,
                              },
                            ]}
                          >
                            <Text
                              style={{
                                color: active ? '#FFF' : colors.text.primary,
                                fontWeight: '600',
                                fontSize: 12,
                              }}
                            >
                              {card.name} ({card.flag})
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>
                );
              })()}
            </>
          )}

          {entries.length > 1 && (
            <View style={{ marginTop: 10 }}>
              <FormInput
                label={t('transaction.entries.note_label')}
                placeholder={t('transaction.entries.note_placeholder')}
                value={entry.note}
                onChangeText={(txt) => handleUpdateEntry(idx, 'note', txt)}
              />
            </View>
          )}
        </View>
      ))}

      {effectiveSupportsEntries && !isGroupTransfer && (
        <TouchableOpacity
          onPress={handleAddEntry}
          style={[
            styles.addEntryBtn,
            { borderColor: colors.primary.main },
          ]}
        >
          <MaterialIcons name="add" size={18} color={colors.primary.main} />
          <Text style={[styles.addEntryBtnText, { color: colors.primary.main }]}>
            {t('common.add')}
          </Text>
        </TouchableOpacity>
      )}

      {!data && !isGroupTransfer && memberOptions.length > 0 && (
        <View
          style={{
            borderWidth: 1,
            borderColor: colors.border,
            borderRadius: 12,
            padding: 12,
            marginBottom: 14,
            backgroundColor: colors.background.neutral,
          }}
        >
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <Text style={{ fontSize: 13, fontWeight: '700', color: colors.text.primary }}>
              {t('bill_split.toggle_label')}
            </Text>
            <Switch
              value={splitEnabled}
              onValueChange={handleToggleSplitEnabled}
              trackColor={{ false: colors.divider, true: colors.primary.light }}
              thumbColor={splitEnabled ? colors.primary.main : '#FFF'}
            />
          </View>

          {splitEnabled && (
            <View style={{ marginTop: 12, gap: 10 }}>
              <View style={styles.chipsWrap}>
                {(['equal', 'percentage', 'fixed'] as const).map((mode) => {
                  const active = splitMode === mode;
                  return (
                    <TouchableOpacity
                      key={mode}
                      onPress={() => handleChangeSplitMode(mode)}
                      style={[
                        styles.optionChip,
                        {
                          backgroundColor: active
                            ? colors.primary.main
                            : colors.background.paper,
                          borderColor: active ? colors.primary.main : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: active ? '#FFF' : colors.text.primary,
                          fontWeight: '600',
                          fontSize: 12,
                        }}
                      >
                        {t(`bill_split.modes.${mode}`)}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={styles.chipsWrap}>
                {memberOptions.map((member) => {
                  const active = selectedSplitKeys.includes(member.key);
                  return (
                    <TouchableOpacity
                      key={member.key}
                      onPress={() => handleToggleSplitMember(member.key)}
                      style={[
                        styles.optionChip,
                        {
                          backgroundColor: active
                            ? colors.primary.main
                            : colors.background.paper,
                          borderColor: active ? colors.primary.main : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: active ? '#FFF' : colors.text.primary,
                          fontWeight: '600',
                          fontSize: 12,
                        }}
                      >
                        {groups.length > 1
                          ? `${member.name} (${member.groupName})`
                          : member.name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {selectedSplitKeys.map((key) => {
                const member = memberOptions.find((m) => m.key === key);
                const computed = computedSplits.find((s) => s.key === key);
                if (!member) return null;
                return (
                  <View
                    key={key}
                    style={{
                      backgroundColor: colors.background.paper,
                      borderRadius: 10,
                      borderWidth: 1,
                      borderColor: colors.border,
                      padding: 10,
                    }}
                  >
                    <View
                      style={{
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 13,
                          fontWeight: '700',
                          color: colors.text.primary,
                        }}
                      >
                        {member.name}
                      </Text>
                      <Text
                        style={{
                          fontSize: 13,
                          fontWeight: '700',
                          color: colors.primary.main,
                        }}
                      >
                        {fCurrency(computed?.amount ?? 0)} ({computed?.percentage ?? 0}%)
                      </Text>
                    </View>
                    {splitMode === 'percentage' && (
                      <View style={{ marginTop: 8 }}>
                        <FormInput
                          label="%"
                          keyboardType="numeric"
                          value={splitValues[key] ?? ''}
                          onChangeText={(txt) => {
                            setSplitValues((prev) => ({ ...prev, [key]: txt }));
                            setErrSplit(null);
                          }}
                        />
                      </View>
                    )}
                    {splitMode === 'fixed' && (
                      <View style={{ marginTop: 8 }}>
                        <CurrencyInput
                          label={t('envelope.transaction.amount')}
                          value={splitValues[key] ?? ''}
                          onChange={(val) => {
                            setSplitValues((prev) => ({ ...prev, [key]: val }));
                            setErrSplit(null);
                          }}
                        />
                      </View>
                    )}
                  </View>
                );
              })}

              {selectedSplitKeys.length > 0 && totalAmount > 0 && (
                <View
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    paddingTop: 6,
                    borderTopWidth: 1,
                    borderTopColor: colors.divider,
                  }}
                >
                  <Text style={{ fontSize: 12, color: colors.text.secondary }}>
                    {t('bill_split.your_share')}
                  </Text>
                  <Text
                    style={{
                      fontSize: 13,
                      fontWeight: '700',
                      color: colors.text.primary,
                    }}
                  >
                    {fCurrency(ownerShareAmount)} ({ownerSharePct}%)
                  </Text>
                </View>
              )}

              {errSplit && (
                <Text style={{ color: colors.error.main, fontSize: 12 }}>
                  {errSplit}
                </Text>
              )}

              <Text style={{ color: colors.text.secondary, fontSize: 11 }}>
                {t('bill_split.hint')}
              </Text>
            </View>
          )}
        </View>
      )}

      {exceedsBalance && (
        <View
          testID="transaction-exceeds-balance-warning"
          style={[
            styles.warningBanner,
            {
              backgroundColor: colors.warning.lighter,
              borderColor: colors.warning.main,
            },
          ]}
        >
          <MaterialIcons
            name="warning-amber"
            size={18}
            color={colors.warning.dark}
            style={{ marginTop: 1 }}
          />
          <Text
            style={[styles.warningBannerText, { color: colors.warning.dark }]}
          >
            {t('envelope.validation.exceeds_balance_warning')}
          </Text>
        </View>
      )}

      {data && entries.length === 1 && (
        <View
          style={[
            styles.statusToggleRow,
            {
              backgroundColor: colors.background.neutral,
              borderColor: isCompleted ? colors.success.main : colors.border,
            },
          ]}
        >
          <View style={styles.statusToggleInfo}>
            <MaterialIcons
              name={isCompleted ? 'check-circle' : 'schedule'}
              size={20}
              color={isCompleted ? colors.success.main : colors.warning.main}
            />
            <Text
              style={[styles.statusToggleLabel, { color: colors.text.primary }]}
            >
              {isCompleted
                ? t('transaction.status.completed')
                : t('transaction.status.pending')}
            </Text>
          </View>
          <Switch
            testID="transaction-status-switch"
            disabled={isReallocation}
            value={isCompleted}
            onValueChange={(val) =>
              setStatus(
                val
                  ? 'transaction.status.completed'
                  : 'transaction.status.pending'
              )
            }
            trackColor={{ false: colors.divider, true: colors.success.light }}
            thumbColor={isCompleted ? colors.success.main : '#FFF'}
          />
        </View>
      )}
    </BaseFormModal>
  );
};

const styles = StyleSheet.create({
  entriesHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  totalText: {
    fontSize: 13,
    fontWeight: '700',
  },
  entryCard: {
    marginBottom: 4,
  },
  entryCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  addEntryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: 10,
    paddingVertical: 10,
    marginBottom: 14,
  },
  addEntryBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 14,
  },
  warningBannerText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 17,
  },
  fieldTitle: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 8,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  optionChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  statusToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginTop: 14,
  },
  statusToggleInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statusToggleLabel: {
    fontSize: 14,
    fontWeight: '700',
  },
});
