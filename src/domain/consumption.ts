import type {
  AtypicalConsumptionResult,
  ReadingCalculationInput,
  ReadingCalculationResult,
} from './types';

export const ATYPICAL_CONSUMPTION_MIN_LITERS = 5000;
export const ATYPICAL_CONSUMPTION_MULTIPLIER = 2;
export const ATYPICAL_CONSUMPTION_HISTORY_WINDOW = 3;
export const ATYPICAL_CONSUMPTION_WARNING_MESSAGE =
  'Consumo muito acima da média histórica — verifique erro de digitação ou possível vazamento.';

function assertNonNegativeIntegerLiters(value: number, fieldName: string): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`${fieldName} must be a non-negative integer in liters.`);
  }
}

/**
 * Calculates individual water consumption in integer liters for a member reading.
 * Handles:
 * - Initial reading for a new member (`isInitialReading = true` -> 0 L)
 * - Meter replacement (`meterReplaced = true` -> old meter delta + new meter delta)
 * - Normal reading, including lower-than-previous warning/confirmation
 */
export function calculateReadingConsumption(
  input: ReadingCalculationInput,
): ReadingCalculationResult {
  assertNonNegativeIntegerLiters(input.previousReadingLiters, 'previousReadingLiters');
  assertNonNegativeIntegerLiters(input.currentReadingLiters, 'currentReadingLiters');

  if (input.isInitialReading === true) {
    return {
      consumptionLiters: 0,
      isLowerThanPrevious: false,
      requiresConfirmation: false,
    };
  }

  if (input.meterReplaced === true) {
    const previousMeterFinal = input.previousMeterFinalLiters;
    const newMeterInitial = input.newMeterInitialLiters;

    if (previousMeterFinal === null || previousMeterFinal === undefined) {
      throw new RangeError(
        'previousMeterFinalLiters is required when meterReplaced is true.',
      );
    }
    if (newMeterInitial === null || newMeterInitial === undefined) {
      throw new RangeError('newMeterInitialLiters is required when meterReplaced is true.');
    }

    assertNonNegativeIntegerLiters(previousMeterFinal, 'previousMeterFinalLiters');
    assertNonNegativeIntegerLiters(newMeterInitial, 'newMeterInitialLiters');

    const oldMeterConsumption = Math.max(0, previousMeterFinal - input.previousReadingLiters);
    const newMeterConsumption = Math.max(0, input.currentReadingLiters - newMeterInitial);

    return {
      consumptionLiters: oldMeterConsumption + newMeterConsumption,
      isLowerThanPrevious: false,
      requiresConfirmation: false,
    };
  }

  if (input.currentReadingLiters < input.previousReadingLiters) {
    return {
      consumptionLiters: 0,
      isLowerThanPrevious: true,
      requiresConfirmation: input.lowerThanPreviousConfirmed !== true,
    };
  }

  return {
    consumptionLiters: input.currentReadingLiters - input.previousReadingLiters,
    isLowerThanPrevious: false,
    requiresConfirmation: false,
  };
}

/**
 * Always computes total monthly consumption by summing individual valid consumptions,
 * never by subtracting raw totals of meter readings.
 */
export function calculateTotalConsumptionLiters(
  consumptions: readonly { readonly consumptionLiters: number }[],
): number {
  let total = 0;
  for (const item of consumptions) {
    assertNonNegativeIntegerLiters(item.consumptionLiters, 'consumptionLiters');
    total += item.consumptionLiters;
  }
  return total;
}

/**
 * Detects atypical consumption (possible typing error or leak) without blocking save.
 * Compares `consumptionLiters` against the mean of the last up to 3 valid regular
 * periods with consumption > 0 for the same member (ordered chronologically oldest -> newest).
 */
export function detectAtypicalConsumption(
  consumptionLiters: number,
  historicalRegularConsumptionsLiters: readonly number[],
): AtypicalConsumptionResult {
  assertNonNegativeIntegerLiters(consumptionLiters, 'consumptionLiters');

  const validPositiveHistory: number[] = [];
  for (const value of historicalRegularConsumptionsLiters) {
    assertNonNegativeIntegerLiters(value, 'historicalRegularConsumptionsLiters[]');
    if (value > 0) {
      validPositiveHistory.push(value);
    }
  }

  const recentWindow = validPositiveHistory.slice(-ATYPICAL_CONSUMPTION_HISTORY_WINDOW);
  if (recentWindow.length === 0) {
    return {
      isAtypical: false,
      averageLiters: null,
      ratio: null,
      sampleCount: 0,
      message: null,
    };
  }

  let sum = 0;
  for (const value of recentWindow) {
    sum += value;
  }

  const averageLiters = sum / recentWindow.length;
  const ratio = consumptionLiters / averageLiters;
  const isAtypical =
    consumptionLiters > ATYPICAL_CONSUMPTION_MULTIPLIER * averageLiters &&
    consumptionLiters > ATYPICAL_CONSUMPTION_MIN_LITERS;

  return {
    isAtypical,
    averageLiters,
    ratio,
    sampleCount: recentWindow.length,
    message: isAtypical ? ATYPICAL_CONSUMPTION_WARNING_MESSAGE : null,
  };
}
