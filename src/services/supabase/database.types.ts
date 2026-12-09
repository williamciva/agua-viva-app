export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type UserRole = 'super_admin' | 'admin' | 'user';
export type MemberType = 'residential' | 'community';
export type PeriodKind = 'baseline' | 'regular';
export type PeriodStatus = 'open' | 'readings_closed' | 'closed';
export type CostCategory = 'electricity' | 'maintenance' | 'operational' | 'other';
export type LedgerEntryType =
  | 'rateio'
  | 'manual_debit'
  | 'manual_credit'
  | 'adjustment'
  | 'reversal';
export type LedgerDirection = 'debit' | 'credit';
export type PersistedLedgerStatus = 'pending' | 'partial' | 'paid' | 'cancelled';
export type PaymentMethod = 'pix' | 'cash' | 'transfer' | 'other';
export type AttachmentEntityType = 'reading' | 'cost' | 'payment';
export type AttachmentRole =
  | 'meter_current'
  | 'meter_old'
  | 'meter_new'
  | 'cost_receipt'
  | 'payment_receipt';
export type AllowedAttachmentMimeType =
  | 'image/webp'
  | 'image/jpeg'
  | 'image/png'
  | 'application/pdf';

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          email: string;
          display_name: string;
          avatar_url: string | null;
          role: UserRole;
          active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          email: string;
          display_name: string;
          avatar_url?: string | null;
          role?: UserRole;
          active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          email?: string;
          display_name?: string;
          avatar_url?: string | null;
          role?: UserRole;
          active?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      members: {
        Row: {
          id: string;
          name: string;
          type: MemberType;
          phone: string | null;
          active: boolean;
          sort_order: number;
          notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          name: string;
          type: MemberType;
          phone?: string | null;
          active?: boolean;
          sort_order?: number;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          name?: string;
          type?: MemberType;
          phone?: string | null;
          active?: boolean;
          sort_order?: number;
          notes?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      profile_members: {
        Row: {
          profile_id: string;
          member_id: string;
          created_at: string;
        };
        Insert: {
          profile_id: string;
          member_id: string;
          created_at?: string;
        };
        Update: {
          profile_id?: string;
          member_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'profile_members_profile_id_fkey';
            columns: ['profile_id'];
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'profile_members_member_id_fkey';
            columns: ['member_id'];
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
        ];
      };
      periods: {
        Row: {
          id: string;
          label: string;
          reference_date: string;
          due_date: string;
          kind: PeriodKind;
          status: PeriodStatus;
          readings_locked: boolean;
          readings_closed_at: string | null;
          readings_closed_by: string | null;
          accounting_locked: boolean;
          accounting_closed_at: string | null;
          accounting_closed_by: string | null;
          total_cost_cents: number;
          total_consumption_liters: number;
          rate_per_m3_cents: number;
          notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          label: string;
          reference_date: string;
          due_date: string;
          kind: PeriodKind;
          status?: PeriodStatus;
          readings_locked?: boolean;
          readings_closed_at?: string | null;
          readings_closed_by?: string | null;
          accounting_locked?: boolean;
          accounting_closed_at?: string | null;
          accounting_closed_by?: string | null;
          total_cost_cents?: number;
          total_consumption_liters?: number;
          rate_per_m3_cents?: number;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          label?: string;
          reference_date?: string;
          due_date?: string;
          kind?: PeriodKind;
          status?: PeriodStatus;
          readings_locked?: boolean;
          readings_closed_at?: string | null;
          readings_closed_by?: string | null;
          accounting_locked?: boolean;
          accounting_closed_at?: string | null;
          accounting_closed_by?: string | null;
          total_cost_cents?: number;
          total_consumption_liters?: number;
          rate_per_m3_cents?: number;
          notes?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      costs: {
        Row: {
          id: string;
          period_id: string;
          category: CostCategory;
          description: string;
          amount_cents: number;
          created_by: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          period_id: string;
          category: CostCategory;
          description: string;
          amount_cents: number;
          created_by: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          category?: CostCategory;
          description?: string;
          amount_cents?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'costs_period_id_fkey';
            columns: ['period_id'];
            referencedRelation: 'periods';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'costs_created_by_fkey';
            columns: ['created_by'];
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      readings: {
        Row: {
          id: string;
          period_id: string;
          member_id: string;
          previous_reading_liters: number;
          current_reading_liters: number;
          is_initial_reading: boolean;
          meter_replaced: boolean;
          lower_than_previous_confirmed: boolean;
          previous_meter_final_liters: number | null;
          new_meter_initial_liters: number | null;
          consumption_liters: number;
          notes: string | null;
          updated_by: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          period_id: string;
          member_id: string;
          previous_reading_liters?: number;
          current_reading_liters: number;
          is_initial_reading?: boolean;
          meter_replaced?: boolean;
          lower_than_previous_confirmed?: boolean;
          previous_meter_final_liters?: number | null;
          new_meter_initial_liters?: number | null;
          consumption_liters?: number;
          notes?: string | null;
          updated_by: string;
          updated_at?: string;
        };
        Update: {
          previous_reading_liters?: number;
          current_reading_liters?: number;
          is_initial_reading?: boolean;
          meter_replaced?: boolean;
          lower_than_previous_confirmed?: boolean;
          previous_meter_final_liters?: number | null;
          new_meter_initial_liters?: number | null;
          consumption_liters?: number;
          notes?: string | null;
          updated_by?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'readings_period_id_fkey';
            columns: ['period_id'];
            referencedRelation: 'periods';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'readings_member_id_fkey';
            columns: ['member_id'];
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'readings_updated_by_fkey';
            columns: ['updated_by'];
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      ledger_entries: {
        Row: {
          id: string;
          period_id: string;
          member_id: string;
          type: LedgerEntryType;
          direction: LedgerDirection;
          amount_cents: number;
          paid_cents: number;
          due_date: string;
          status: PersistedLedgerStatus;
          reason: string | null;
          related_entry_id: string | null;
          created_by: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          period_id: string;
          member_id: string;
          type: LedgerEntryType;
          direction: LedgerDirection;
          amount_cents: number;
          paid_cents?: number;
          due_date: string;
          status?: PersistedLedgerStatus;
          reason?: string | null;
          related_entry_id?: string | null;
          created_by: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          amount_cents?: number;
          paid_cents?: number;
          due_date?: string;
          status?: PersistedLedgerStatus;
          reason?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'ledger_entries_period_id_fkey';
            columns: ['period_id'];
            referencedRelation: 'periods';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'ledger_entries_member_id_fkey';
            columns: ['member_id'];
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'ledger_entries_related_entry_id_fkey';
            columns: ['related_entry_id'];
            referencedRelation: 'ledger_entries';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'ledger_entries_created_by_fkey';
            columns: ['created_by'];
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      ledger_payments: {
        Row: {
          id: string;
          entry_id: string;
          period_id: string;
          amount_cents: number;
          paid_at: string;
          method: PaymentMethod | null;
          note: string | null;
          recorded_by: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          entry_id: string;
          period_id: string;
          amount_cents: number;
          paid_at: string;
          method?: PaymentMethod | null;
          note?: string | null;
          recorded_by: string;
          created_at?: string;
        };
        Update: {
          amount_cents?: number;
          paid_at?: string;
          method?: PaymentMethod | null;
          note?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'ledger_payments_entry_id_fkey';
            columns: ['entry_id'];
            referencedRelation: 'ledger_entries';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'ledger_payments_period_id_fkey';
            columns: ['period_id'];
            referencedRelation: 'periods';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'ledger_payments_recorded_by_fkey';
            columns: ['recorded_by'];
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      attachments: {
        Row: {
          id: string;
          period_id: string;
          entity_type: AttachmentEntityType;
          entity_id: string;
          role: AttachmentRole;
          storage_path: string;
          mime_type: AllowedAttachmentMimeType;
          size_bytes: number;
          width: number | null;
          height: number | null;
          caption: string | null;
          uploaded_by: string;
          uploaded_at: string;
        };
        Insert: {
          id?: string;
          period_id: string;
          entity_type: AttachmentEntityType;
          entity_id: string;
          role: AttachmentRole;
          storage_path: string;
          mime_type: AllowedAttachmentMimeType;
          size_bytes: number;
          width?: number | null;
          height?: number | null;
          caption?: string | null;
          uploaded_by: string;
          uploaded_at?: string;
        };
        Update: never;
        Relationships: [
          {
            foreignKeyName: 'attachments_period_id_fkey';
            columns: ['period_id'];
            referencedRelation: 'periods';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'attachments_uploaded_by_fkey';
            columns: ['uploaded_by'];
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      audit_logs: {
        Row: {
          id: string;
          actor_uid: string;
          actor_name: string;
          action: string;
          target_table: string;
          target_id: string;
          summary: string;
          metadata: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          actor_uid: string;
          actor_name: string;
          action: string;
          target_table: string;
          target_id: string;
          summary: string;
          metadata?: Json;
          created_at?: string;
        };
        Update: never;
        Relationships: [
          {
            foreignKeyName: 'audit_logs_actor_uid_fkey';
            columns: ['actor_uid'];
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      app_settings: {
        Row: {
          id: string;
          association_name: string;
          default_due_days: number;
          pix_key: string | null;
          pix_receiver_name: string | null;
          updated_by: string | null;
          updated_at: string;
        };
        Insert: {
          id?: string;
          association_name?: string;
          default_due_days?: number;
          pix_key?: string | null;
          pix_receiver_name?: string | null;
          updated_by?: string | null;
          updated_at?: string;
        };
        Update: {
          association_name?: string;
          default_due_days?: number;
          pix_key?: string | null;
          pix_receiver_name?: string | null;
          updated_by?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      check_email_registered: {
        Args: {
          p_email: string;
        };
        Returns: boolean;
      };
      admin_update_user_access: {
        Args: {
          p_profile_id: string;
          p_active: boolean;
          p_role?: UserRole | null;
        };
        Returns: undefined;
      };
      close_period_readings: {
        Args: {
          p_period_id: string;
          p_total_cost_cents: number;
          p_total_consumption_liters: number;
          p_rate_per_m3_cents: number;
          p_charges: Json;
        };
        Returns: undefined;
      };
      unlock_period_readings: {
        Args: {
          p_period_id: string;
          p_reason: string;
        };
        Returns: undefined;
      };
      close_period_accounting: {
        Args: {
          p_period_id: string;
        };
        Returns: undefined;
      };
      unlock_period_accounting: {
        Args: {
          p_period_id: string;
          p_reason: string;
        };
        Returns: undefined;
      };
      record_ledger_payment: {
        Args: {
          p_entry_id: string;
          p_amount_cents: number;
          p_paid_at: string;
          p_method: PaymentMethod | null;
          p_note: string | null;
        };
        Returns: string;
      };
      cancel_ledger_entry: {
        Args: {
          p_entry_id: string;
          p_reason: string;
        };
        Returns: undefined;
      };
      reverse_ledger_entry: {
        Args: {
          p_entry_id: string;
          p_reason: string;
          p_reopen_charge?: boolean;
        };
        Returns: string;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
