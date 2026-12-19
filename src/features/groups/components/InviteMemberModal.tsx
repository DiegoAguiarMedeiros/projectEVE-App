import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BaseFormModal, FormInput } from 'src/shared/ui';
import { useInviteGroupMember } from 'src/features/groups/api/useGroupsApi';

export interface InviteMemberModalProps {
  visible: boolean;
  onClose: () => void;
  groupId: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const InviteMemberModal: React.FC<InviteMemberModalProps> = ({
  visible,
  onClose,
  groupId,
}) => {
  const { t } = useTranslation();
  const inviteMutation = useInviteGroupMember();

  const [email, setEmail] = useState('');
  const [errEmail, setErrEmail] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setEmail('');
      setErrEmail(null);
    }
  }, [visible]);

  const handleSubmit = async () => {
    const trimmed = email.trim().toLowerCase();
    if (!trimmed || !EMAIL_REGEX.test(trimmed)) {
      setErrEmail(t('errors.groups.invalid_email'));
      return;
    }
    setErrEmail(null);

    try {
      await inviteMutation.mutateAsync({
        groupId,
        email: trimmed,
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
      title={t('groups.members.invite_title')}
      onSubmit={handleSubmit}
      submitLabel={t('groups.members.send_invite')}
      loading={inviteMutation.isPending}
    >
      <FormInput
        testID="invite-member-email-input"
        label={t('auth.email')}
        placeholder={t('groups.members.email_placeholder')}
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        error={errEmail}
      />
    </BaseFormModal>
  );
};
