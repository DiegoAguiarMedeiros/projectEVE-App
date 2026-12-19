import React from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from 'src/theme';
import { hexWithAlpha } from 'src/utils/format';

export interface SideMenuItem {
  key: string;
  label: string;
  icon: keyof typeof MaterialIcons.glyphMap;
  locked?: boolean;
  badge?: number;
  onPress: () => void;
}

interface SideMenuDrawerProps {
  visible: boolean;
  activeKey: string;
  items: SideMenuItem[];
  onClose: () => void;
}

export const SideMenuDrawer: React.FC<SideMenuDrawerProps> = ({
  visible,
  activeKey,
  items,
  onClose,
}) => {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />

        <View
          style={[
            styles.drawer,
            {
              backgroundColor: colors.background.paper,
              borderRightColor: colors.border,
              paddingTop: insets.top + 12,
              paddingBottom: insets.bottom + 16,
            },
          ]}
        >
          <View
            style={[
              styles.header,
              { borderBottomColor: colors.divider },
            ]}
          >
            <Text style={[styles.brand, { color: colors.text.primary }]}>
              {t('nav.menu')}
            </Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <MaterialIcons
                name="close"
                size={22}
                color={colors.text.secondary}
              />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={styles.list}
          >
            {items.map((item) => {
              const isActive = item.key === activeKey;
              return (
                <TouchableOpacity
                  key={item.key}
                  activeOpacity={0.75}
                  onPress={() => {
                    onClose();
                    item.onPress();
                  }}
                  style={[
                    styles.item,
                    isActive && {
                      backgroundColor: hexWithAlpha(colors.primary.main, 0.14),
                    },
                  ]}
                >
                  <MaterialIcons
                    name={item.locked ? 'lock' : item.icon}
                    size={22}
                    color={
                      item.locked
                        ? colors.error.main
                        : isActive
                        ? colors.primary.main
                        : colors.text.secondary
                    }
                  />
                  <Text
                    style={[
                      styles.itemLabel,
                      {
                        color: isActive
                          ? colors.primary.main
                          : colors.text.primary,
                        fontWeight: isActive ? '700' : '500',
                      },
                    ]}
                    numberOfLines={1}
                  >
                    {item.label}
                  </Text>
                  {typeof item.badge === 'number' && item.badge > 0 && (
                    <View
                      style={[
                        styles.badge,
                        { backgroundColor: colors.error.main },
                      ]}
                    >
                      <Text style={styles.badgeText}>
                        {item.badge > 99 ? '99+' : item.badge}
                      </Text>
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'flex-start',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  drawer: {
    width: 280,
    maxWidth: '82%',
    height: '100%',
    borderRightWidth: 1,
    elevation: 16,
    shadowColor: '#000',
    shadowOffset: { width: 4, height: 0 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingBottom: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  brand: {
    fontSize: 17,
    fontWeight: '800',
  },
  closeBtn: {
    padding: 4,
  },
  list: {
    padding: 12,
    gap: 4,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 10,
  },
  itemLabel: {
    fontSize: 15,
    flex: 1,
  },
  badge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: '800',
  },
});
