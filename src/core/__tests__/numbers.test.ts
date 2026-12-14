import { describe, expect, it } from 'vitest';
import {
  EPSILON,
  areEqual,
  formatNumber,
  isGreaterOrEqual,
  isLessOrEqual,
  isNegative,
  isPositive,
  isZero,
  roundToPrecision,
  sanitizeZero,
} from '../numbers';

describe('numbers utilities', () => {
  it('defines EPSILON as 1e-9', () => {
    expect(EPSILON).toBe(1e-9);
  });

  it('checks zero and equality within EPSILON', () => {
    expect(isZero(0)).toBe(true);
    expect(isZero(-0)).toBe(true);
    expect(isZero(5e-10)).toBe(true);
    expect(isZero(-5e-10)).toBe(true);
    expect(isZero(1e-6)).toBe(false);

    expect(areEqual(0.1 + 0.2, 0.3)).toBe(true);
    expect(areEqual(2, 2 + 1e-11)).toBe(true);
    expect(areEqual(2, 2.001)).toBe(false);
  });

  it('checks sign and inequalities with tolerance', () => {
    expect(isPositive(1e-6)).toBe(true);
    expect(isPositive(1e-12)).toBe(false);
    expect(isNegative(-1e-6)).toBe(true);
    expect(isNegative(-1e-12)).toBe(false);

    expect(isLessOrEqual(1 + 1e-12, 1)).toBe(true);
    expect(isLessOrEqual(1.01, 1)).toBe(false);
    expect(isGreaterOrEqual(1 - 1e-12, 1)).toBe(true);
    expect(isGreaterOrEqual(0.99, 1)).toBe(false);
  });

  it('sanitizes negative zero and sub-epsilon noise', () => {
    expect(Object.is(sanitizeZero(-0), 0)).toBe(true);
    expect(Object.is(sanitizeZero(-1e-12), 0)).toBe(true);
    expect(Object.is(sanitizeZero(1e-12), 0)).toBe(true);
    expect(sanitizeZero(3.5)).toBe(3.5);
  });

  it('rounds floating-point noise cleanly', () => {
    expect(roundToPrecision(2.0000000000004)).toBe(2);
    expect(Object.is(roundToPrecision(-0.0000000001), 0)).toBe(true);
    expect(roundToPrecision(1 / 3, 4)).toBe(0.3333);
    expect(roundToPrecision(Infinity)).toBe(Infinity);
  });

  it('formats numbers cleanly without -0 or float artifacts', () => {
    expect(formatNumber(-0)).toBe('0');
    expect(formatNumber(-1e-12)).toBe('0');
    expect(formatNumber(2.0000000000004)).toBe('2');
    expect(formatNumber(3.5)).toBe('3.5');
    expect(formatNumber(1.23456)).toBe('1.2346');
    expect(formatNumber(-4.2500)).toBe('-4.25');
    expect(formatNumber(Infinity)).toBe('∞');
    expect(formatNumber(-Infinity)).toBe('-∞');
    expect(formatNumber(Number.NaN)).toBe('NaN');
  });
});
