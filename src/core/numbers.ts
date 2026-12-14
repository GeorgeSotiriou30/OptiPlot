export const EPSILON = 1e-9;

export function isZero(value: number, eps = EPSILON): boolean {
  return Math.abs(value) <= eps;
}

export function areEqual(a: number, b: number, eps = EPSILON): boolean {
  return Math.abs(a - b) <= eps;
}

export function isPositive(value: number, eps = EPSILON): boolean {
  return value > eps;
}

export function isNegative(value: number, eps = EPSILON): boolean {
  return value < -eps;
}

export function isLessOrEqual(a: number, b: number, eps = EPSILON): boolean {
  return a <= b + eps;
}

export function isGreaterOrEqual(a: number, b: number, eps = EPSILON): boolean {
  return a >= b - eps;
}

export function sanitizeZero(value: number, eps = EPSILON): number {
  if (Math.abs(value) <= eps) {
    return 0;
  }
  return Object.is(value, -0) ? 0 : value;
}

export function roundToPrecision(value: number, decimals = 6): number {
  if (!Number.isFinite(value)) {
    return value;
  }
  const factor = 10 ** decimals;
  const rounded = Math.round((value + Number.EPSILON) * factor) / factor;
  return sanitizeZero(rounded);
}

export function formatNumber(value: number, maxDecimals = 4): string {
  if (Number.isNaN(value)) {
    return 'NaN';
  }
  if (!Number.isFinite(value)) {
    return value > 0 ? '∞' : '-∞';
  }

  const clean = sanitizeZero(value);
  const nearestInt = Math.round(clean);
  if (Math.abs(clean - nearestInt) <= EPSILON) {
    return String(sanitizeZero(nearestInt));
  }

  const fixed = clean.toFixed(maxDecimals);
  const trimmed = fixed.replace(/\.?0+$/, '');
  return trimmed === '-0' ? '0' : trimmed;
}
