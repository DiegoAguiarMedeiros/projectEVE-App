import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BaseFormModal, FormInput } from 'src/shared/ui';
import {
  useCreateGroup,
  useDeleteGroup,
  useUpdateGroup,
} from 'src/features/groups/api/useGroupsApi';
import { GroupDTO } from 'src/types';

export interface CreateGroupModalProps {
  visible: boolean;
  onClose: () => void;
  editingGroup?: GroupDTO | null;
  onCreated?: (group: GroupDTO) => void;
  onDeleted?: (groupId: string) => void;
}

export const CreateGroupModal: React.FC<CreateGroupModalProps> = ({
  visible,
  onClose,
  editingGroup,
  onCreated,
  onDeleted,
}) => {
  const { t } = useTranslation();
  const createMutation = useCreateGroup();
  const updateMutation = useUpdateGroup();
  const deleteMutation = useDeleteGroup();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [errName, setErrName] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setName(editingGroup?.name ?? '');
      setDescription(editingGroup?.description ?? '');
      setErrName(null);
    }
  }, [visible, editingGroup]);

  const handleSubmit = async () => {
    if (!name.trim()) {
      setErrName(t('errors.groups.name_required'));
      return;
    }
    setErrName(null);

    try {
      if (editingGroup) {
        await updateMutation.mutateAsync({
          groupId: editingGroup.id,
          data: {
            name: name.trim(),
            description: description.trim() || null,
          },
        });
      } else {
        const created = await createMutation.mutateAsync({
          name: name.trim(),
          description: description.trim() || null,
        });
        onCreated?.(created);
      }
      onClose();
    } catch {
      // handled by mutation onError toast
    }
  };

  const handleDelete = async () => {
    if (!editingGroup) return;
    try {
      await deleteMutation.mutateAsync(editingGroup.id);
      onDeleted?.(editingGroup.id);
      onClose();
    } catch {
      // handled by mutation onError toast
    }
  };

  return (
    <BaseFormModal
      visible={visible}
      onClose={onClose}
      title={
        editingGroup
          ? t('groups.modal.edit_title')
          : t('groups.modal.create_title')
      }
      onSubmit={handleSubmit}
      submitLabel={editingGroup ? t('common.save') : t('common.create')}
      loading={createMutation.isPending || updateMutation.isPending}
      onDelete={editingGroup ? handleDelete : undefined}
      deleteLoading={deleteMutation.isPending}
    >
      <FormInput
        testID="group-name-input"
        label={t('groups.modal.name_label')}
        placeholder={t('groups.modal.name_placeholder')}
        value={name}
        onChangeText={setName}
        error={errName}
      />
      <FormInput
        testID="group-description-input"
        label={t('groups.modal.description_label')}
        placeholder={t('groups.modal.description_placeholder')}
        value={description}
        onChangeText={setDescription}
        multiline
      />
    </BaseFormModal>
  );
};
