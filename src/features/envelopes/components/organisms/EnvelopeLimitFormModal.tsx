import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Slider from '@react-native-community/slider';
import { MaterialIcons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from 'src/theme';
import {
  BaseFormModal,
  ColorPickerField,
  CurrencyInput,
  FormInput,
} from 'src/shared/ui';
import {
  useCreateEnvelopes,
  useDeleteEnvelopes,
  useUpdateEnvelopes,
} from 'src/features/envelopes/api/useEnvelopesApi';
import { useIncomeStore } from 'src/store/useIncomeStore';
import { EnvelopeAllocationType, Envelopes } from 'src/types';
import { fCurrency } from 'src/utils/format';

export interface EnvelopeLimitFormModalProps {
  visible: boolean;
  onClose: () => void;
  data: Envelopes | null;
  allEnvelopes: Envelopes[];
}

export const EnvelopeLimitFormModal: React.FC<EnvelopeLimitFormModalProps> = ({
  visible,
  onClose,
  data,
  allEnvelopes,
}) => {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const income = useIncomeStore((s) => s.income);
  const createMutation = useCreateEnvelopes();
  const updateMutation = useUpdateEnvelopes();
  const deleteMutation = useDeleteEnvelopes();

  const [name, setName] = useState('');
  const [errName, setErrName] = useState<string | null>(null);
  const [color, setColor] = useState('#1877F2');
  const [allocationType, setAllocationType] = useState<EnvelopeAllocationType>('percentage');
  const [percentage, setPercentage] = useState(0);
  const [valueInput, setValueInput] = useState('');
  const [fixedAmountInput, setFixedAmountInput] = useState('');

  const isEditing = Boolean(data?.id);
  const isDebts = data?.name === 'debts';
  const isProtected = data?.name === 'debts' || data?.name === 'goals';
  const isFixedMode = !isDebts && allocationType === 'fixed';

  const usedByOthers = allEnvelopes
    .filter((e) => e.id !== data?.id && e.allocationType !== 'fixed')
    .reduce((sum, e) => sum + e.percentage, 0);
  const maxPercentage = Math.max(0, 100 - usedByOthers);
  const availablePercentage = Number(maxPercentage.toFixed(2));
  const maxValue = Number(((maxPercentage / 100) * income).toFixed(2));
  const isValueAboveMax = !isDebts && !isFixedMode && income > 0 && Number(valueInput || 0) > maxValue;
  const parsedFixedAmount = Number.parseFloat(fixedAmountInput || '0');
  const isFixedInvalid = isFixedMode && (Number.isNaN(parsedFixedAmount) || parsedFixedAmount < 0);
  const debtsDisplayValue = isDebts && data?.fixedAmount != null
    ? data.fixedAmount
    : ((percentage / 100) * income);

  useEffect(() => {
    if (visible) {
      if (data) {
        setName(data.name);
        setColor(data.color || '#1877F2');
        setAllocationType(data.allocationType === 'fixed' ? 'fixed' : 'percentage');
        setPercentage(data.percentage || 0);
        const currentIncome = useIncomeStore.getState().income;
        if (currentIncome > 0) {
          setValueInput((((data.percentage || 0) / 100) * currentIncome).toFixed(2));
        } else {
          setValueInput('');
        }
        setFixedAmountInput(data.fixedAmount != null ? Number(data.fixedAmount).toFixed(2) : '');
      } else {
        setName('');
        setColor('#1877F2');
        setAllocationType('percentage');
        setPercentage(0);
        setValueInput('');
        setFixedAmountInput('');
      }
      setErrName(null);
    }
  }, [visible, data]);

  const handleSliderChange = (val: number) => {
    const rounded = Number(val.toFixed(2));
    setPercentage(rounded);
    if (income > 0) {
      setValueInput(((rounded / 100) * income).toFixed(2));
    }
  };

  const handleValueInputChange = (raw: string) => {
    setValueInput(raw);
    if (raw === '') {
      setPercentage(0);
      return;
    }
    const parsed = Number.parseFloat(raw);
    if (!Number.isNaN(parsed) && income > 0) {
      const nextPct = Math.min(
        maxPercentage,
        Math.max(0, (parsed / income) * 100)
      );
      setPercentage(nextPct);
    }
  };

  const handleSubmit = async () => {
    if (isValueAboveMax || isFixedInvalid) return;
    if (!isEditing) {
      const trimmedName = name.trim();
      if (!trimmedName || trimmedName.length < 2) {
        setErrName(t('settings.envelope.validation.name_required'));
        return;
      }
      setErrName(null);
    }

    const nextPercentage = isFixedMode ? 0 : percentage;
    const nextFixedAmount = isFixedMode
      ? Math.max(0, Number.parseFloat(fixedAmountInput || '0') || 0)
      : null;

    try {
      if (isEditing && data) {
        await updateMutation.mutateAsync({
          id: data.id,
          name: data.name,
          color,
          percentage: nextPercentage,
          allocationType: isDebts ? 'fixed' : allocationType,
          fixedAmount: isDebts ? (data.fixedAmount ?? null) : nextFixedAmount,
        });
      } else {
        await createMutation.mutateAsync({
          name: name.trim(),
          color,
          percentage: nextPercentage,
          allocationType,
          fixedAmount: nextFixedAmount,
          order: allEnvelopes.length + 1,
        });
      }
      onClose();
    } catch {
      // handled by mutation onError toast
    }
  };

  const handleDelete = async () => {
    if (!data?.id || isProtected) return;
    try {
      await deleteMutation.mutateAsync(data.id);
      onClose();
    } catch {
      // handled by mutation onError toast
    }
  };

  const currentAllocatedValue = isFixedMode
    ? Number(fixedAmountInput || 0)
    : Number(valueInput || 0);
  const belowMinimum =
    data?.minAmount &&
    (isFixedMode || income > 0) &&
    currentAllocatedValue < data.minAmount;

  return (
    <BaseFormModal
      visible={visible}
      onClose={onClose}
      title={data ? t(data.name) : t('settings.envelope.title')}
      onSubmit={handleSubmit}
      submitLabel={isEditing ? t('settings.envelope.save') : t('common.add')}
      loading={createMutation.isPending || updateMutation.isPending}
      onDelete={isEditing && !isProtected ? handleDelete : undefined}
      deleteLoading={deleteMutation.isPending}
      disabled={
        isValueAboveMax ||
        isFixedInvalid ||
        (!isDebts && !isFixedMode && Number((percentage + usedByOthers).toFixed(2)) > 100)
      }
    >
      {!isEditing && (
        <FormInput
          testID="envelope-name-input"
          label={t('settings.envelope.name')}
          value={name}
          onChangeText={(val) => {
            setName(val);
            if (errName) setErrName(null);
          }}
          error={errName}
        />
      )}
      <ColorPickerField
        testID="envelope-color-picker"
        label={t('settings.envelope.color')}
        value={color}
        onChange={setColor}
      />

      {!isDebts && (
        <View style={{ marginTop: 14, marginBottom: 8 }}>
          <Text
            style={{
              color: colors.text.primary,
              fontWeight: '700',
              fontSize: 13,
              marginBottom: 8,
            }}
          >
            {t('settings.envelope.allocation_mode')}
          </Text>
          <View
            style={[
              styles.modeSelector,
              { borderColor: colors.border, backgroundColor: colors.background.default },
            ]}
          >
            <TouchableOpacity
              testID="envelope-mode-percentage"
              onPress={() => setAllocationType('percentage')}
              style={[
                styles.modeBtn,
                allocationType === 'percentage' && { backgroundColor: colors.primary.main },
              ]}
            >
              <Text
                style={[
                  styles.modeBtnText,
                  { color: allocationType === 'percentage' ? '#FFF' : colors.text.primary },
                ]}
              >
                {t('settings.envelope.mode_percentage')}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              testID="envelope-mode-fixed"
              onPress={() => setAllocationType('fixed')}
              style={[
                styles.modeBtn,
                allocationType === 'fixed' && { backgroundColor: colors.primary.main },
              ]}
            >
              <Text
                style={[
                  styles.modeBtnText,
                  { color: allocationType === 'fixed' ? '#FFF' : colors.text.primary },
                ]}
              >
                {t('settings.envelope.mode_fixed')}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {isDebts ? (
        <View style={{ marginTop: 14, gap: 6 }}>
          <Text style={{ color: colors.text.primary, fontWeight: '700', fontSize: 14 }}>
            {t('settings.envelope.fixed_amount_label')}: {fCurrency(debtsDisplayValue)}
          </Text>
          <Text style={{ color: colors.text.secondary, fontSize: 12 }}>
            {t('settings.envelope.debts_locked_hint')}
          </Text>
        </View>
      ) : isFixedMode ? (
        <View style={{ marginTop: 6 }}>
          <CurrencyInput
            testID="envelope-fixed-amount-input"
            label={t('settings.envelope.fixed_amount_label')}
            value={fixedAmountInput}
            onChange={setFixedAmountInput}
          />
          {belowMinimum ? (
            <View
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
              />
              <Text
                style={{ color: colors.warning.darker, fontSize: 12, flex: 1 }}
              >
                {t('settings.envelope.below_minimum_amount', {
                  amount: fCurrency(data?.minAmount),
                })}
              </Text>
            </View>
          ) : null}
          <Text style={{ color: colors.text.secondary, fontSize: 12, marginTop: 4 }}>
            {t('settings.envelope.fixed_amount_hint')}
          </Text>
        </View>
      ) : (
        <>
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              marginTop: 8,
              marginBottom: 8,
            }}
          >
            <Text
              style={{
                color: colors.text.primary,
                fontWeight: '700',
                fontSize: 14,
              }}
            >
              {t('settings.envelope.percentage', {
                count: Number(percentage.toFixed(2)),
              })}
            </Text>
            <Text style={{ color: colors.text.secondary, fontSize: 12 }}>
              {availablePercentage}% disponível
            </Text>
          </View>

          {income > 0 && (
            <CurrencyInput
              testID="envelope-value-input"
              label={t('settings.envelope.value_input')}
              value={valueInput}
              onChange={handleValueInputChange}
              error={isValueAboveMax}
              helperText={
                isValueAboveMax
                  ? t('settings.envelope.max_value_exceeded', {
                      value: fCurrency(maxValue),
                    })
                  : undefined
              }
            />
          )}

          {belowMinimum ? (
            <View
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
              />
              <Text
                style={{ color: colors.warning.darker, fontSize: 12, flex: 1 }}
              >
                {t('settings.envelope.below_minimum_amount', {
                  amount: fCurrency(data?.minAmount),
                })}
              </Text>
            </View>
          ) : null}

          <Slider
            style={{ width: '100%', height: 40 }}
            minimumValue={0}
            maximumValue={Math.max(maxPercentage, 1)}
            step={0.5}
            value={percentage}
            onValueChange={handleSliderChange}
            minimumTrackTintColor={color}
            maximumTrackTintColor={colors.border}
            thumbTintColor={color}
          />
        </>
      )}
    </BaseFormModal>
  );
};

const styles = StyleSheet.create({
  modeSelector: {
    flexDirection: 'row',
    borderRadius: 10,
    borderWidth: 1,
    padding: 3,
    gap: 4,
  },
  modeBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    marginBottom: 10,
  },
});
