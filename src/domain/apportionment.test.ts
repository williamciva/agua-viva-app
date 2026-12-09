import { describe, expect, it } from 'vitest';
import { calculateApportionment, calculateRatePerM3 } from './apportionment';

describe('apportionment engine (Largest Remainder Method)', () => {
  describe('calculateRatePerM3', () => {
    it('calculates tariff per m3 matching spreadsheet reference figures', () => {
      // Ago/2026: R$ 125,11 / 85,384 m³ = R$ 1,46526...
      const aug = calculateRatePerM3(12511, 85384);
      expect(aug.ratePerM3Reais).toBeCloseTo(1.4652628, 6);
      expect(aug.rateCentsPerM3Exact).toBeCloseTo(146.52628, 4);
      expect(aug.ratePerM3Cents).toBe(147);

      // Nov/2026: R$ 223,36 / 123,000 m³ = R$ 1,81593...
      const nov = calculateRatePerM3(22336, 123000);
      expect(nov.ratePerM3Reais).toBeCloseTo(1.815935, 5);
      expect(nov.ratePerM3Cents).toBe(182);
    });

    it('returns zeros when cost or consumption is zero', () => {
      expect(calculateRatePerM3(0, 50000)).toEqual({
        ratePerM3Reais: 0,
        rateCentsPerM3Exact: 0,
        ratePerM3Cents: 0,
      });
      expect(calculateRatePerM3(17062, 0)).toEqual({
        ratePerM3Reais: 0,
        rateCentsPerM3Exact: 0,
        ratePerM3Cents: 0,
      });
    });

    it('throws for negative or non-integer inputs', () => {
      expect(() => calculateRatePerM3(-100, 1000)).toThrow(RangeError);
      expect(() => calculateRatePerM3(100, -1000)).toThrow(RangeError);
      expect(() => calculateRatePerM3(10.5, 1000)).toThrow(RangeError);
    });
  });

  describe('calculateApportionment', () => {
    it('distributes 100 cents across 3 equal consumers summing exactly to 100 cents', () => {
      const result = calculateApportionment(100, [
        { memberId: 'zeneiva', consumptionLiters: 10000 },
        { memberId: 'colegio', consumptionLiters: 10000 },
        { memberId: 'dirceu', consumptionLiters: 10000 },
      ]);

      expect(result.totalDistributedCents).toBe(100);
      expect(result.items.reduce((acc, item) => acc + item.chargeCents, 0)).toBe(100);
      // Tied remainders and consumptions break alphabetically by memberId: colegio wins +1 cent
      expect(result.items).toEqual([
        {
          memberId: 'zeneiva',
          consumptionLiters: 10000,
          chargeCents: 33,
          sharePercent: expect.closeTo(100 / 3, 10),
          shouldCreateLedgerEntry: true,
        },
        {
          memberId: 'colegio',
          consumptionLiters: 10000,
          chargeCents: 34,
          sharePercent: expect.closeTo(100 / 3, 10),
          shouldCreateLedgerEntry: true,
        },
        {
          memberId: 'dirceu',
          consumptionLiters: 10000,
          chargeCents: 33,
          sharePercent: expect.closeTo(100 / 3, 10),
          shouldCreateLedgerEntry: true,
        },
      ]);
    });

    it('breaks remainder ties by higher consumption first, then memberId ascending', () => {
      // Total consumption = 4000 L, total cost = 10 cents
      // member-a: 1000/4000 * 10 = 2.5 -> floor 2, rem 0.5
      // member-b: 3000/4000 * 10 = 7.5 -> floor 7, rem 0.5
      // Remaining delta = 1 cent -> member-b has higher consumption, wins the cent -> 8 vs 2
      const result = calculateApportionment(10, [
        { memberId: 'member-a', consumptionLiters: 1000 },
        { memberId: 'member-b', consumptionLiters: 3000 },
      ]);

      expect(result.totalDistributedCents).toBe(10);
      expect(result.items.find((i) => i.memberId === 'member-a')?.chargeCents).toBe(2);
      expect(result.items.find((i) => i.memberId === 'member-b')?.chargeCents).toBe(8);
    });

    it('handles identical memberIds gracefully without breaking comparator symmetry', () => {
      const result = calculateApportionment(1, [
        { memberId: 'dup', consumptionLiters: 1000 },
        { memberId: 'dup', consumptionLiters: 1000 },
      ]);
      expect(result.totalDistributedCents).toBe(1);
    });

    it('exempts zero-consumption members and never generates ledger entries for them', () => {
      const result = calculateApportionment(22336, [
        { memberId: 'vanderlei-tatim', consumptionLiters: 0 },
        { memberId: 'colegio', consumptionLiters: 25000 },
        { memberId: 'ctg', consumptionLiters: 12000 },
        { memberId: 'salao', consumptionLiters: 86000 },
      ]);

      expect(result.totalConsumptionLiters).toBe(123000);
      expect(result.totalDistributedCents).toBe(22336);
      expect(result.items[0]).toEqual({
        memberId: 'vanderlei-tatim',
        consumptionLiters: 0,
        chargeCents: 0,
        sharePercent: 0,
        shouldCreateLedgerEntry: false,
      });
    });

    it('handles 1 cent split among many consumers without losing or duplicating cents', () => {
      const members = Array.from({ length: 16 }, (_, idx) => ({
        memberId: `member-${String(idx + 1).padStart(2, '0')}`,
        consumptionLiters: (idx + 1) * 1000,
      }));
      const result = calculateApportionment(1, members);

      expect(result.totalDistributedCents).toBe(1);
      expect(result.items.filter((i) => i.chargeCents === 1)).toHaveLength(1);
      expect(result.items.find((i) => i.memberId === 'member-16')?.chargeCents).toBe(1);
      expect(result.items.filter((i) => i.shouldCreateLedgerEntry)).toHaveLength(1);
    });

    it('returns zero charges when totalConsumptionLiters is zero or totalCostCents is zero', () => {
      const baseline = calculateApportionment(17062, [
        { memberId: 'colegio', consumptionLiters: 0 },
        { memberId: 'ctg', consumptionLiters: 0 },
      ]);

      expect(baseline.totalDistributedCents).toBe(0);
      expect(baseline.items.every((i) => i.chargeCents === 0 && !i.shouldCreateLedgerEntry)).toBe(
        true,
      );
      expect(baseline.items.every((i) => i.sharePercent === 0)).toBe(true);

      const freeMonth = calculateApportionment(0, [
        { memberId: 'colegio', consumptionLiters: 10000 },
        { memberId: 'ctg', consumptionLiters: 30000 },
      ]);

      expect(freeMonth.totalDistributedCents).toBe(0);
      expect(freeMonth.items[0]?.sharePercent).toBe(25);
      expect(freeMonth.items[1]?.sharePercent).toBe(75);
      expect(freeMonth.items.every((i) => !i.shouldCreateLedgerEntry)).toBe(true);
    });

    it('guarantees exact cent conservation across 16 members with prime/irrational-like ratios', () => {
      const costs = [1, 7, 99, 12511, 14754, 15498, 22336, 999999];
      const consumptions = [
        3333, 7777, 11550, 13001, 4123, 8889, 2501, 9007, 6121, 14231, 505, 19999, 8003, 1234,
        0, 6789,
      ];
      const members = consumptions.map((liters, i) => ({
        memberId: `socio-${i}`,
        consumptionLiters: liters,
      }));

      for (const cost of costs) {
        const result = calculateApportionment(cost, members);
        const sum = result.items.reduce((acc, item) => acc + item.chargeCents, 0);
        expect(sum).toBe(cost);
        expect(result.totalDistributedCents).toBe(cost);
      }
    });
  });
});
