import { ImageSourcePropType } from 'react-native';

export type ProfileAvatarCategory =
  | 'humans_3d'
  | 'humans_cartoon'
  | 'animals_3d'
  | 'animals_cartoon';

export interface ProfileAvatarOption {
  id: string;
  source: ImageSourcePropType;
  category: ProfileAvatarCategory;
}

export interface ProfileAvatarGroup {
  key: ProfileAvatarCategory;
  labelKey: string;
  items: ProfileAvatarOption[];
}

export const PROFILE_AVATAR_GROUPS: ProfileAvatarGroup[] = [
  {
    key: 'humans_3d',
    labelKey: 'profile.avatar.groups.humans_3d',
    items: [
      { id: 'avatar-01', category: 'humans_3d', source: require('../../../../assets/avatars/avatar-01.jpg') },
      { id: 'avatar-02', category: 'humans_3d', source: require('../../../../assets/avatars/avatar-02.jpg') },
      { id: 'avatar-03', category: 'humans_3d', source: require('../../../../assets/avatars/avatar-03.jpg') },
      { id: 'avatar-04', category: 'humans_3d', source: require('../../../../assets/avatars/avatar-04.jpg') },
      { id: 'avatar-05', category: 'humans_3d', source: require('../../../../assets/avatars/avatar-05.jpg') },
      { id: 'avatar-06', category: 'humans_3d', source: require('../../../../assets/avatars/avatar-06.jpg') },
      { id: 'avatar-07', category: 'humans_3d', source: require('../../../../assets/avatars/avatar-07.jpg') },
      { id: 'avatar-08', category: 'humans_3d', source: require('../../../../assets/avatars/avatar-08.jpg') },
    ],
  },
  {
    key: 'humans_cartoon',
    labelKey: 'profile.avatar.groups.humans_cartoon',
    items: [
      { id: 'avatar-09', category: 'humans_cartoon', source: require('../../../../assets/avatars/avatar-09.jpg') },
      { id: 'avatar-10', category: 'humans_cartoon', source: require('../../../../assets/avatars/avatar-10.jpg') },
      { id: 'avatar-11', category: 'humans_cartoon', source: require('../../../../assets/avatars/avatar-11.jpg') },
      { id: 'avatar-12', category: 'humans_cartoon', source: require('../../../../assets/avatars/avatar-12.jpg') },
      { id: 'avatar-13', category: 'humans_cartoon', source: require('../../../../assets/avatars/avatar-13.jpg') },
      { id: 'avatar-14', category: 'humans_cartoon', source: require('../../../../assets/avatars/avatar-14.jpg') },
      { id: 'avatar-15', category: 'humans_cartoon', source: require('../../../../assets/avatars/avatar-15.jpg') },
      { id: 'avatar-16', category: 'humans_cartoon', source: require('../../../../assets/avatars/avatar-16.jpg') },
    ],
  },
  {
    key: 'animals_3d',
    labelKey: 'profile.avatar.groups.animals_3d',
    items: [
      { id: 'avatar-17', category: 'animals_3d', source: require('../../../../assets/avatars/avatar-17.jpg') },
      { id: 'avatar-18', category: 'animals_3d', source: require('../../../../assets/avatars/avatar-18.jpg') },
      { id: 'avatar-19', category: 'animals_3d', source: require('../../../../assets/avatars/avatar-19.jpg') },
      { id: 'avatar-20', category: 'animals_3d', source: require('../../../../assets/avatars/avatar-20.jpg') },
      { id: 'avatar-21', category: 'animals_3d', source: require('../../../../assets/avatars/avatar-21.jpg') },
      { id: 'avatar-22', category: 'animals_3d', source: require('../../../../assets/avatars/avatar-22.jpg') },
      { id: 'avatar-23', category: 'animals_3d', source: require('../../../../assets/avatars/avatar-23.jpg') },
      { id: 'avatar-24', category: 'animals_3d', source: require('../../../../assets/avatars/avatar-24.jpg') },
    ],
  },
  {
    key: 'animals_cartoon',
    labelKey: 'profile.avatar.groups.animals_cartoon',
    items: [
      { id: 'avatar-25', category: 'animals_cartoon', source: require('../../../../assets/avatars/avatar-25.jpg') },
      { id: 'avatar-26', category: 'animals_cartoon', source: require('../../../../assets/avatars/avatar-26.jpg') },
      { id: 'avatar-27', category: 'animals_cartoon', source: require('../../../../assets/avatars/avatar-27.jpg') },
      { id: 'avatar-28', category: 'animals_cartoon', source: require('../../../../assets/avatars/avatar-28.jpg') },
      { id: 'avatar-29', category: 'animals_cartoon', source: require('../../../../assets/avatars/avatar-29.jpg') },
      { id: 'avatar-30', category: 'animals_cartoon', source: require('../../../../assets/avatars/avatar-30.jpg') },
      { id: 'avatar-31', category: 'animals_cartoon', source: require('../../../../assets/avatars/avatar-31.jpg') },
      { id: 'avatar-32', category: 'animals_cartoon', source: require('../../../../assets/avatars/avatar-32.jpg') },
    ],
  },
];

export const PROFILE_AVATARS: ProfileAvatarOption[] = PROFILE_AVATAR_GROUPS.flatMap(
  (group) => group.items
);

const AVATAR_MAP = new Map<string, ImageSourcePropType>(
  PROFILE_AVATARS.map((item) => [item.id, item.source])
);

export function getProfileAvatarSource(
  avatar?: string | null
): ImageSourcePropType | undefined {
  if (!avatar) return undefined;
  return AVATAR_MAP.get(avatar);
}
