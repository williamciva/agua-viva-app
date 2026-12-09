import type {
  ApportionmentItem,
  ApportionmentResult,
  MemberConsumptionInput,
  RatePerM3Result,
} from './types';

function assertNonNegativeInteger(value: number, fieldName: string): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`${fieldName} must be a non-negative safe integer.`);
  }
}

export function calculateRatePerM3(
  totalCostCents: number,
  totalConsumptionLiters: number,
): RatePerM3Result {
  assertNonNegativeInteger(totalCostCents, 'totalCostCents');
  assertNonNegativeInteger(totalConsumptionLiters, 'totalConsumptionLiters');

  if (totalCostCents === 0 || totalConsumptionLiters === 0) {
    return {
      ratePerM3Reais: 0,
      rateCentsPerM3Exact: 0,
      ratePerM3Cents: 0,
    };
  }

  const rateCentsPerM3Exact = (totalCostCents * 1000) / totalConsumptionLiters;
  const ratePerM3Reais = rateCentsPerM3Exact / 100;
  const ratePerM3Cents = Math.round(rateCentsPerM3Exact);

  return {
    ratePerM3Reais,
    rateCentsPerM3Exact,
    ratePerM3Cents,
  };
}

interface QuotaWorkingEntry {
  readonly index: number;
  readonly memberId: string;
  readonly consumptionLiters: number;
  readonly floorCents: number;
  readonly remainderNumerator: bigint;
}

/**
 * Distributes `totalCostCents` proportionally across members using the
 * Largest Remainder Method (Hamilton method) with exact BigInt remainders.
 *
 * Guarantees `SUM(chargeCents) === totalCostCents` whenever `totalConsumptionLiters > 0`.
 * Members with 0 consumption receive 0 cents and do not generate ledger entries.
 */
export function calculateApportionment(
  totalCostCents: number,
  members: readonly MemberConsumptionInput[],
): ApportionmentResult {
  assertNonNegativeInteger(totalCostCents, 'totalCostCents');

  let totalConsumptionLiters = 0;
  for (const member of members) {
    assertNonNegativeInteger(member.consumptionLiters, `consumptionLiters(${member.memberId})`);
    totalConsumptionLiters += member.consumptionLiters;
  }

  const rate = calculateRatePerM3(totalCostCents, totalConsumptionLiters);

  if (totalConsumptionLiters === 0 || totalCostCents === 0) {
    const items: ApportionmentItem[] = members.map((member) => ({
      memberId: member.memberId,
      consumptionLiters: member.consumptionLiters,
      chargeCents: 0,
      sharePercent:
        totalConsumptionLiters === 0
          ? 0
          : (member.consumptionLiters / totalConsumptionLiters) * 100,
      shouldCreateLedgerEntry: false,
    }));

    return {
      totalCostCents,
      totalConsumptionLiters,
      rate,
      items,
      totalDistributedCents: 0,
    };
  }

  const totalCostBig = BigInt(totalCostCents);
  const totalConsumptionBig = BigInt(totalConsumptionLiters);

  const billableEntries: QuotaWorkingEntry[] = [];
  const chargesByIndex = new Array<number>(members.length).fill(0);
  let floorSum = 0;

  for (let index = 0; index < members.length; index += 1) {
    const member = members[index]!;
    if (member.consumptionLiters === 0) {
      continue;
    }

    const numerator = totalCostBig * BigInt(member.consumptionLiters);
    const floorCents = Number(numerator / totalConsumptionBig);
    const remainderNumerator = numerator % totalConsumptionBig;

    chargesByIndex[index] = floorCents;
    floorSum += floorCents;

    billableEntries.push({
      index,
      memberId: member.memberId,
      consumptionLiters: member.consumptionLiters,
      floorCents,
      remainderNumerator,
    });
  }

  const remainingCentsToDistribute = totalCostCents - floorSum;

  billableEntries.sort((a, b) => {
    if (b.remainderNumerator !== a.remainderNumerator) {
      return b.remainderNumerator > a.remainderNumerator ? 1 : -1;
    }
    if (b.consumptionLiters !== a.consumptionLiters) {
      return b.consumptionLiters - a.consumptionLiters;
    }
    return a.memberId < b.memberId ? -1 : a.memberId > b.memberId ? 1 : 0;
  });

  for (let i = 0; i < remainingCentsToDistribute; i += 1) {
    const winner = billableEntries[i]!;
    chargesByIndex[winner.index] = chargesByIndex[winner.index]! + 1;
  }

  let totalDistributedCents = 0;
  const items: ApportionmentItem[] = members.map((member, index) => {
    const chargeCents = chargesByIndex[index]!;
    totalDistributedCents += chargeCents;
    return {
      memberId: member.memberId,
      consumptionLiters: member.consumptionLiters,
      chargeCents,
      sharePercent: (member.consumptionLiters / totalConsumptionLiters) * 100,
      shouldCreateLedgerEntry: chargeCents > 0,
    };
  });

  return {
    totalCostCents,
    totalConsumptionLiters,
    rate,
    items,
    totalDistributedCents,
  };
}
