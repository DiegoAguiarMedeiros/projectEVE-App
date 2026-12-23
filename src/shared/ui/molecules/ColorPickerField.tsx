import React, { useEffect, useId, useMemo, useState } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Slider from '@react-native-community/slider';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { MaterialIcons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from 'src/theme';

export const DEFAULT_COLOR_PRESETS = [
  '#1877F2',
  '#1A4D8F',
  '#22C55E',
  '#FFAB00',
  '#FF5630',
  '#8E33FF',
  '#00B8D9',
  '#4ECDC4',
  '#EC4899',
  '#6366F1',
];

export interface HSV {
  h: number; // 0..360
  s: number; // 0..100
  v: number; // 0..100
}

export function normalizeHex(raw: string): string | null {
  const cleaned = raw.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const expanded = cleaned
      .split('')
      .map((ch) => ch + ch)
      .join('');
    return `#${expanded.toUpperCase()}`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned.toUpperCase()}`;
  }
  return null;
}

export function hexToHsv(hex: string): HSV {
  const normalized = normalizeHex(hex) ?? '#1877F2';
  const r = parseInt(normalized.slice(1, 3), 16) / 255;
  const g = parseInt(normalized.slice(3, 5), 16) / 255;
  const b = parseInt(normalized.slice(5, 7), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;

  let h = 0;
  if (d !== 0) {
    if (max === r) {
      h = 60 * (((g - b) / d) % 6);
    } else if (max === g) {
      h = 60 * ((b - r) / d + 2);
    } else {
      h = 60 * ((r - g) / d + 4);
    }
  }
  if (h < 0) h += 360;

  const s = max === 0 ? 0 : (d / max) * 100;
  const v = max * 100;

  return {
    h: Math.round(h),
    s: Math.round(s),
    v: Math.round(v),
  };
}

export function hsvToHex(h: number, s: number, v: number): string {
  const hh = ((h % 360) + 360) % 360;
  const ss = Math.max(0, Math.min(100, s)) / 100;
  const vv = Math.max(0, Math.min(100, v)) / 100;

  const c = vv * ss;
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
  const m = vv - c;

  let r = 0;
  let g = 0;
  let b = 0;

  if (hh < 60) {
    r = c;
    g = x;
  } else if (hh < 120) {
    r = x;
    g = c;
  } else if (hh < 180) {
    g = c;
    b = x;
  } else if (hh < 240) {
    g = x;
    b = c;
  } else if (hh < 300) {
    r = x;
    b = c;
  } else {
    r = c;
    b = x;
  }

  const toHex = (n: number) =>
    Math.round((n + m) * 255)
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();

  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export interface ColorPickerFieldProps {
  label: string;
  value: string;
  onChange: (hex: string) => void;
  presets?: string[];
  testID?: string;
}

export const ColorPickerField: React.FC<ColorPickerFieldProps> = ({
  label,
  value,
  onChange,
  presets = DEFAULT_COLOR_PRESETS,
  testID = 'color-picker',
}) => {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');

  const normalizedValue = useMemo(
    () => normalizeHex(value) ?? '#1877F2',
    [value]
  );

  const [hsv, setHsv] = useState<HSV>(() => hexToHsv(normalizedValue));
  const [hexInput, setHexInput] = useState<string>(normalizedValue);
  const [expanded, setExpanded] = useState<boolean>(false);

  useEffect(() => {
    const currentFromHsv = hsvToHex(hsv.h, hsv.s, hsv.v);
    if (currentFromHsv !== normalizedValue) {
      setHsv(hexToHsv(normalizedValue));
    }
    setHexInput(normalizedValue);
  }, [normalizedValue]);

  const applyHsv = (next: HSV) => {
    setHsv(next);
    const nextHex = hsvToHex(next.h, next.s, next.v);
    setHexInput(nextHex);
    onChange(nextHex);
  };

  const handleHexChange = (text: string) => {
    const formatted = text.startsWith('#') ? text : `#${text}`;
    setHexInput(formatted.toUpperCase());
    const parsed = normalizeHex(formatted);
    if (parsed) {
      setHsv(hexToHsv(parsed));
      onChange(parsed);
    }
  };

  const handleHexBlur = () => {
    if (!normalizeHex(hexInput)) {
      setHexInput(normalizedValue);
    }
  };

  const handleSelectPreset = (presetHex: string) => {
    const parsed = normalizeHex(presetHex) ?? presetHex;
    setHsv(hexToHsv(parsed));
    setHexInput(parsed);
    onChange(parsed);
  };

  const satStartColor = hsvToHex(hsv.h, 0, hsv.v);
  const satEndColor = hsvToHex(hsv.h, 100, hsv.v);
  const valEndColor = hsvToHex(hsv.h, hsv.s, 100);

  return (
    <View style={styles.wrapper} testID={testID}>
      <Text style={[styles.label, { color: colors.text.secondary }]}>
        {label}
      </Text>

      <View
        style={[
          styles.headerRow,
          {
            backgroundColor: colors.background.neutral,
            borderColor: colors.border,
          },
        ]}
      >
        <TouchableOpacity
          testID={`${testID}-swatch`}
          onPress={() => setExpanded((prev) => !prev)}
          activeOpacity={0.8}
          style={[
            styles.previewSwatch,
            {
              backgroundColor: normalizedValue,
              borderColor: colors.border,
            },
          ]}
        />

        <TextInput
          testID={`${testID}-hex-input`}
          value={hexInput}
          onChangeText={handleHexChange}
          onBlur={handleHexBlur}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={7}
          placeholder="#1877F2"
          placeholderTextColor={colors.text.disabled}
          style={[styles.hexInput, { color: colors.text.primary }]}
        />

        <TouchableOpacity
          testID={`${testID}-toggle`}
          onPress={() => setExpanded((prev) => !prev)}
          activeOpacity={0.75}
          style={[
            styles.toggleBtn,
            {
              backgroundColor: expanded
                ? colors.primary.main
                : colors.background.paper,
              borderColor: expanded ? colors.primary.main : colors.border,
            },
          ]}
        >
          <MaterialIcons
            name="palette"
            size={16}
            color={expanded ? '#FFF' : colors.text.primary}
          />
          <Text
            style={[
              styles.toggleText,
              { color: expanded ? '#FFF' : colors.text.primary },
            ]}
          >
            {t('color_picker.custom')}
          </Text>
          <MaterialIcons
            name={expanded ? 'expand-less' : 'expand-more'}
            size={18}
            color={expanded ? '#FFF' : colors.text.secondary}
          />
        </TouchableOpacity>
      </View>

      {expanded && (
        <View
          testID={`${testID}-sliders`}
          style={[
            styles.slidersCard,
            {
              backgroundColor: colors.background.neutral,
              borderColor: colors.border,
            },
          ]}
        >
          {/* Hue */}
          <View style={styles.sliderBlock}>
            <View style={styles.sliderLabelRow}>
              <Text
                style={[styles.sliderLabel, { color: colors.text.secondary }]}
              >
                {t('color_picker.hue')}
              </Text>
              <Text
                style={[styles.sliderValue, { color: colors.text.primary }]}
              >
                {hsv.h}°
              </Text>
            </View>
            <View style={styles.gradientSliderWrap}>
              <Svg
                width="100%"
                height={14}
                style={styles.gradientTrack}
                pointerEvents="none"
              >
                <Defs>
                  <LinearGradient
                    id={`hue-${uid}`}
                    x1="0%"
                    y1="0%"
                    x2="100%"
                    y2="0%"
                  >
                    <Stop offset="0%" stopColor="#FF0000" />
                    <Stop offset="17%" stopColor="#FFFF00" />
                    <Stop offset="33%" stopColor="#00FF00" />
                    <Stop offset="50%" stopColor="#00FFFF" />
                    <Stop offset="67%" stopColor="#0000FF" />
                    <Stop offset="83%" stopColor="#FF00FF" />
                    <Stop offset="100%" stopColor="#FF0000" />
                  </LinearGradient>
                </Defs>
                <Rect
                  x="0"
                  y="0"
                  width="100%"
                  height="14"
                  rx="7"
                  fill={`url(#hue-${uid})`}
                />
              </Svg>
              <Slider
                testID={`${testID}-hue-slider`}
                style={styles.nativeSlider}
                minimumValue={0}
                maximumValue={360}
                step={1}
                value={hsv.h}
                onValueChange={(h) => applyHsv({ ...hsv, h: Math.round(h) })}
                minimumTrackTintColor="transparent"
                maximumTrackTintColor="transparent"
                thumbTintColor={hsvToHex(hsv.h, 100, 100)}
              />
            </View>
          </View>

          {/* Saturation */}
          <View style={styles.sliderBlock}>
            <View style={styles.sliderLabelRow}>
              <Text
                style={[styles.sliderLabel, { color: colors.text.secondary }]}
              >
                {t('color_picker.saturation')}
              </Text>
              <Text
                style={[styles.sliderValue, { color: colors.text.primary }]}
              >
                {hsv.s}%
              </Text>
            </View>
            <View style={styles.gradientSliderWrap}>
              <Svg
                width="100%"
                height={14}
                style={styles.gradientTrack}
                pointerEvents="none"
              >
                <Defs>
                  <LinearGradient
                    id={`sat-${uid}`}
                    x1="0%"
                    y1="0%"
                    x2="100%"
                    y2="0%"
                  >
                    <Stop offset="0%" stopColor={satStartColor} />
                    <Stop offset="100%" stopColor={satEndColor} />
                  </LinearGradient>
                </Defs>
                <Rect
                  x="0"
                  y="0"
                  width="100%"
                  height="14"
                  rx="7"
                  fill={`url(#sat-${uid})`}
                />
              </Svg>
              <Slider
                testID={`${testID}-saturation-slider`}
                style={styles.nativeSlider}
                minimumValue={0}
                maximumValue={100}
                step={1}
                value={hsv.s}
                onValueChange={(s) => applyHsv({ ...hsv, s: Math.round(s) })}
                minimumTrackTintColor="transparent"
                maximumTrackTintColor="transparent"
                thumbTintColor={normalizedValue}
              />
            </View>
          </View>

          {/* Brightness / Value */}
          <View style={styles.sliderBlock}>
            <View style={styles.sliderLabelRow}>
              <Text
                style={[styles.sliderLabel, { color: colors.text.secondary }]}
              >
                {t('color_picker.brightness')}
              </Text>
              <Text
                style={[styles.sliderValue, { color: colors.text.primary }]}
              >
                {hsv.v}%
              </Text>
            </View>
            <View style={styles.gradientSliderWrap}>
              <Svg
                width="100%"
                height={14}
                style={styles.gradientTrack}
                pointerEvents="none"
              >
                <Defs>
                  <LinearGradient
                    id={`val-${uid}`}
                    x1="0%"
                    y1="0%"
                    x2="100%"
                    y2="0%"
                  >
                    <Stop offset="0%" stopColor="#000000" />
                    <Stop offset="100%" stopColor={valEndColor} />
                  </LinearGradient>
                </Defs>
                <Rect
                  x="0"
                  y="0"
                  width="100%"
                  height="14"
                  rx="7"
                  fill={`url(#val-${uid})`}
                />
              </Svg>
              <Slider
                testID={`${testID}-brightness-slider`}
                style={styles.nativeSlider}
                minimumValue={0}
                maximumValue={100}
                step={1}
                value={hsv.v}
                onValueChange={(v) => applyHsv({ ...hsv, v: Math.round(v) })}
                minimumTrackTintColor="transparent"
                maximumTrackTintColor="transparent"
                thumbTintColor={normalizedValue}
              />
            </View>
          </View>
        </View>
      )}

      {presets.length > 0 && (
        <View style={styles.presetsRow}>
          {presets.map((preset) => {
            const isSelected =
              normalizedValue.toLowerCase() === preset.toLowerCase();
            return (
              <TouchableOpacity
                key={preset}
                testID={`${testID}-preset-${preset.replace('#', '')}`}
                onPress={() => handleSelectPreset(preset)}
                style={[
                  styles.presetDot,
                  {
                    backgroundColor: preset,
                    borderWidth: isSelected ? 3 : 1,
                    borderColor: isSelected
                      ? colors.text.primary
                      : 'rgba(0,0,0,0.12)',
                  },
                ]}
              />
            );
          })}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    marginBottom: 4,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 8,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    padding: 8,
    gap: 10,
  },
  previewSwatch: {
    width: 34,
    height: 34,
    borderRadius: 9,
    borderWidth: 1,
  },
  hexInput: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.5,
    paddingVertical: 4,
  },
  toggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9,
    borderWidth: 1,
  },
  toggleText: {
    fontSize: 12,
    fontWeight: '700',
  },
  slidersCard: {
    marginTop: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 10,
  },
  sliderBlock: {
    gap: 2,
  },
  sliderLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sliderLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  sliderValue: {
    fontSize: 12,
    fontWeight: '700',
  },
  gradientSliderWrap: {
    height: 36,
    justifyContent: 'center',
  },
  gradientTrack: {
    position: 'absolute',
    left: 0,
    right: 0,
    borderRadius: 7,
    overflow: 'hidden',
  },
  nativeSlider: {
    width: '100%',
    height: 36,
  },
  presetsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 10,
  },
  presetDot: {
    width: 30,
    height: 30,
    borderRadius: 15,
  },
});
