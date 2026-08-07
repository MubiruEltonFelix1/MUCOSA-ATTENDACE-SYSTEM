export type MemberStatus = "active" | "inactive";

export interface Member {
  id: string;
  membership_id: string;
  full_name: string;
  registration_number: string;
  email: string;
  phone_number: string;
  payment_date: string; // YYYY-MM-DD
  membership_year: number;
  status: MemberStatus;
  card_generated_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Admin {
  id: string;
  name: string;
  email: string;
  created_at: string;
}

export interface EmailHistory {
  id: string;
  member_id: string;
  sent_at: string;
  status: "sent" | "failed";
  error: string | null;
  created_at: string;
}

export type CardTemplate = "modern" | "classic";

export interface AppSettings {
  id: number;
  association_name: string;
  logo_url: string | null;
  membership_fee: number;
  email_signature: string | null;
  card_template: CardTemplate;
  accent_color: string;
  signature_url: string | null;
  signatory_name: string | null;
  signatory_title: string;
  currency: string;
  updated_at: string;
}

export interface MembershipStats {
  total: number;
  added_today: number;
  added_this_month: number;
  cards_generated: number;
  emails_sent: number;
}

export type PaymentMethod = "cash" | "mobile_money" | "bank_transfer" | "other";

export interface Receipt {
  id: string;
  receipt_number: string;
  member_id: string | null;
  payer_name: string;
  payer_email: string | null;
  payer_phone: string | null;
  description: string;
  amount: number;
  payment_method: PaymentMethod;
  payment_date: string; // YYYY-MM-DD
  notes: string | null;
  emailed_at: string | null;
  created_at: string;
}

export interface MonthlyPoint {
  month: string; // YYYY-MM
  count: number;
}

export interface DailyPoint {
  day: string; // YYYY-MM-DD
  count: number;
}
