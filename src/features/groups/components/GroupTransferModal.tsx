import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from 'src/theme';
import { BaseFormModal, CurrencyInput, FormInput } from 'src/shared/ui';
import { useListEnvelopesWithAmount } from 'src/features/envelopes/api/useEnvelopesApi';
import { useTransferGroupFunds } from 'src/features/groups/api/useGroupsApi';
import { GroupDTO } from 'src/types';
import { fCurrency, hexWithAlpha } from 'src/utils/format';

export interface GroupTransferModalProps {
  visible: boolean;
  onClose: () => void;
  group: GroupDTO;
  currentUserId?: string;
  year: number;
  month: number;
}

export const GroupTransferModal: React.FC<GroupTransferModalProps> = ({
  visible,
  onClose,
  group,
  currentUserId,
  year,
  month,
}) => {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const transferMutation = useTransferGroupFunds();
  const { data: envelopes = [] } = useListEnvelopesWithAmount(year, month);

  const recipientMembers = useMemo(
    () =>
      (group.members ?? []).filter(
        (m) => m.status === 'accepted' && m.userId !== currentUserId
      ),
    [group.members, currentUserId]
  );

  const [toUserId, setToUserId] = useState('');
  const [fromEnvelopeId, setFromEnvelopeId] = useState('');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [errAmount, setErrAmount] = useState<string | null>(null);
  const [errTarget, setErrTarget] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setToUserId(recipientMembers[0]?.userId ?? '');
      setFromEnvelopeId(envelopes[0]?.id ?? '');
      setAmount('');
      setDescription('');
      setErrAmount(null);
      setErrTarget(null);
    }
  }, [visible, recipientMembers, envelopes]);

  const selectedEnvelope = envelopes.find((e) => e.id === fromEnvelopeId);
  const availableBalance = Number(selectedEnvelope?.amount ?? 0);

  const handleSubmit = async () => {
    if (!toUserId) {
      setErrTarget(t('groups.transfers.select_recipient'));
      return;
    }
    if (!fromEnvelopeId) {
      setErrTarget(t('envelope.transfer.select_envelope'));
      return;
    }
    setErrTarget(null);

    const parsedAmount = Number(amount);
    if (!amount.trim() || Number.isNaN(parsedAmount) || parsedAmount <= 0) {
      setErrAmount(t('errors.groups.amount_must_be_positive'));
      return;
    }
    if (parsedAmount > availableBalance) {
      setErrAmount(t('errors.groups.insufficient_funds'));
      return;
    }
    setErrAmount(null);

    try {
      await transferMutation.mutateAsync({
        groupId: group.id,
        data: {
          toUserId,
          fromEnvelopeId,
          amount: parsedAmount,
          year,
          month,
          description: description.trim() || undefined,
        },
      });
      onClose();
    } catch {
      // handled by mutation onError toast
    }
  };

  return (
    <BaseFormModal
      visible={visible}
      onClose={onClose}
      title={t('groups.transfers.modal_title')}
      onSubmit={handleSubmit}
      submitLabel={t('common.transfer')}
      loading={transferMutation.isPending}
      disabled={recipientMembers.length === 0 || envelopes.length === 0}
    >
      <View
        style={[
          styles.infoBanner,
          {
            backgroundColor: hexWithAlpha(colors.info.main, 0.12),
            borderColor: hexWithAlpha(colors.info.main, 0.4),
          },
        ]}
      >
        <MaterialIcons
          name="info-outline"
          size={18}
          color={colors.info.dark}
          style={{ marginTop: 1 }}
        />
        <Text style={[styles.infoBannerText, { color: colors.text.primary }]}>
          {t('groups.transfers.explanation')}
        </Text>
      </View>

      <Text style={[styles.sectionLabel, { color: colors.text.secondary }]}>
        {t('groups.transfers.recipient_label')}
      </Text>
      {recipientMembers.length === 0 ? (
        <Text style={[styles.emptyHint, { color: colors.warning.dark }]}>
          {t('groups.transfers.no_recipients')}
        </Text>
      ) : (
        <View style={styles.chipsWrap}>
          {recipientMembers.map((member) => {
            const active = member.userId === toUserId;
            return (
              <TouchableOpacity
                key={member.userId}
                testID={`transfer-recipient-${member.userId}`}
                onPress={() => setToUserId(member.userId)}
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
                <MaterialIcons
                  name="person"
                  size={15}
                  color={active ? '#FFF' : colors.text.secondary}
                />
                <Text
                  style={{
                    color: active ? '#FFF' : colors.text.primary,
                    fontWeight: '700',
                    fontSize: 13,
                  }}
                >
                  {member.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      <Text
        style={[
          styles.sectionLabel,
          { color: colors.text.secondary, marginTop: 14 },
        ]}
      >
        {t('groups.transfers.source_envelope_label')}
      </Text>
      {envelopes.length === 0 ? (
        <Text style={[styles.emptyHint, { color: colors.warning.dark }]}>
          {t('home.no_envelopes_month_not_processed')}
        </Text>
      ) : (
        <View style={styles.envelopeList}>
          {envelopes.map((env) => {
            const active = env.id === fromEnvelopeId;
            const envColor = env.color || colors.primary.main;
            return (
              <TouchableOpacity
                key={env.id}
                testID={`transfer-envelope-${env.id}`}
                onPress={() => setFromEnvelopeId(env.id)}
                style={[
                  styles.envelopeItem,
                  {
                    backgroundColor: active
                      ? hexWithAlpha(envColor, 0.14)
                      : colors.background.neutral,
                    borderColor: active ? envColor : colors.border,
                  },
                ]}
              >
                <View style={styles.envelopeLeft}>
                  <View
                    style={[styles.envDot, { backgroundColor: envColor }]}
                  />
                  <Text
                    style={{
                      fontSize: 13,
                      fontWeight: '700',
                      color: colors.text.primary,
                    }}
                  >
                    {t(env.name)}
                  </Text>
                </View>
                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: '800',
                    color:
                      Number(env.amount ?? 0) > 0
                        ? colors.success.main
                        : colors.text.disabled,
                  }}
                >
                  {fCurrency(env.amount ?? 0)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      {errTarget ? (
        <Text style={[styles.errorText, { color: colors.error.main }]}>
          {errTarget}
        </Text>
      ) : null}

      <View style={{ marginTop: 14 }}>
        <CurrencyInput
          testID="group-transfer-amount-input"
          label={t('envelope.transfer.amount_label')}
          value={amount}
          onChange={setAmount}
          error={!!errAmount}
          helperText={
            errAmount ??
            (selectedEnvelope
              ? t('available', { amount: fCurrency(availableBalance) })
              : null)
          }
        />
      </View>

      <FormInput
        testID="group-transfer-description-input"
        label={t('groups.transfers.description_optional')}
        placeholder={t('groups.transfers.description_placeholder')}
        value={description}
        onChangeText={setDescription}
      />
    </BaseFormModal>
  );
};

const styles = StyleSheet.create({
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 14,
  },
  infoBannerText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '500',
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 8,
  },
  emptyHint: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 8,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  optionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  envelopeList: {
    gap: 8,
  },
  envelopeItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1.5,
  },
  envelopeLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  envDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  errorText: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 6,
  },
});
