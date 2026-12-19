import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useToast } from 'src/components/Toast';
import {
  CreateGroupPayload,
  SharedResourceType,
  ShareResourcePayload,
  TransferGroupFundsPayload,
  UpdateGroupPayload,
} from 'src/types';
import {
  createGroup,
  deleteGroup,
  inviteGroupMember,
  listGroupInvitations,
  listGroups,
  listGroupShares,
  listGroupTransfers,
  listSharesByResource,
  removeGroupMember,
  respondGroupInvitation,
  revokeGroupShare,
  shareResourceWithGroup,
  transferGroupFunds,
  updateGroup,
} from './groupsService';

export function useGroups() {
  return useQuery({
    queryKey: ['groups'],
    queryFn: () => listGroups(),
  });
}

export function useGroupInvitations() {
  return useQuery({
    queryKey: ['group-invitations'],
    queryFn: () => listGroupInvitations(),
  });
}

export function useGroupShares(groupId: string, year: number, month: number) {
  return useQuery({
    queryKey: ['group-shares', groupId, year, month],
    queryFn: () => listGroupShares(groupId, year, month),
    enabled: Boolean(groupId && year && month),
  });
}

export function useSharesByResource(
  resourceType?: SharedResourceType,
  resourceId?: string,
  enabled = true
) {
  return useQuery({
    queryKey: ['group-shares', 'by-resource', resourceType, resourceId],
    queryFn: () => listSharesByResource(resourceType!, resourceId!),
    enabled: Boolean(enabled && resourceType && resourceId),
  });
}

export function useGroupTransfers(groupId: string) {
  return useQuery({
    queryKey: ['group-transfers', groupId],
    queryFn: () => listGroupTransfers(groupId),
    enabled: Boolean(groupId),
  });
}

export function useCreateGroup() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { showToast } = useToast();
  return useMutation({
    mutationFn: (payload: CreateGroupPayload) => createGroup(payload),
    onSuccess: () => {
      showToast(t('groups.notifications.created'), 'success');
      queryClient.invalidateQueries({ queryKey: ['groups'] });
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || 'errors.unexpected';
      showToast(t(msg), 'error');
    },
  });
}

export function useUpdateGroup() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { showToast } = useToast();
  return useMutation({
    mutationFn: (payload: { groupId: string; data: UpdateGroupPayload }) =>
      updateGroup(payload),
    onSuccess: () => {
      showToast(t('groups.notifications.updated'), 'success');
      queryClient.invalidateQueries({ queryKey: ['groups'] });
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || 'errors.unexpected';
      showToast(t(msg), 'error');
    },
  });
}

export function useDeleteGroup() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { showToast } = useToast();
  return useMutation({
    mutationFn: (groupId: string) => deleteGroup(groupId),
    onSuccess: () => {
      showToast(t('groups.notifications.deleted'), 'success');
      queryClient.invalidateQueries({ queryKey: ['groups'] });
      queryClient.invalidateQueries({ queryKey: ['group-shares'] });
      queryClient.invalidateQueries({ queryKey: ['group-transfers'] });
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || 'errors.unexpected';
      showToast(t(msg), 'error');
    },
  });
}

export function useInviteGroupMember() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { showToast } = useToast();
  return useMutation({
    mutationFn: (payload: { groupId: string; email: string }) =>
      inviteGroupMember(payload),
    onSuccess: () => {
      showToast(t('groups.notifications.member_invited'), 'success');
      queryClient.invalidateQueries({ queryKey: ['groups'] });
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || 'errors.unexpected';
      showToast(t(msg), 'error');
    },
  });
}

export function useRespondGroupInvitation() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { showToast } = useToast();
  return useMutation({
    mutationFn: (payload: { memberId: string; accept: boolean }) =>
      respondGroupInvitation(payload),
    onSuccess: (_data, variables) => {
      showToast(
        t(
          variables.accept
            ? 'groups.notifications.invitation_accepted'
            : 'groups.notifications.invitation_rejected'
        ),
        'success'
      );
      queryClient.invalidateQueries({ queryKey: ['group-invitations'] });
      queryClient.invalidateQueries({ queryKey: ['groups'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['notifications-unread-count'] });
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || 'errors.unexpected';
      showToast(t(msg), 'error');
    },
  });
}

export function useRemoveGroupMember() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { showToast } = useToast();
  return useMutation({
    mutationFn: (payload: {
      groupId: string;
      memberUserId: string;
      isSelf?: boolean;
    }) => removeGroupMember(payload),
    onSuccess: (_data, variables) => {
      showToast(
        t(
          variables.isSelf
            ? 'groups.notifications.left_group'
            : 'groups.notifications.member_removed'
        ),
        'success'
      );
      queryClient.invalidateQueries({ queryKey: ['groups'] });
      queryClient.invalidateQueries({ queryKey: ['group-shares'] });
      queryClient.invalidateQueries({ queryKey: ['group-transfers'] });
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || 'errors.unexpected';
      showToast(t(msg), 'error');
    },
  });
}

export function useShareResourceWithGroup() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { showToast } = useToast();
  return useMutation({
    mutationFn: (payload: { groupId: string; data: ShareResourcePayload }) =>
      shareResourceWithGroup(payload),
    onSuccess: () => {
      showToast(t('groups.notifications.item_shared'), 'success');
      queryClient.invalidateQueries({ queryKey: ['group-shares'] });
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || 'errors.unexpected';
      showToast(t(msg), 'error');
    },
  });
}

export function useRevokeGroupShare() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { showToast } = useToast();
  return useMutation({
    mutationFn: (payload: { groupId: string; shareId: string }) =>
      revokeGroupShare(payload),
    onSuccess: () => {
      showToast(t('groups.notifications.share_revoked'), 'success');
      queryClient.invalidateQueries({ queryKey: ['group-shares'] });
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || 'errors.unexpected';
      showToast(t(msg), 'error');
    },
  });
}

export function useTransferGroupFunds() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { showToast } = useToast();
  return useMutation({
    mutationFn: (payload: {
      groupId: string;
      data: TransferGroupFundsPayload;
    }) => transferGroupFunds(payload),
    onSuccess: () => {
      showToast(t('groups.notifications.transfer_sent'), 'success');
      queryClient.invalidateQueries({ queryKey: ['group-transfers'] });
      queryClient.invalidateQueries({ queryKey: ['envelopes'] });
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      queryClient.invalidateQueries({ queryKey: ['graph-analytics-current-envelopes'] });
      queryClient.invalidateQueries({ queryKey: ['graph-analytics-envelopes-month-overview'] });
      queryClient.invalidateQueries({ queryKey: ['graph-analytics-envelopes-by-year'] });
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || 'errors.unexpected';
      showToast(t(msg), 'error');
    },
  });
}
