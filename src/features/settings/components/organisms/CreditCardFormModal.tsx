import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from 'src/theme';
import { BaseFormModal, ColorPickerField, FormInput } from 'src/shared/ui';
import {
  useCreateCreditCards,
  useDeleteCreditCards,
  useUpdateCreditCards,
} from 'src/features/settings/api/useSettingsApi';
import { allCardTypes, allFlags, CardType, CreditCards, Flags } from 'src/types';

export interface CreditCardFormModalProps {
  visible: boolean;
  onClose: () => void;
  data?: CreditCards | null;
}

export const CreditCardFormModal: React.FC<CreditCardFormModalProps> = ({
  visible,
  onClose,
  data,
}) => {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const createMutation = useCreateCreditCards();
  const updateMutation = useUpdateCreditCards();
  const deleteMutation = useDeleteCreditCards();

  const [name, setName] = useState('');
  const [flag, setFlag] = useState<Flags>('Visa');
  const [type, setType] = useState<CardType>('Credit');
  const [closingDay, setClosingDay] = useState('');
  const [dueDay, setDueDay] = useState('');
  const [color, setColor] = useState('#1A4D8F');
  const [errName, setErrName] = useState<string | null>(null);
  const [errClosingDay, setErrClosingDay] = useState<string | null>(null);
  const [errDueDay, setErrDueDay] = useState<string | null>(null);

  const supportsCredit = type === 'Credit' || type === 'Both';

  useEffect(() => {
    if (visible) {
      setName(data?.name ?? '');
      setFlag(data?.flag ?? 'Visa');
      setType(data?.type ?? 'Credit');
      setClosingDay(data?.closingDay ? String(data.closingDay) : '');
      setDueDay(data?.dueDay ? String(data.dueDay) : '');
      setColor(data?.color || '#1A4D8F');
      setErrName(null);
      setErrClosingDay(null);
      setErrDueDay(null);
    }
  }, [visible, data]);

  const validateDay = (raw: string, setErr: (msg: string | null) => void) => {
    if (!raw.trim()) {
      setErr(null);
      return true;
    }
    const num = Number(raw);
    if (!Number.isInteger(num) || num < 1 || num > 31) {
      setErr(t('settings.credit_card.validation.day_range'));
      return false;
    }
    setErr(null);
    return true;
  };

  const handleSubmit = async () => {
    if (!name.trim()) {
      setErrName(t('settings.credit_card.validation.name_required'));
      return;
    }
    setErrName(null);

    if (supportsCredit) {
      const validClosing = validateDay(closingDay, setErrClosingDay);
      const validDue = validateDay(dueDay, setErrDueDay);
      if (!validClosing || !validDue) return;
    }

    const payloadClosingDay =
      supportsCredit && closingDay.trim() ? Number(closingDay) : null;
    const payloadDueDay =
      supportsCredit && dueDay.trim() ? Number(dueDay) : null;

    try {
      if (data) {
        await updateMutation.mutateAsync({
          id: data.id,
          name,
          flag,
          type,
          closingDay: payloadClosingDay,
          dueDay: payloadDueDay,
          color,
          active: data.active,
          userId: data.userId,
        });
      } else {
        await createMutation.mutateAsync({
          name,
          flag,
          type,
          closingDay: payloadClosingDay,
          dueDay: payloadDueDay,
          color,
        });
      }
      onClose();
    } catch {
      // handled by mutation onError toast
    }
  };

  return (
    <BaseFormModal
      visible={visible}
      onClose={onClose}
      title={t('settings.credit_card.title')}
      onSubmit={handleSubmit}
      submitLabel={data ? t('common.save') : t('common.add')}
      loading={createMutation.isPending || updateMutation.isPending}
      onDelete={
        data
          ? async () => {
              try {
                await deleteMutation.mutateAsync(data.id);
                onClose();
              } catch {
                // handled by mutation onError toast
              }
            }
          : undefined
      }
      deleteLoading={deleteMutation.isPending}
    >
      <FormInput
        testID="credit-card-name-input"
        label={t('settings.credit_card.name')}
        value={name}
        onChangeText={setName}
        error={errName}
      />
      <Text style={[styles.fieldTitle, { color: colors.text.secondary }]}>
        {t('settings.credit_card.flag')}
      </Text>
      <View style={styles.chipsWrap}>
        {allFlags.map((f) => {
          const active = flag === f;
          return (
            <TouchableOpacity
              key={f}
              onPress={() => setFlag(f)}
              style={[
                styles.optionChip,
                {
                  backgroundColor: active
                    ? colors.primary.main
                    : colors.background.neutral,
                  borderColor: active ? colors.primary.main : colors.border,
                },
              ]}
            >
              <Text
                style={{
                  color: active ? '#FFF' : colors.text.primary,
                  fontWeight: '600',
                  fontSize: 13,
                }}
              >
                {f}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <Text style={[styles.fieldTitle, { color: colors.text.secondary, marginTop: 14 }]}>
        {t('settings.credit_card.type')}
      </Text>
      <View style={styles.chipsWrap}>
        {allCardTypes.map((cardType) => {
          const active = type === cardType;
          return (
            <TouchableOpacity
              key={cardType}
              onPress={() => setType(cardType)}
              style={[
                styles.optionChip,
                {
                  backgroundColor: active
                    ? colors.primary.main
                    : colors.background.neutral,
                  borderColor: active ? colors.primary.main : colors.border,
                },
              ]}
            >
              <Text
                style={{
                  color: active ? '#FFF' : colors.text.primary,
                  fontWeight: '600',
                  fontSize: 13,
                }}
              >
                {t(`settings.credit_card.types.${cardType}`)}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {supportsCredit && (
        <View style={{ marginTop: 14, flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <FormInput
              label={t('settings.credit_card.closing_day')}
              value={closingDay}
              onChangeText={setClosingDay}
              keyboardType="numeric"
              error={errClosingDay}
            />
          </View>
          <View style={{ flex: 1 }}>
            <FormInput
              label={t('settings.credit_card.due_day')}
              value={dueDay}
              onChangeText={setDueDay}
              keyboardType="numeric"
              error={errDueDay}
            />
          </View>
        </View>
      )}

      <View style={{ marginTop: 14 }}>
        <ColorPickerField
          testID="credit-card-color-picker"
          label={t('settings.envelope.color')}
          value={color}
          onChange={setColor}
        />
      </View>
    </BaseFormModal>
  );
};

const styles = StyleSheet.create({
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
});
