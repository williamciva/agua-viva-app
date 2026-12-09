import { describe, expect, it } from 'vitest';
import {
  getNextThemePreference,
  isValidThemePreference,
  resolveTheme,
} from './theme-context';

describe('theme preference resolution', () => {
  it('validates stored theme preferences', () => {
    expect(isValidThemePreference('system')).toBe(true);
    expect(isValidThemePreference('light')).toBe(true);
    expect(isValidThemePreference('dark')).toBe(true);
    expect(isValidThemePreference('sepia')).toBe(false);
    expect(isValidThemePreference(null)).toBe(false);
  });

  it('follows device preference when set to system and honors explicit overrides', () => {
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
    expect(resolveTheme('light', true)).toBe('light');
  });

  it('cycles cleanly between system, light, and dark', () => {
    expect(getNextThemePreference('system')).toBe('light');
    expect(getNextThemePreference('light')).toBe('dark');
    expect(getNextThemePreference('dark')).toBe('system');
  });
});
