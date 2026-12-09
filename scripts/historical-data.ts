// Auto-generated from Água Viva Campo Novo.ods (Jul–Nov/2026)
// Exact integer liters and integer cents preserving historical accounting fidelity.

export interface SeedMember {
  readonly id: string;
  readonly name: string;
  readonly type: 'residential' | 'community';
  readonly sort_order: number;
  readonly active: boolean;
}

export interface SeedPeriod {
  readonly id: string;
  readonly label: string;
  readonly reference_date: string;
  readonly due_date: string;
  readonly kind: 'baseline' | 'regular';
  readonly status: 'open' | 'readings_closed' | 'closed';
  readonly readings_locked: boolean;
  readonly accounting_locked: boolean;
  readonly total_cost_cents: number;
  readonly total_consumption_liters: number;
  readonly rate_per_m3_cents: number;
  readonly notes: string | null;
}

export interface SeedCost {
  readonly id: string;
  readonly period_id: string;
  readonly category: 'electricity' | 'maintenance' | 'operational' | 'other';
  readonly description: string;
  readonly amount_cents: number;
}

export interface SeedReading {
  readonly id: string;
  readonly period_id: string;
  readonly member_id: string;
  readonly previous_reading_liters: number;
  readonly current_reading_liters: number;
  readonly is_initial_reading: boolean;
  readonly meter_replaced: boolean;
  readonly lower_than_previous_confirmed: boolean;
  readonly consumption_liters: number;
  readonly notes: string | null;
}

export interface SeedLedgerEntry {
  readonly id: string;
  readonly period_id: string;
  readonly member_id: string;
  readonly type: 'rateio';
  readonly direction: 'debit';
  readonly amount_cents: number;
  readonly paid_cents: number;
  readonly due_date: string;
  readonly status: 'pending' | 'paid';
  readonly reason: string;
}

export interface SeedLedgerPayment {
  readonly entry_id: string;
  readonly period_id: string;
  readonly amount_cents: number;
  readonly paid_at: string;
  readonly method: 'pix';
  readonly note: string;
}

export const SEED_MEMBERS: readonly SeedMember[] = [
  {
    "id": "colegio",
    "name": "Colégio",
    "type": "community",
    "sort_order": 1,
    "active": true
  },
  {
    "id": "ctg",
    "name": "CTG",
    "type": "community",
    "sort_order": 2,
    "active": true
  },
  {
    "id": "dirceu",
    "name": "Dirceu",
    "type": "residential",
    "sort_order": 3,
    "active": true
  },
  {
    "id": "fabio-dalponte",
    "name": "Fabio Dalponte",
    "type": "residential",
    "sort_order": 4,
    "active": true
  },
  {
    "id": "iracema",
    "name": "Iracema",
    "type": "residential",
    "sort_order": 5,
    "active": true
  },
  {
    "id": "joao-cunha",
    "name": "João Cunha",
    "type": "residential",
    "sort_order": 6,
    "active": true
  },
  {
    "id": "leonir-dalponte",
    "name": "Leonir Dalponte",
    "type": "residential",
    "sort_order": 7,
    "active": true
  },
  {
    "id": "lurdes",
    "name": "Lurdes",
    "type": "residential",
    "sort_order": 8,
    "active": true
  },
  {
    "id": "matheus-basso",
    "name": "Matheus Basso",
    "type": "residential",
    "sort_order": 9,
    "active": true
  },
  {
    "id": "nair",
    "name": "Nair",
    "type": "residential",
    "sort_order": 10,
    "active": true
  },
  {
    "id": "posto-de-saude",
    "name": "Posto de Saúde",
    "type": "community",
    "sort_order": 11,
    "active": true
  },
  {
    "id": "salao",
    "name": "Salão",
    "type": "community",
    "sort_order": 12,
    "active": true
  },
  {
    "id": "vanderlei-tatim",
    "name": "Vanderlei Tatim",
    "type": "residential",
    "sort_order": 13,
    "active": true
  },
  {
    "id": "vina",
    "name": "Vina",
    "type": "residential",
    "sort_order": 14,
    "active": true
  },
  {
    "id": "walmor",
    "name": "Walmor",
    "type": "residential",
    "sort_order": 15,
    "active": true
  },
  {
    "id": "zeneiva",
    "name": "Zeneiva",
    "type": "residential",
    "sort_order": 16,
    "active": true
  }
];

export const SEED_PERIODS: readonly SeedPeriod[] = [
  {
    "id": "2026-07",
    "label": "Julho/2026",
    "reference_date": "2026-07-01",
    "due_date": "2026-08-05",
    "kind": "baseline",
    "status": "closed",
    "readings_locked": true,
    "accounting_locked": true,
    "total_cost_cents": 17062,
    "total_consumption_liters": 0,
    "rate_per_m3_cents": 0,
    "notes": "Mês marco zero (leituras iniciais sem rateio)."
  },
  {
    "id": "2026-08",
    "label": "Agosto/2026",
    "reference_date": "2026-08-01",
    "due_date": "2026-09-05",
    "kind": "regular",
    "status": "closed",
    "readings_locked": true,
    "accounting_locked": true,
    "total_cost_cents": 12511,
    "total_consumption_liters": 85384,
    "rate_per_m3_cents": 147,
    "notes": null
  },
  {
    "id": "2026-09",
    "label": "Setembro/2026",
    "reference_date": "2026-09-01",
    "due_date": "2026-10-06",
    "kind": "regular",
    "status": "closed",
    "readings_locked": true,
    "accounting_locked": true,
    "total_cost_cents": 14754,
    "total_consumption_liters": 88990,
    "rate_per_m3_cents": 166,
    "notes": "Importado da planilha original (Set/2026). Valores históricos de rateio preservados para fidelidade contábil."
  },
  {
    "id": "2026-10",
    "label": "Outubro/2026",
    "reference_date": "2026-10-01",
    "due_date": "2026-11-05",
    "kind": "regular",
    "status": "closed",
    "readings_locked": true,
    "accounting_locked": true,
    "total_cost_cents": 15498,
    "total_consumption_liters": 107000,
    "rate_per_m3_cents": 145,
    "notes": null
  },
  {
    "id": "2026-11",
    "label": "Novembro/2026",
    "reference_date": "2026-11-01",
    "due_date": "2026-12-06",
    "kind": "regular",
    "status": "readings_closed",
    "readings_locked": true,
    "accounting_locked": false,
    "total_cost_cents": 22336,
    "total_consumption_liters": 123000,
    "rate_per_m3_cents": 182,
    "notes": null
  }
];

export const SEED_COSTS: readonly SeedCost[] = [
  {
    "id": "2026-07_electricity",
    "period_id": "2026-07",
    "category": "electricity",
    "description": "Conta de energia elétrica — Julho/2026",
    "amount_cents": 17062
  },
  {
    "id": "2026-08_electricity",
    "period_id": "2026-08",
    "category": "electricity",
    "description": "Conta de energia elétrica — Agosto/2026",
    "amount_cents": 12511
  },
  {
    "id": "2026-09_electricity",
    "period_id": "2026-09",
    "category": "electricity",
    "description": "Conta de energia elétrica — Setembro/2026",
    "amount_cents": 14754
  },
  {
    "id": "2026-10_electricity",
    "period_id": "2026-10",
    "category": "electricity",
    "description": "Conta de energia elétrica — Outubro/2026",
    "amount_cents": 15498
  },
  {
    "id": "2026-11_electricity",
    "period_id": "2026-11",
    "category": "electricity",
    "description": "Conta de energia elétrica — Novembro/2026",
    "amount_cents": 22336
  }
];

export const SEED_READINGS: readonly SeedReading[] = [
  {
    "id": "2026-07_colegio",
    "period_id": "2026-07",
    "member_id": "colegio",
    "previous_reading_liters": 0,
    "current_reading_liters": 5963850,
    "is_initial_reading": true,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 0,
    "notes": null
  },
  {
    "id": "2026-07_ctg",
    "period_id": "2026-07",
    "member_id": "ctg",
    "previous_reading_liters": 0,
    "current_reading_liters": 141713,
    "is_initial_reading": true,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 0,
    "notes": null
  },
  {
    "id": "2026-07_dirceu",
    "period_id": "2026-07",
    "member_id": "dirceu",
    "previous_reading_liters": 0,
    "current_reading_liters": 1610198,
    "is_initial_reading": true,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 0,
    "notes": null
  },
  {
    "id": "2026-07_fabio-dalponte",
    "period_id": "2026-07",
    "member_id": "fabio-dalponte",
    "previous_reading_liters": 0,
    "current_reading_liters": 2399000,
    "is_initial_reading": true,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 0,
    "notes": null
  },
  {
    "id": "2026-07_iracema",
    "period_id": "2026-07",
    "member_id": "iracema",
    "previous_reading_liters": 0,
    "current_reading_liters": 1944480,
    "is_initial_reading": true,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 0,
    "notes": null
  },
  {
    "id": "2026-07_joao-cunha",
    "period_id": "2026-07",
    "member_id": "joao-cunha",
    "previous_reading_liters": 0,
    "current_reading_liters": 865700,
    "is_initial_reading": true,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 0,
    "notes": null
  },
  {
    "id": "2026-07_leonir-dalponte",
    "period_id": "2026-07",
    "member_id": "leonir-dalponte",
    "previous_reading_liters": 0,
    "current_reading_liters": 3323000,
    "is_initial_reading": true,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 0,
    "notes": null
  },
  {
    "id": "2026-07_lurdes",
    "period_id": "2026-07",
    "member_id": "lurdes",
    "previous_reading_liters": 0,
    "current_reading_liters": 4898210,
    "is_initial_reading": true,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 0,
    "notes": null
  },
  {
    "id": "2026-07_matheus-basso",
    "period_id": "2026-07",
    "member_id": "matheus-basso",
    "previous_reading_liters": 0,
    "current_reading_liters": 61720,
    "is_initial_reading": true,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 0,
    "notes": null
  },
  {
    "id": "2026-07_nair",
    "period_id": "2026-07",
    "member_id": "nair",
    "previous_reading_liters": 0,
    "current_reading_liters": 1232780,
    "is_initial_reading": true,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 0,
    "notes": null
  },
  {
    "id": "2026-07_posto-de-saude",
    "period_id": "2026-07",
    "member_id": "posto-de-saude",
    "previous_reading_liters": 0,
    "current_reading_liters": 513220,
    "is_initial_reading": true,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 0,
    "notes": null
  },
  {
    "id": "2026-07_salao",
    "period_id": "2026-07",
    "member_id": "salao",
    "previous_reading_liters": 0,
    "current_reading_liters": 1793400,
    "is_initial_reading": true,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 0,
    "notes": null
  },
  {
    "id": "2026-07_vanderlei-tatim",
    "period_id": "2026-07",
    "member_id": "vanderlei-tatim",
    "previous_reading_liters": 0,
    "current_reading_liters": 183120,
    "is_initial_reading": true,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 0,
    "notes": null
  },
  {
    "id": "2026-07_vina",
    "period_id": "2026-07",
    "member_id": "vina",
    "previous_reading_liters": 0,
    "current_reading_liters": 4435160,
    "is_initial_reading": true,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 0,
    "notes": null
  },
  {
    "id": "2026-07_walmor",
    "period_id": "2026-07",
    "member_id": "walmor",
    "previous_reading_liters": 0,
    "current_reading_liters": 6063170,
    "is_initial_reading": true,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 0,
    "notes": null
  },
  {
    "id": "2026-07_zeneiva",
    "period_id": "2026-07",
    "member_id": "zeneiva",
    "previous_reading_liters": 0,
    "current_reading_liters": 2223060,
    "is_initial_reading": true,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 0,
    "notes": null
  },
  {
    "id": "2026-08_colegio",
    "period_id": "2026-08",
    "member_id": "colegio",
    "previous_reading_liters": 5963850,
    "current_reading_liters": 5975400,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 11550,
    "notes": null
  },
  {
    "id": "2026-08_ctg",
    "period_id": "2026-08",
    "member_id": "ctg",
    "previous_reading_liters": 141713,
    "current_reading_liters": 146403,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 4690,
    "notes": null
  },
  {
    "id": "2026-08_dirceu",
    "period_id": "2026-08",
    "member_id": "dirceu",
    "previous_reading_liters": 1610198,
    "current_reading_liters": 1611035,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 837,
    "notes": null
  },
  {
    "id": "2026-08_fabio-dalponte",
    "period_id": "2026-08",
    "member_id": "fabio-dalponte",
    "previous_reading_liters": 2399000,
    "current_reading_liters": 2399000,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 0,
    "notes": null
  },
  {
    "id": "2026-08_iracema",
    "period_id": "2026-08",
    "member_id": "iracema",
    "previous_reading_liters": 1944480,
    "current_reading_liters": 1950971,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 6491,
    "notes": null
  },
  {
    "id": "2026-08_joao-cunha",
    "period_id": "2026-08",
    "member_id": "joao-cunha",
    "previous_reading_liters": 865700,
    "current_reading_liters": 868000,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 2300,
    "notes": null
  },
  {
    "id": "2026-08_leonir-dalponte",
    "period_id": "2026-08",
    "member_id": "leonir-dalponte",
    "previous_reading_liters": 3323000,
    "current_reading_liters": 3323000,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 0,
    "notes": null
  },
  {
    "id": "2026-08_lurdes",
    "period_id": "2026-08",
    "member_id": "lurdes",
    "previous_reading_liters": 4898210,
    "current_reading_liters": 4907930,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 9720,
    "notes": null
  },
  {
    "id": "2026-08_matheus-basso",
    "period_id": "2026-08",
    "member_id": "matheus-basso",
    "previous_reading_liters": 61720,
    "current_reading_liters": 62257,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 537,
    "notes": null
  },
  {
    "id": "2026-08_nair",
    "period_id": "2026-08",
    "member_id": "nair",
    "previous_reading_liters": 1232780,
    "current_reading_liters": 1242442,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 9662,
    "notes": null
  },
  {
    "id": "2026-08_posto-de-saude",
    "period_id": "2026-08",
    "member_id": "posto-de-saude",
    "previous_reading_liters": 513220,
    "current_reading_liters": 523377,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 10157,
    "notes": null
  },
  {
    "id": "2026-08_salao",
    "period_id": "2026-08",
    "member_id": "salao",
    "previous_reading_liters": 1793400,
    "current_reading_liters": 1799000,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 5600,
    "notes": null
  },
  {
    "id": "2026-08_vanderlei-tatim",
    "period_id": "2026-08",
    "member_id": "vanderlei-tatim",
    "previous_reading_liters": 183120,
    "current_reading_liters": 183120,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 0,
    "notes": null
  },
  {
    "id": "2026-08_vina",
    "period_id": "2026-08",
    "member_id": "vina",
    "previous_reading_liters": 4435160,
    "current_reading_liters": 4442160,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 7000,
    "notes": null
  },
  {
    "id": "2026-08_walmor",
    "period_id": "2026-08",
    "member_id": "walmor",
    "previous_reading_liters": 6063170,
    "current_reading_liters": 6068440,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 5270,
    "notes": null
  },
  {
    "id": "2026-08_zeneiva",
    "period_id": "2026-08",
    "member_id": "zeneiva",
    "previous_reading_liters": 2223060,
    "current_reading_liters": 2234630,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 11570,
    "notes": null
  },
  {
    "id": "2026-09_colegio",
    "period_id": "2026-09",
    "member_id": "colegio",
    "previous_reading_liters": 5975400,
    "current_reading_liters": 5982000,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 6600,
    "notes": null
  },
  {
    "id": "2026-09_ctg",
    "period_id": "2026-09",
    "member_id": "ctg",
    "previous_reading_liters": 146403,
    "current_reading_liters": 164000,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 17597,
    "notes": null
  },
  {
    "id": "2026-09_dirceu",
    "period_id": "2026-09",
    "member_id": "dirceu",
    "previous_reading_liters": 1611035,
    "current_reading_liters": 1611000,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": true,
    "consumption_liters": 0,
    "notes": "Importação histórica (Set/2026): leitura da planilha (1611,000 m³) inferior à anterior (1611,035 m³); consumo zerado preservando fidelidade contábil."
  },
  {
    "id": "2026-09_fabio-dalponte",
    "period_id": "2026-09",
    "member_id": "fabio-dalponte",
    "previous_reading_liters": 2399000,
    "current_reading_liters": 2404000,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 5000,
    "notes": null
  },
  {
    "id": "2026-09_iracema",
    "period_id": "2026-09",
    "member_id": "iracema",
    "previous_reading_liters": 1950971,
    "current_reading_liters": 1956000,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 5029,
    "notes": null
  },
  {
    "id": "2026-09_joao-cunha",
    "period_id": "2026-09",
    "member_id": "joao-cunha",
    "previous_reading_liters": 868000,
    "current_reading_liters": 871000,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 3000,
    "notes": null
  },
  {
    "id": "2026-09_leonir-dalponte",
    "period_id": "2026-09",
    "member_id": "leonir-dalponte",
    "previous_reading_liters": 3323000,
    "current_reading_liters": 3333000,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 10000,
    "notes": null
  },
  {
    "id": "2026-09_lurdes",
    "period_id": "2026-09",
    "member_id": "lurdes",
    "previous_reading_liters": 4907930,
    "current_reading_liters": 4919000,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 11070,
    "notes": null
  },
  {
    "id": "2026-09_matheus-basso",
    "period_id": "2026-09",
    "member_id": "matheus-basso",
    "previous_reading_liters": 62257,
    "current_reading_liters": 63000,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 743,
    "notes": null
  },
  {
    "id": "2026-09_nair",
    "period_id": "2026-09",
    "member_id": "nair",
    "previous_reading_liters": 1242442,
    "current_reading_liters": 1250000,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 7558,
    "notes": null
  },
  {
    "id": "2026-09_posto-de-saude",
    "period_id": "2026-09",
    "member_id": "posto-de-saude",
    "previous_reading_liters": 523377,
    "current_reading_liters": 526000,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 2623,
    "notes": null
  },
  {
    "id": "2026-09_salao",
    "period_id": "2026-09",
    "member_id": "salao",
    "previous_reading_liters": 1799000,
    "current_reading_liters": 1800000,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 1000,
    "notes": null
  },
  {
    "id": "2026-09_vanderlei-tatim",
    "period_id": "2026-09",
    "member_id": "vanderlei-tatim",
    "previous_reading_liters": 183120,
    "current_reading_liters": 183120,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 0,
    "notes": null
  },
  {
    "id": "2026-09_vina",
    "period_id": "2026-09",
    "member_id": "vina",
    "previous_reading_liters": 4442160,
    "current_reading_liters": 4449000,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 6840,
    "notes": null
  },
  {
    "id": "2026-09_walmor",
    "period_id": "2026-09",
    "member_id": "walmor",
    "previous_reading_liters": 6068440,
    "current_reading_liters": 6074000,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 5560,
    "notes": null
  },
  {
    "id": "2026-09_zeneiva",
    "period_id": "2026-09",
    "member_id": "zeneiva",
    "previous_reading_liters": 2234630,
    "current_reading_liters": 2241000,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 6370,
    "notes": null
  },
  {
    "id": "2026-10_colegio",
    "period_id": "2026-10",
    "member_id": "colegio",
    "previous_reading_liters": 5982000,
    "current_reading_liters": 5993000,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 11000,
    "notes": null
  },
  {
    "id": "2026-10_ctg",
    "period_id": "2026-10",
    "member_id": "ctg",
    "previous_reading_liters": 164000,
    "current_reading_liters": 164000,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 0,
    "notes": null
  },
  {
    "id": "2026-10_dirceu",
    "period_id": "2026-10",
    "member_id": "dirceu",
    "previous_reading_liters": 1611000,
    "current_reading_liters": 1612000,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 1000,
    "notes": null
  },
  {
    "id": "2026-10_fabio-dalponte",
    "period_id": "2026-10",
    "member_id": "fabio-dalponte",
    "previous_reading_liters": 2404000,
    "current_reading_liters": 2415000,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 11000,
    "notes": null
  },
  {
    "id": "2026-10_iracema",
    "period_id": "2026-10",
    "member_id": "iracema",
    "previous_reading_liters": 1956000,
    "current_reading_liters": 1961000,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 5000,
    "notes": null
  },
  {
    "id": "2026-10_joao-cunha",
    "period_id": "2026-10",
    "member_id": "joao-cunha",
    "previous_reading_liters": 871000,
    "current_reading_liters": 875000,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 4000,
    "notes": null
  },
  {
    "id": "2026-10_leonir-dalponte",
    "period_id": "2026-10",
    "member_id": "leonir-dalponte",
    "previous_reading_liters": 3333000,
    "current_reading_liters": 3352000,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 19000,
    "notes": null
  },
  {
    "id": "2026-10_lurdes",
    "period_id": "2026-10",
    "member_id": "lurdes",
    "previous_reading_liters": 4919000,
    "current_reading_liters": 4930000,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 11000,
    "notes": null
  },
  {
    "id": "2026-10_matheus-basso",
    "period_id": "2026-10",
    "member_id": "matheus-basso",
    "previous_reading_liters": 63000,
    "current_reading_liters": 64000,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 1000,
    "notes": null
  },
  {
    "id": "2026-10_nair",
    "period_id": "2026-10",
    "member_id": "nair",
    "previous_reading_liters": 1250000,
    "current_reading_liters": 1259000,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 9000,
    "notes": null
  },
  {
    "id": "2026-10_posto-de-saude",
    "period_id": "2026-10",
    "member_id": "posto-de-saude",
    "previous_reading_liters": 526000,
    "current_reading_liters": 530000,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 4000,
    "notes": null
  },
  {
    "id": "2026-10_salao",
    "period_id": "2026-10",
    "member_id": "salao",
    "previous_reading_liters": 1800000,
    "current_reading_liters": 1807000,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 7000,
    "notes": null
  },
  {
    "id": "2026-10_vanderlei-tatim",
    "period_id": "2026-10",
    "member_id": "vanderlei-tatim",
    "previous_reading_liters": 183120,
    "current_reading_liters": 183120,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 0,
    "notes": null
  },
  {
    "id": "2026-10_vina",
    "period_id": "2026-10",
    "member_id": "vina",
    "previous_reading_liters": 4449000,
    "current_reading_liters": 4460000,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 11000,
    "notes": null
  },
  {
    "id": "2026-10_walmor",
    "period_id": "2026-10",
    "member_id": "walmor",
    "previous_reading_liters": 6074000,
    "current_reading_liters": 6080000,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 6000,
    "notes": null
  },
  {
    "id": "2026-10_zeneiva",
    "period_id": "2026-10",
    "member_id": "zeneiva",
    "previous_reading_liters": 2241000,
    "current_reading_liters": 2248000,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 7000,
    "notes": null
  },
  {
    "id": "2026-11_colegio",
    "period_id": "2026-11",
    "member_id": "colegio",
    "previous_reading_liters": 5993000,
    "current_reading_liters": 6010000,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 17000,
    "notes": null
  },
  {
    "id": "2026-11_ctg",
    "period_id": "2026-11",
    "member_id": "ctg",
    "previous_reading_liters": 164000,
    "current_reading_liters": 165000,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 1000,
    "notes": null
  },
  {
    "id": "2026-11_dirceu",
    "period_id": "2026-11",
    "member_id": "dirceu",
    "previous_reading_liters": 1612000,
    "current_reading_liters": 1626000,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 14000,
    "notes": null
  },
  {
    "id": "2026-11_fabio-dalponte",
    "period_id": "2026-11",
    "member_id": "fabio-dalponte",
    "previous_reading_liters": 2415000,
    "current_reading_liters": 2426000,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 11000,
    "notes": null
  },
  {
    "id": "2026-11_iracema",
    "period_id": "2026-11",
    "member_id": "iracema",
    "previous_reading_liters": 1961000,
    "current_reading_liters": 1967000,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 6000,
    "notes": null
  },
  {
    "id": "2026-11_joao-cunha",
    "period_id": "2026-11",
    "member_id": "joao-cunha",
    "previous_reading_liters": 875000,
    "current_reading_liters": 879000,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 4000,
    "notes": null
  },
  {
    "id": "2026-11_leonir-dalponte",
    "period_id": "2026-11",
    "member_id": "leonir-dalponte",
    "previous_reading_liters": 3352000,
    "current_reading_liters": 3367000,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 15000,
    "notes": null
  },
  {
    "id": "2026-11_lurdes",
    "period_id": "2026-11",
    "member_id": "lurdes",
    "previous_reading_liters": 4930000,
    "current_reading_liters": 4945000,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 15000,
    "notes": null
  },
  {
    "id": "2026-11_matheus-basso",
    "period_id": "2026-11",
    "member_id": "matheus-basso",
    "previous_reading_liters": 64000,
    "current_reading_liters": 64000,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 0,
    "notes": null
  },
  {
    "id": "2026-11_nair",
    "period_id": "2026-11",
    "member_id": "nair",
    "previous_reading_liters": 1259000,
    "current_reading_liters": 1267000,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 8000,
    "notes": null
  },
  {
    "id": "2026-11_posto-de-saude",
    "period_id": "2026-11",
    "member_id": "posto-de-saude",
    "previous_reading_liters": 530000,
    "current_reading_liters": 533000,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 3000,
    "notes": null
  },
  {
    "id": "2026-11_salao",
    "period_id": "2026-11",
    "member_id": "salao",
    "previous_reading_liters": 1807000,
    "current_reading_liters": 1808000,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 1000,
    "notes": null
  },
  {
    "id": "2026-11_vanderlei-tatim",
    "period_id": "2026-11",
    "member_id": "vanderlei-tatim",
    "previous_reading_liters": 183120,
    "current_reading_liters": 183120,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 0,
    "notes": null
  },
  {
    "id": "2026-11_vina",
    "period_id": "2026-11",
    "member_id": "vina",
    "previous_reading_liters": 4460000,
    "current_reading_liters": 4471000,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 11000,
    "notes": null
  },
  {
    "id": "2026-11_walmor",
    "period_id": "2026-11",
    "member_id": "walmor",
    "previous_reading_liters": 6080000,
    "current_reading_liters": 6087000,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 7000,
    "notes": null
  },
  {
    "id": "2026-11_zeneiva",
    "period_id": "2026-11",
    "member_id": "zeneiva",
    "previous_reading_liters": 2248000,
    "current_reading_liters": 2258000,
    "is_initial_reading": false,
    "meter_replaced": false,
    "lower_than_previous_confirmed": false,
    "consumption_liters": 10000,
    "notes": null
  }
];

export const SEED_LEDGER_ENTRIES: readonly SeedLedgerEntry[] = [
  {
    "id": "rateio_2026-08_colegio",
    "period_id": "2026-08",
    "member_id": "colegio",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 1692,
    "paid_cents": 1692,
    "due_date": "2026-09-05",
    "status": "paid",
    "reason": "Rateio de água — Agosto/2026"
  },
  {
    "id": "rateio_2026-08_ctg",
    "period_id": "2026-08",
    "member_id": "ctg",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 687,
    "paid_cents": 687,
    "due_date": "2026-09-05",
    "status": "paid",
    "reason": "Rateio de água — Agosto/2026"
  },
  {
    "id": "rateio_2026-08_dirceu",
    "period_id": "2026-08",
    "member_id": "dirceu",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 123,
    "paid_cents": 123,
    "due_date": "2026-09-05",
    "status": "paid",
    "reason": "Rateio de água — Agosto/2026"
  },
  {
    "id": "rateio_2026-08_iracema",
    "period_id": "2026-08",
    "member_id": "iracema",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 951,
    "paid_cents": 951,
    "due_date": "2026-09-05",
    "status": "paid",
    "reason": "Rateio de água — Agosto/2026"
  },
  {
    "id": "rateio_2026-08_joao-cunha",
    "period_id": "2026-08",
    "member_id": "joao-cunha",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 337,
    "paid_cents": 337,
    "due_date": "2026-09-05",
    "status": "paid",
    "reason": "Rateio de água — Agosto/2026"
  },
  {
    "id": "rateio_2026-08_lurdes",
    "period_id": "2026-08",
    "member_id": "lurdes",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 1424,
    "paid_cents": 1424,
    "due_date": "2026-09-05",
    "status": "paid",
    "reason": "Rateio de água — Agosto/2026"
  },
  {
    "id": "rateio_2026-08_matheus-basso",
    "period_id": "2026-08",
    "member_id": "matheus-basso",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 79,
    "paid_cents": 79,
    "due_date": "2026-09-05",
    "status": "paid",
    "reason": "Rateio de água — Agosto/2026"
  },
  {
    "id": "rateio_2026-08_nair",
    "period_id": "2026-08",
    "member_id": "nair",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 1416,
    "paid_cents": 1416,
    "due_date": "2026-09-05",
    "status": "paid",
    "reason": "Rateio de água — Agosto/2026"
  },
  {
    "id": "rateio_2026-08_posto-de-saude",
    "period_id": "2026-08",
    "member_id": "posto-de-saude",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 1488,
    "paid_cents": 1488,
    "due_date": "2026-09-05",
    "status": "paid",
    "reason": "Rateio de água — Agosto/2026"
  },
  {
    "id": "rateio_2026-08_salao",
    "period_id": "2026-08",
    "member_id": "salao",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 821,
    "paid_cents": 821,
    "due_date": "2026-09-05",
    "status": "paid",
    "reason": "Rateio de água — Agosto/2026"
  },
  {
    "id": "rateio_2026-08_vina",
    "period_id": "2026-08",
    "member_id": "vina",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 1026,
    "paid_cents": 1026,
    "due_date": "2026-09-05",
    "status": "paid",
    "reason": "Rateio de água — Agosto/2026"
  },
  {
    "id": "rateio_2026-08_walmor",
    "period_id": "2026-08",
    "member_id": "walmor",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 772,
    "paid_cents": 772,
    "due_date": "2026-09-05",
    "status": "paid",
    "reason": "Rateio de água — Agosto/2026"
  },
  {
    "id": "rateio_2026-08_zeneiva",
    "period_id": "2026-08",
    "member_id": "zeneiva",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 1695,
    "paid_cents": 1695,
    "due_date": "2026-09-05",
    "status": "paid",
    "reason": "Rateio de água — Agosto/2026"
  },
  {
    "id": "rateio_2026-09_colegio",
    "period_id": "2026-09",
    "member_id": "colegio",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 1095,
    "paid_cents": 1095,
    "due_date": "2026-10-06",
    "status": "paid",
    "reason": "Rateio de água — Setembro/2026"
  },
  {
    "id": "rateio_2026-09_ctg",
    "period_id": "2026-09",
    "member_id": "ctg",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 2919,
    "paid_cents": 2919,
    "due_date": "2026-10-06",
    "status": "paid",
    "reason": "Rateio de água — Setembro/2026"
  },
  {
    "id": "rateio_2026-09_fabio-dalponte",
    "period_id": "2026-09",
    "member_id": "fabio-dalponte",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 829,
    "paid_cents": 829,
    "due_date": "2026-10-06",
    "status": "paid",
    "reason": "Rateio de água — Setembro/2026"
  },
  {
    "id": "rateio_2026-09_iracema",
    "period_id": "2026-09",
    "member_id": "iracema",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 834,
    "paid_cents": 834,
    "due_date": "2026-10-06",
    "status": "paid",
    "reason": "Rateio de água — Setembro/2026"
  },
  {
    "id": "rateio_2026-09_joao-cunha",
    "period_id": "2026-09",
    "member_id": "joao-cunha",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 498,
    "paid_cents": 498,
    "due_date": "2026-10-06",
    "status": "paid",
    "reason": "Rateio de água — Setembro/2026"
  },
  {
    "id": "rateio_2026-09_leonir-dalponte",
    "period_id": "2026-09",
    "member_id": "leonir-dalponte",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 1659,
    "paid_cents": 1659,
    "due_date": "2026-10-06",
    "status": "paid",
    "reason": "Rateio de água — Setembro/2026"
  },
  {
    "id": "rateio_2026-09_lurdes",
    "period_id": "2026-09",
    "member_id": "lurdes",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 1836,
    "paid_cents": 1836,
    "due_date": "2026-10-06",
    "status": "paid",
    "reason": "Rateio de água — Setembro/2026"
  },
  {
    "id": "rateio_2026-09_matheus-basso",
    "period_id": "2026-09",
    "member_id": "matheus-basso",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 123,
    "paid_cents": 123,
    "due_date": "2026-10-06",
    "status": "paid",
    "reason": "Rateio de água — Setembro/2026"
  },
  {
    "id": "rateio_2026-09_nair",
    "period_id": "2026-09",
    "member_id": "nair",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 1254,
    "paid_cents": 1254,
    "due_date": "2026-10-06",
    "status": "paid",
    "reason": "Rateio de água — Setembro/2026"
  },
  {
    "id": "rateio_2026-09_posto-de-saude",
    "period_id": "2026-09",
    "member_id": "posto-de-saude",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 435,
    "paid_cents": 435,
    "due_date": "2026-10-06",
    "status": "paid",
    "reason": "Rateio de água — Setembro/2026"
  },
  {
    "id": "rateio_2026-09_salao",
    "period_id": "2026-09",
    "member_id": "salao",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 166,
    "paid_cents": 166,
    "due_date": "2026-10-06",
    "status": "paid",
    "reason": "Rateio de água — Setembro/2026"
  },
  {
    "id": "rateio_2026-09_vina",
    "period_id": "2026-09",
    "member_id": "vina",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 1134,
    "paid_cents": 1134,
    "due_date": "2026-10-06",
    "status": "paid",
    "reason": "Rateio de água — Setembro/2026"
  },
  {
    "id": "rateio_2026-09_walmor",
    "period_id": "2026-09",
    "member_id": "walmor",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 922,
    "paid_cents": 922,
    "due_date": "2026-10-06",
    "status": "paid",
    "reason": "Rateio de água — Setembro/2026"
  },
  {
    "id": "rateio_2026-09_zeneiva",
    "period_id": "2026-09",
    "member_id": "zeneiva",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 1057,
    "paid_cents": 1057,
    "due_date": "2026-10-06",
    "status": "paid",
    "reason": "Rateio de água — Setembro/2026"
  },
  {
    "id": "rateio_2026-10_colegio",
    "period_id": "2026-10",
    "member_id": "colegio",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 1593,
    "paid_cents": 1593,
    "due_date": "2026-11-05",
    "status": "paid",
    "reason": "Rateio de água — Outubro/2026"
  },
  {
    "id": "rateio_2026-10_dirceu",
    "period_id": "2026-10",
    "member_id": "dirceu",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 145,
    "paid_cents": 145,
    "due_date": "2026-11-05",
    "status": "paid",
    "reason": "Rateio de água — Outubro/2026"
  },
  {
    "id": "rateio_2026-10_fabio-dalponte",
    "period_id": "2026-10",
    "member_id": "fabio-dalponte",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 1593,
    "paid_cents": 1593,
    "due_date": "2026-11-05",
    "status": "paid",
    "reason": "Rateio de água — Outubro/2026"
  },
  {
    "id": "rateio_2026-10_iracema",
    "period_id": "2026-10",
    "member_id": "iracema",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 724,
    "paid_cents": 724,
    "due_date": "2026-11-05",
    "status": "paid",
    "reason": "Rateio de água — Outubro/2026"
  },
  {
    "id": "rateio_2026-10_joao-cunha",
    "period_id": "2026-10",
    "member_id": "joao-cunha",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 579,
    "paid_cents": 579,
    "due_date": "2026-11-05",
    "status": "paid",
    "reason": "Rateio de água — Outubro/2026"
  },
  {
    "id": "rateio_2026-10_leonir-dalponte",
    "period_id": "2026-10",
    "member_id": "leonir-dalponte",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 2752,
    "paid_cents": 2752,
    "due_date": "2026-11-05",
    "status": "paid",
    "reason": "Rateio de água — Outubro/2026"
  },
  {
    "id": "rateio_2026-10_lurdes",
    "period_id": "2026-10",
    "member_id": "lurdes",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 1593,
    "paid_cents": 1593,
    "due_date": "2026-11-05",
    "status": "paid",
    "reason": "Rateio de água — Outubro/2026"
  },
  {
    "id": "rateio_2026-10_matheus-basso",
    "period_id": "2026-10",
    "member_id": "matheus-basso",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 145,
    "paid_cents": 145,
    "due_date": "2026-11-05",
    "status": "paid",
    "reason": "Rateio de água — Outubro/2026"
  },
  {
    "id": "rateio_2026-10_nair",
    "period_id": "2026-10",
    "member_id": "nair",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 1304,
    "paid_cents": 1304,
    "due_date": "2026-11-05",
    "status": "paid",
    "reason": "Rateio de água — Outubro/2026"
  },
  {
    "id": "rateio_2026-10_posto-de-saude",
    "period_id": "2026-10",
    "member_id": "posto-de-saude",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 579,
    "paid_cents": 579,
    "due_date": "2026-11-05",
    "status": "paid",
    "reason": "Rateio de água — Outubro/2026"
  },
  {
    "id": "rateio_2026-10_salao",
    "period_id": "2026-10",
    "member_id": "salao",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 1014,
    "paid_cents": 1014,
    "due_date": "2026-11-05",
    "status": "paid",
    "reason": "Rateio de água — Outubro/2026"
  },
  {
    "id": "rateio_2026-10_vina",
    "period_id": "2026-10",
    "member_id": "vina",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 1593,
    "paid_cents": 1593,
    "due_date": "2026-11-05",
    "status": "paid",
    "reason": "Rateio de água — Outubro/2026"
  },
  {
    "id": "rateio_2026-10_walmor",
    "period_id": "2026-10",
    "member_id": "walmor",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 869,
    "paid_cents": 869,
    "due_date": "2026-11-05",
    "status": "paid",
    "reason": "Rateio de água — Outubro/2026"
  },
  {
    "id": "rateio_2026-10_zeneiva",
    "period_id": "2026-10",
    "member_id": "zeneiva",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 1014,
    "paid_cents": 1014,
    "due_date": "2026-11-05",
    "status": "paid",
    "reason": "Rateio de água — Outubro/2026"
  },
  {
    "id": "rateio_2026-11_colegio",
    "period_id": "2026-11",
    "member_id": "colegio",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 3087,
    "paid_cents": 0,
    "due_date": "2026-12-06",
    "status": "pending",
    "reason": "Rateio de água — Novembro/2026"
  },
  {
    "id": "rateio_2026-11_ctg",
    "period_id": "2026-11",
    "member_id": "ctg",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 182,
    "paid_cents": 0,
    "due_date": "2026-12-06",
    "status": "pending",
    "reason": "Rateio de água — Novembro/2026"
  },
  {
    "id": "rateio_2026-11_dirceu",
    "period_id": "2026-11",
    "member_id": "dirceu",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 2542,
    "paid_cents": 0,
    "due_date": "2026-12-06",
    "status": "pending",
    "reason": "Rateio de água — Novembro/2026"
  },
  {
    "id": "rateio_2026-11_fabio-dalponte",
    "period_id": "2026-11",
    "member_id": "fabio-dalponte",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 1998,
    "paid_cents": 0,
    "due_date": "2026-12-06",
    "status": "pending",
    "reason": "Rateio de água — Novembro/2026"
  },
  {
    "id": "rateio_2026-11_iracema",
    "period_id": "2026-11",
    "member_id": "iracema",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 1090,
    "paid_cents": 0,
    "due_date": "2026-12-06",
    "status": "pending",
    "reason": "Rateio de água — Novembro/2026"
  },
  {
    "id": "rateio_2026-11_joao-cunha",
    "period_id": "2026-11",
    "member_id": "joao-cunha",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 726,
    "paid_cents": 0,
    "due_date": "2026-12-06",
    "status": "pending",
    "reason": "Rateio de água — Novembro/2026"
  },
  {
    "id": "rateio_2026-11_leonir-dalponte",
    "period_id": "2026-11",
    "member_id": "leonir-dalponte",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 2724,
    "paid_cents": 0,
    "due_date": "2026-12-06",
    "status": "pending",
    "reason": "Rateio de água — Novembro/2026"
  },
  {
    "id": "rateio_2026-11_lurdes",
    "period_id": "2026-11",
    "member_id": "lurdes",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 2724,
    "paid_cents": 0,
    "due_date": "2026-12-06",
    "status": "pending",
    "reason": "Rateio de água — Novembro/2026"
  },
  {
    "id": "rateio_2026-11_nair",
    "period_id": "2026-11",
    "member_id": "nair",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 1453,
    "paid_cents": 0,
    "due_date": "2026-12-06",
    "status": "pending",
    "reason": "Rateio de água — Novembro/2026"
  },
  {
    "id": "rateio_2026-11_posto-de-saude",
    "period_id": "2026-11",
    "member_id": "posto-de-saude",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 545,
    "paid_cents": 0,
    "due_date": "2026-12-06",
    "status": "pending",
    "reason": "Rateio de água — Novembro/2026"
  },
  {
    "id": "rateio_2026-11_salao",
    "period_id": "2026-11",
    "member_id": "salao",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 182,
    "paid_cents": 0,
    "due_date": "2026-12-06",
    "status": "pending",
    "reason": "Rateio de água — Novembro/2026"
  },
  {
    "id": "rateio_2026-11_vina",
    "period_id": "2026-11",
    "member_id": "vina",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 1998,
    "paid_cents": 0,
    "due_date": "2026-12-06",
    "status": "pending",
    "reason": "Rateio de água — Novembro/2026"
  },
  {
    "id": "rateio_2026-11_walmor",
    "period_id": "2026-11",
    "member_id": "walmor",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 1271,
    "paid_cents": 0,
    "due_date": "2026-12-06",
    "status": "pending",
    "reason": "Rateio de água — Novembro/2026"
  },
  {
    "id": "rateio_2026-11_zeneiva",
    "period_id": "2026-11",
    "member_id": "zeneiva",
    "type": "rateio",
    "direction": "debit",
    "amount_cents": 1816,
    "paid_cents": 0,
    "due_date": "2026-12-06",
    "status": "pending",
    "reason": "Rateio de água — Novembro/2026"
  }
];

export const SEED_LEDGER_PAYMENTS: readonly SeedLedgerPayment[] = [
  {
    "entry_id": "rateio_2026-08_colegio",
    "period_id": "2026-08",
    "amount_cents": 1692,
    "paid_at": "2026-09-05",
    "method": "pix",
    "note": "Pagamento histórico importado da planilha original."
  },
  {
    "entry_id": "rateio_2026-08_ctg",
    "period_id": "2026-08",
    "amount_cents": 687,
    "paid_at": "2026-09-05",
    "method": "pix",
    "note": "Pagamento histórico importado da planilha original."
  },
  {
    "entry_id": "rateio_2026-08_dirceu",
    "period_id": "2026-08",
    "amount_cents": 123,
    "paid_at": "2026-09-05",
    "method": "pix",
    "note": "Pagamento histórico importado da planilha original."
  },
  {
    "entry_id": "rateio_2026-08_iracema",
    "period_id": "2026-08",
    "amount_cents": 951,
    "paid_at": "2026-09-05",
    "method": "pix",
    "note": "Pagamento histórico importado da planilha original."
  },
  {
    "entry_id": "rateio_2026-08_joao-cunha",
    "period_id": "2026-08",
    "amount_cents": 337,
    "paid_at": "2026-09-05",
    "method": "pix",
    "note": "Pagamento histórico importado da planilha original."
  },
  {
    "entry_id": "rateio_2026-08_lurdes",
    "period_id": "2026-08",
    "amount_cents": 1424,
    "paid_at": "2026-09-05",
    "method": "pix",
    "note": "Pagamento histórico importado da planilha original."
  },
  {
    "entry_id": "rateio_2026-08_matheus-basso",
    "period_id": "2026-08",
    "amount_cents": 79,
    "paid_at": "2026-09-05",
    "method": "pix",
    "note": "Pagamento histórico importado da planilha original."
  },
  {
    "entry_id": "rateio_2026-08_nair",
    "period_id": "2026-08",
    "amount_cents": 1416,
    "paid_at": "2026-09-05",
    "method": "pix",
    "note": "Pagamento histórico importado da planilha original."
  },
  {
    "entry_id": "rateio_2026-08_posto-de-saude",
    "period_id": "2026-08",
    "amount_cents": 1488,
    "paid_at": "2026-09-05",
    "method": "pix",
    "note": "Pagamento histórico importado da planilha original."
  },
  {
    "entry_id": "rateio_2026-08_salao",
    "period_id": "2026-08",
    "amount_cents": 821,
    "paid_at": "2026-09-05",
    "method": "pix",
    "note": "Pagamento histórico importado da planilha original."
  },
  {
    "entry_id": "rateio_2026-08_vina",
    "period_id": "2026-08",
    "amount_cents": 1026,
    "paid_at": "2026-09-05",
    "method": "pix",
    "note": "Pagamento histórico importado da planilha original."
  },
  {
    "entry_id": "rateio_2026-08_walmor",
    "period_id": "2026-08",
    "amount_cents": 772,
    "paid_at": "2026-09-05",
    "method": "pix",
    "note": "Pagamento histórico importado da planilha original."
  },
  {
    "entry_id": "rateio_2026-08_zeneiva",
    "period_id": "2026-08",
    "amount_cents": 1695,
    "paid_at": "2026-09-05",
    "method": "pix",
    "note": "Pagamento histórico importado da planilha original."
  },
  {
    "entry_id": "rateio_2026-09_colegio",
    "period_id": "2026-09",
    "amount_cents": 1095,
    "paid_at": "2026-10-06",
    "method": "pix",
    "note": "Pagamento histórico importado da planilha original."
  },
  {
    "entry_id": "rateio_2026-09_ctg",
    "period_id": "2026-09",
    "amount_cents": 2919,
    "paid_at": "2026-10-06",
    "method": "pix",
    "note": "Pagamento histórico importado da planilha original."
  },
  {
    "entry_id": "rateio_2026-09_fabio-dalponte",
    "period_id": "2026-09",
    "amount_cents": 829,
    "paid_at": "2026-10-06",
    "method": "pix",
    "note": "Pagamento histórico importado da planilha original."
  },
  {
    "entry_id": "rateio_2026-09_iracema",
    "period_id": "2026-09",
    "amount_cents": 834,
    "paid_at": "2026-10-06",
    "method": "pix",
    "note": "Pagamento histórico importado da planilha original."
  },
  {
    "entry_id": "rateio_2026-09_joao-cunha",
    "period_id": "2026-09",
    "amount_cents": 498,
    "paid_at": "2026-10-06",
    "method": "pix",
    "note": "Pagamento histórico importado da planilha original."
  },
  {
    "entry_id": "rateio_2026-09_leonir-dalponte",
    "period_id": "2026-09",
    "amount_cents": 1659,
    "paid_at": "2026-10-06",
    "method": "pix",
    "note": "Pagamento histórico importado da planilha original."
  },
  {
    "entry_id": "rateio_2026-09_lurdes",
    "period_id": "2026-09",
    "amount_cents": 1836,
    "paid_at": "2026-10-06",
    "method": "pix",
    "note": "Pagamento histórico importado da planilha original."
  },
  {
    "entry_id": "rateio_2026-09_matheus-basso",
    "period_id": "2026-09",
    "amount_cents": 123,
    "paid_at": "2026-10-06",
    "method": "pix",
    "note": "Pagamento histórico importado da planilha original."
  },
  {
    "entry_id": "rateio_2026-09_nair",
    "period_id": "2026-09",
    "amount_cents": 1254,
    "paid_at": "2026-10-06",
    "method": "pix",
    "note": "Pagamento histórico importado da planilha original."
  },
  {
    "entry_id": "rateio_2026-09_posto-de-saude",
    "period_id": "2026-09",
    "amount_cents": 435,
    "paid_at": "2026-10-06",
    "method": "pix",
    "note": "Pagamento histórico importado da planilha original."
  },
  {
    "entry_id": "rateio_2026-09_salao",
    "period_id": "2026-09",
    "amount_cents": 166,
    "paid_at": "2026-10-06",
    "method": "pix",
    "note": "Pagamento histórico importado da planilha original."
  },
  {
    "entry_id": "rateio_2026-09_vina",
    "period_id": "2026-09",
    "amount_cents": 1134,
    "paid_at": "2026-10-06",
    "method": "pix",
    "note": "Pagamento histórico importado da planilha original."
  },
  {
    "entry_id": "rateio_2026-09_walmor",
    "period_id": "2026-09",
    "amount_cents": 922,
    "paid_at": "2026-10-06",
    "method": "pix",
    "note": "Pagamento histórico importado da planilha original."
  },
  {
    "entry_id": "rateio_2026-09_zeneiva",
    "period_id": "2026-09",
    "amount_cents": 1057,
    "paid_at": "2026-10-06",
    "method": "pix",
    "note": "Pagamento histórico importado da planilha original."
  },
  {
    "entry_id": "rateio_2026-10_colegio",
    "period_id": "2026-10",
    "amount_cents": 1593,
    "paid_at": "2026-11-05",
    "method": "pix",
    "note": "Pagamento histórico importado da planilha original."
  },
  {
    "entry_id": "rateio_2026-10_dirceu",
    "period_id": "2026-10",
    "amount_cents": 145,
    "paid_at": "2026-11-05",
    "method": "pix",
    "note": "Pagamento histórico importado da planilha original."
  },
  {
    "entry_id": "rateio_2026-10_fabio-dalponte",
    "period_id": "2026-10",
    "amount_cents": 1593,
    "paid_at": "2026-11-05",
    "method": "pix",
    "note": "Pagamento histórico importado da planilha original."
  },
  {
    "entry_id": "rateio_2026-10_iracema",
    "period_id": "2026-10",
    "amount_cents": 724,
    "paid_at": "2026-11-05",
    "method": "pix",
    "note": "Pagamento histórico importado da planilha original."
  },
  {
    "entry_id": "rateio_2026-10_joao-cunha",
    "period_id": "2026-10",
    "amount_cents": 579,
    "paid_at": "2026-11-05",
    "method": "pix",
    "note": "Pagamento histórico importado da planilha original."
  },
  {
    "entry_id": "rateio_2026-10_leonir-dalponte",
    "period_id": "2026-10",
    "amount_cents": 2752,
    "paid_at": "2026-11-05",
    "method": "pix",
    "note": "Pagamento histórico importado da planilha original."
  },
  {
    "entry_id": "rateio_2026-10_lurdes",
    "period_id": "2026-10",
    "amount_cents": 1593,
    "paid_at": "2026-11-05",
    "method": "pix",
    "note": "Pagamento histórico importado da planilha original."
  },
  {
    "entry_id": "rateio_2026-10_matheus-basso",
    "period_id": "2026-10",
    "amount_cents": 145,
    "paid_at": "2026-11-05",
    "method": "pix",
    "note": "Pagamento histórico importado da planilha original."
  },
  {
    "entry_id": "rateio_2026-10_nair",
    "period_id": "2026-10",
    "amount_cents": 1304,
    "paid_at": "2026-11-05",
    "method": "pix",
    "note": "Pagamento histórico importado da planilha original."
  },
  {
    "entry_id": "rateio_2026-10_posto-de-saude",
    "period_id": "2026-10",
    "amount_cents": 579,
    "paid_at": "2026-11-05",
    "method": "pix",
    "note": "Pagamento histórico importado da planilha original."
  },
  {
    "entry_id": "rateio_2026-10_salao",
    "period_id": "2026-10",
    "amount_cents": 1014,
    "paid_at": "2026-11-05",
    "method": "pix",
    "note": "Pagamento histórico importado da planilha original."
  },
  {
    "entry_id": "rateio_2026-10_vina",
    "period_id": "2026-10",
    "amount_cents": 1593,
    "paid_at": "2026-11-05",
    "method": "pix",
    "note": "Pagamento histórico importado da planilha original."
  },
  {
    "entry_id": "rateio_2026-10_walmor",
    "period_id": "2026-10",
    "amount_cents": 869,
    "paid_at": "2026-11-05",
    "method": "pix",
    "note": "Pagamento histórico importado da planilha original."
  },
  {
    "entry_id": "rateio_2026-10_zeneiva",
    "period_id": "2026-10",
    "amount_cents": 1014,
    "paid_at": "2026-11-05",
    "method": "pix",
    "note": "Pagamento histórico importado da planilha original."
  }
];
