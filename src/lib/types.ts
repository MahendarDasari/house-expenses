export type EntryType = "expense" | "advance" | "final";
export type PaymentMode = "cash" | "upi" | "bank" | "cheque";
export type Role = "owner" | "member" | "viewer";

export interface Project {
  id: string;
  name: string;
  total_budget: number | null;
  currency: string;
  // update 3 (optional until the migration is run)
  start_date?: string | null;
  built_up_area?: number | null;
}

export interface Member {
  id: string;
  project_id: string;
  user_id: string | null;
  role: Role;
  invited_email: string | null;
  joined_at: string | null;
}

export interface Profile {
  id: string;
  email: string | null;
  display_name: string | null;
}

export interface Category {
  id: string;
  project_id: string;
  name: string;
  sort_order: number;
  is_hidden: boolean;
}

export interface Contractor {
  id: string;
  project_id: string;
  category_id: string | null;
  name: string;
  phone: string | null;
  work_description: string | null;
  agreed_amount: number;
  revised_amount: number | null;
  start_date: string | null;
  is_active: boolean;
  // update 2 (optional until the migration is run)
  rate_type?: "fixed" | "per_unit";
  rate?: number | null;
  quantity?: number | null;
  unit?: string | null;
}

export interface ContractorStage {
  id: string;
  project_id: string;
  contractor_id: string;
  name: string;
  amount: number;
  sort_order: number;
}

export interface Shop {
  id: string;
  project_id: string;
  name: string;
  phone: string | null;
  category_id: string | null;
  opening_due: number;
  is_active: boolean;
}

export interface ShopPayment {
  id: string;
  project_id: string;
  shop_id: string;
  payment_date: string;
  amount: number;
  payment_mode: PaymentMode | null;
  paid_by_user_id: string | null;
  note: string | null;
  created_by: string | null;
  created_at: string;
}

export interface Expense {
  id: string;
  project_id: string;
  expense_date: string;
  amount: number;
  category_id: string;
  contractor_id: string | null;
  entry_type: EntryType;
  paid_to: string | null;
  payment_mode: PaymentMode | null;
  paid_by_user_id: string | null;
  note: string | null;
  voice_transcript: string | null;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  // update 2 (optional until the migration is run)
  shop_id?: string | null;
  on_credit?: boolean;
  quantity?: number | null;
  unit?: string | null;
  rate?: number | null;
  split_group?: string | null;
  split_total?: number | null;
  // update 3: set only when someone overrides the phase worked out from the date
  phase_id?: string | null;
}

export interface Phase {
  id: string;
  project_id: string;
  /** Stable key (foundation, structure ...) that links to typical material needs, even if renamed. */
  kind: string;
  name: string;
  sort_order: number;
  planned_days: number;
  share_pct: number;
  budget: number | null;
  done_on: string | null;
}

export interface StockCount {
  id: string;
  project_id: string;
  category_id: string;
  unit: string;
  quantity_left: number;
  count_date: string;
  created_by: string | null;
  created_at: string;
}

export interface Attachment {
  id: string;
  expense_id: string;
  project_id: string;
  storage_path: string;
  file_name: string | null;
  mime_type: string | null;
  size_bytes: number | null;
}

export const ENTRY_TYPE_LABEL: Record<EntryType, string> = {
  expense: "Expense",
  advance: "Advance",
  final: "Final payment",
};

export const PAYMENT_MODE_LABEL: Record<PaymentMode, string> = {
  cash: "Cash",
  upi: "UPI",
  bank: "Bank transfer",
  cheque: "Cheque",
};

/** Units offered for quantity x rate. Free text is allowed too. */
export const UNITS = ["bags", "kg", "tons", "loads", "trips", "nos", "sq ft", "cft", "rft", "days", "litres"] as const;
export const CONTRACT_UNITS = ["sq ft", "rft", "days", "nos"] as const;
