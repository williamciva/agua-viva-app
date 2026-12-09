import { describe, expect, it } from 'vitest';
import {
  ATYPICAL_CONSUMPTION_WARNING_MESSAGE,
  calculateReadingConsumption,
  calculateTotalConsumptionLiters,
  detectAtypicalConsumption,
} from './consumption';

describe('consumption calculation engine', () => {
  describe('calculateReadingConsumption', () => {
    it('calculates normal consumption accurately in integer liters', () => {
      const result = calculateReadingConsumption({
        previousReadingLiters: 5952300,
        currentReadingLiters: 5963850,
      });

      expect(result).toEqual({
        consumptionLiters: 11550,
        isLowerThanPrevious: false,
        requiresConfirmation: false,
      });
    });

    it('returns zero consumption when reading did not change (e.g., Vanderlei Tatim)', () => {
      const result = calculateReadingConsumption({
        previousReadingLiters: 183120,
        currentReadingLiters: 183120,
      });

      expect(result).toEqual({
        consumptionLiters: 0,
        isLowerThanPrevious: false,
        requiresConfirmation: false,
      });
    });

    it('returns zero consumption for initial reading of a new member', () => {
      const result = calculateReadingConsumption({
        previousReadingLiters: 0,
        currentReadingLiters: 1250400,
        isInitialReading: true,
      });

      expect(result).toEqual({
        consumptionLiters: 0,
        isLowerThanPrevious: false,
        requiresConfirmation: false,
      });
    });

    it('flags lower-than-previous reading and requires confirmation when not yet confirmed', () => {
      // Historical case: Dirceu in Sep/2026 dropped from 1611.035 to 1611.000
      const unconfirmed = calculateReadingConsumption({
        previousReadingLiters: 1611035,
        currentReadingLiters: 1611000,
      });

      expect(unconfirmed).toEqual({
        consumptionLiters: 0,
        isLowerThanPrevious: true,
        requiresConfirmation: true,
      });

      const confirmed = calculateReadingConsumption({
        previousReadingLiters: 1611035,
        currentReadingLiters: 1611000,
        lowerThanPreviousConfirmed: true,
      });

      expect(confirmed).toEqual({
        consumptionLiters: 0,
        isLowerThanPrevious: true,
        requiresConfirmation: false,
      });
    });

    it('calculates consumption across meter replacement', () => {
      const result = calculateReadingConsumption({
        previousReadingLiters: 9985000,
        currentReadingLiters: 4250,
        meterReplaced: true,
        previousMeterFinalLiters: 9992300,
        newMeterInitialLiters: 100,
      });

      // Old meter: 9992300 - 9985000 = 7300 L
      // New meter: 4250 - 100 = 4150 L
      // Total: 11450 L (11.450 m3)
      expect(result).toEqual({
        consumptionLiters: 11450,
        isLowerThanPrevious: false,
        requiresConfirmation: false,
      });
    });

    it('clamps negative meter replacement deltas to zero', () => {
      const result = calculateReadingConsumption({
        previousReadingLiters: 5000,
        currentReadingLiters: 200,
        meterReplaced: true,
        previousMeterFinalLiters: 4000,
        newMeterInitialLiters: 500,
      });

      expect(result.consumptionLiters).toBe(0);
    });

    it('throws when meterReplaced is true without required fields or with invalid liters', () => {
      expect(() =>
        calculateReadingConsumption({
          previousReadingLiters: 1000,
          currentReadingLiters: 500,
          meterReplaced: true,
          previousMeterFinalLiters: null,
          newMeterInitialLiters: 0,
        }),
      ).toThrow(RangeError);

      expect(() =>
        calculateReadingConsumption({
          previousReadingLiters: 1000,
          currentReadingLiters: 500,
          meterReplaced: true,
          previousMeterFinalLiters: 1200,
          newMeterInitialLiters: undefined,
        }),
      ).toThrow(RangeError);

      expect(() =>
        calculateReadingConsumption({
          previousReadingLiters: -1,
          currentReadingLiters: 100,
        }),
      ).toThrow(RangeError);

      expect(() =>
        calculateReadingConsumption({
          previousReadingLiters: 100,
          currentReadingLiters: 100.5,
        }),
      ).toThrow(RangeError);
    });
  });

  describe('calculateTotalConsumptionLiters', () => {
    it('sums individual valid consumptions rather than subtracting raw totals', () => {
      expect(
        calculateTotalConsumptionLiters([
          { consumptionLiters: 11550 },
          { consumptionLiters: 0 },
          { consumptionLiters: 77440 },
        ]),
      ).toBe(88990);
    });

    it('throws for negative or non-integer consumption values', () => {
      expect(() => calculateTotalConsumptionLiters([{ consumptionLiters: -5 }])).toThrow(
        RangeError,
      );
    });
  });

  describe('detectAtypicalConsumption', () => {
    it('returns non-atypical when there is no positive history', () => {
      expect(detectAtypicalConsumption(15000, [])).toEqual({
        isAtypical: false,
        averageLiters: null,
        ratio: null,
        sampleCount: 0,
        message: null,
      });

      expect(detectAtypicalConsumption(15000, [0, 0, 0])).toEqual({
        isAtypical: false,
        averageLiters: null,
        ratio: null,
        sampleCount: 0,
        message: null,
      });
    });

    it('flags atypical consumption when exceeding 2x average of last 3 positive periods and > 5000 L', () => {
      // History includes older outlier (50000) and zero periods that must be ignored;
      // last 3 positive periods: 6000, 7000, 8000 -> avg 7000 L -> threshold 14000 L
      const result = detectAtypicalConsumption(15000, [50000, 0, 6000, 0, 7000, 8000]);

      expect(result.isAtypical).toBe(true);
      expect(result.averageLiters).toBe(7000);
      expect(result.sampleCount).toBe(3);
      expect(result.ratio).toBeCloseTo(15000 / 7000, 6);
      expect(result.message).toBe(ATYPICAL_CONSUMPTION_WARNING_MESSAGE);
    });

    it('does not flag when consumption is <= 5000 L even if > 2x small average', () => {
      const result = detectAtypicalConsumption(5000, [1000, 1000, 1000]);
      expect(result.isAtypical).toBe(false);
      expect(result.message).toBeNull();
    });

    it('does not flag when consumption is exactly 2x average (strictly greater required)', () => {
      const result = detectAtypicalConsumption(14000, [7000, 7000]);
      expect(result.isAtypical).toBe(false);
      expect(result.sampleCount).toBe(2);
      expect(result.message).toBeNull();
    });

    it('rejects negative values in current or historical consumption', () => {
      expect(() => detectAtypicalConsumption(-10, [5000])).toThrow(RangeError);
      expect(() => detectAtypicalConsumption(5000, [5000, -1])).toThrow(RangeError);
    });
  });
});
