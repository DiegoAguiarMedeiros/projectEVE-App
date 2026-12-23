import React, { act } from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import {
  ColorPickerField,
  hexToHsv,
  hsvToHex,
  normalizeHex,
} from '../ColorPickerField';

describe('ColorPickerField (Molecule)', () => {
  it('converts between hex and HSV accurately', () => {
    expect(normalizeHex('abc')).toBe('#AABBCC');
    expect(normalizeHex('#8a05be')).toBe('#8A05BE');
    expect(normalizeHex('invalid')).toBeNull();

    expect(hexToHsv('#FF0000')).toEqual({ h: 0, s: 100, v: 100 });
    expect(hsvToHex(0, 100, 100)).toBe('#FF0000');
    expect(hsvToHex(120, 100, 100)).toBe('#00FF00');
    expect(hsvToHex(240, 100, 100)).toBe('#0000FF');
  });

  it('allows entering any custom hex color freely', () => {
    const onChange = jest.fn();
    const { getByTestId } = render(
      <ColorPickerField
        label="Cor"
        value="#1877F2"
        onChange={onChange}
        testID="test-color"
      />
    );

    fireEvent.changeText(getByTestId('test-color-hex-input'), '#8a05be');
    expect(onChange).toHaveBeenCalledWith('#8A05BE');
  });

  it('expands HSV sliders on toggle and updates color from sliders', () => {
    const onChange = jest.fn();
    const { getByTestId, queryByTestId } = render(
      <ColorPickerField
        label="Cor"
        value="#FF0000"
        onChange={onChange}
        testID="test-color"
      />
    );

    expect(queryByTestId('test-color-sliders')).toBeNull();

    fireEvent.press(getByTestId('test-color-toggle'));
    expect(getByTestId('test-color-sliders')).toBeTruthy();

    act(() => {
      getByTestId('test-color-hue-slider').props.onValueChange(120);
    });
    expect(onChange).toHaveBeenCalledWith('#00FF00');
  });

  it('allows selecting a quick preset swatch', () => {
    const onChange = jest.fn();
    const { getByTestId } = render(
      <ColorPickerField
        label="Cor"
        value="#1877F2"
        onChange={onChange}
        presets={['#1877F2', '#22C55E']}
        testID="test-color"
      />
    );

    fireEvent.press(getByTestId('test-color-preset-22C55E'));
    expect(onChange).toHaveBeenCalledWith('#22C55E');
  });
});
