export const dinnerTypes = {
  single: { label: "Single", seats: 1, price: 65000 },
  couple: { label: "Couple", seats: 2, price: 120000 },
  lecturer: { label: "Lecturer / VIP", seats: 1, price: 100000 },
  table: { label: "Full table", seats: 8, price: null },
} as const;
export type DinnerType = keyof typeof dinnerTypes;
export const dinnerPrefix = "MUCOSA-DINNER-2027:";
export const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function dinnerToken(raw: string): string | null {
  const value = raw.trim();
  if (!value.startsWith(dinnerPrefix)) return null;
  const token = value.slice(dinnerPrefix.length);
  return uuidPattern.test(token) ? token : null;
}
export type DinnerGuest = { id: string; guest_index: number; guest_name: string; guest_ref: string; guest_email: string|null; email_sent_at:string|null; email_failed:boolean; scan_token: string; table_number: number | null; seat_number: number | null; checked_in_at: string | null };
export type DinnerTicket = { id: string; receipt_id:string; receipt_number: string; ticket_type: DinnerType; seat_count: number; booking_reference: string; booking_short_id:string; booking_pile_id:string|null; print_number:string|null; booking_email:string|null; booking_email_sent_at:string|null; physical_collected_at:string|null; transaction_reference:string|null; booking_email_failed:boolean; issued_at: string; revoked_at: string | null; guests: DinnerGuest[] };
export type DinnerScan = { status: "invalid" | "revoked" | "already_used" | "unassigned" | "not_event_day" | "admitted" | "valid"; guest_name?: string; guest_ref?: string; ticket_type?: DinnerType; table_number?: number | null; seat_number?: number | null; checked_in_at?: string | null };

export type DinnerPrintBatch = { id:string; type:DinnerType; quantity:number; created_at:string; numbers:{number:string;pile_code:string;pile_sequence:number;status:"unused"|"issued"|"revoked"|"void"}[] };

export type DinnerSaleInput={requestId:string;type:DinnerType;payerName:string;payerEmail:string;payerPhone:string;method:"cash"|"mobile_money"|"bank_transfer";transaction:string;guests:{name:string;ref:string;email:string}[];confirmed:boolean;existingReceipt?:string};
