export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface Database {
  public: {
    Tables: {
      event_settings: {
        Row: {
          id: string;
          event_name: string;
          edition: string;
          tagline: string;
          eyebrow: string;
          event_date: string;
          event_time: string;
          venue_name: string;
          venue_location: string;
          venue_map_url: string | null;
          sales_start_at: string;
          sales_end_at: string;
          is_sales_active: boolean;
          total_capacity: number;
          active_payment_provider: string;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["event_settings"]["Row"]>;
        Update: Partial<Database["public"]["Tables"]["event_settings"]["Row"]>;
      };
      pass_types: {
        Row: {
          id: string;
          name: string;
          price: number;
          description: string;
          capacity: number;
          sold_count: number;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["pass_types"]["Row"]>;
        Update: Partial<Database["public"]["Tables"]["pass_types"]["Row"]>;
      };
      bookings: {
        Row: {
          id: string;
          full_name: string;
          enrollment_id: string;
          department: string;
          year_semester: string;
          mobile_number: string;
          email: string;
          pass_type_id: string;
          amount: number;
          currency: string;
          status: "PENDING" | "CONFIRMED" | "CANCELLED" | "FAILED";
          created_at: string;
          updated_at: string;
        };
        Insert: Omit<Database["public"]["Tables"]["bookings"]["Row"], "id" | "created_at" | "updated_at"> & {
          id?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["bookings"]["Row"]>;
      };
      payments: {
        Row: {
          id: string;
          booking_id: string;
          provider: string;
          provider_order_id: string;
          provider_payment_id: string | null;
          provider_signature: string | null;
          amount: number;
          currency: string;
          status: "CREATED" | "SUCCESS" | "FAILED";
          raw_payload: Json | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["payments"]["Row"]>;
        Update: Partial<Database["public"]["Tables"]["payments"]["Row"]>;
      };
      passes: {
        Row: {
          id: string;
          booking_id: string;
          pass_code: string;
          qr_token: string;
          attendee_name: string;
          enrollment_id: string;
          pass_type_name: string;
          status: "ACTIVE" | "USED" | "REVOKED" | "CANCELLED";
          entry_status: "NOT_ENTERED" | "ENTERED";
          entered_at: string | null;
          entry_scanned_by: string | null;
          pdf_url: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["passes"]["Row"]>;
        Update: Partial<Database["public"]["Tables"]["passes"]["Row"]>;
      };
      entry_logs: {
        Row: {
          id: string;
          pass_id: string | null;
          qr_token_scanned: string;
          scan_result: "SUCCESS" | "ALREADY_USED" | "INVALID";
          scanned_by: string | null;
          scanner_note: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["entry_logs"]["Row"]>;
        Update: Partial<Database["public"]["Tables"]["entry_logs"]["Row"]>;
      };
      admin_users: {
        Row: {
          id: string;
          email: string;
          role: "super_admin" | "organizer" | "scanner";
          name: string;
          is_active: boolean;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["admin_users"]["Row"]>;
        Update: Partial<Database["public"]["Tables"]["admin_users"]["Row"]>;
      };
      email_settings: {
        Row: {
          id: string;
          host: string;
          port: number;
          secure: boolean;
          username: string;
          password_encrypted: string;
          from_name: string;
          from_email: string;
          reply_to: string | null;
          is_active: boolean;
          last_tested_at: string | null;
          last_status: string | null;
          last_error: string | null;
          total_sent: number;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["email_settings"]["Row"]>;
        Update: Partial<Database["public"]["Tables"]["email_settings"]["Row"]>;
      };
      email_logs: {
        Row: {
          id: string;
          booking_id: string | null;
          recipient_email: string;
          subject: string;
          status: "SENT" | "FAILED" | "TEST";
          error_message: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["email_logs"]["Row"]>;
        Update: Partial<Database["public"]["Tables"]["email_logs"]["Row"]>;
      };
      audit_logs: {
        Row: {
          id: string;
          admin_id: string | null;
          action: string;
          entity_type: string;
          entity_id: string | null;
          details: Json | null;
          ip_address: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["audit_logs"]["Row"]>;
        Update: Partial<Database["public"]["Tables"]["audit_logs"]["Row"]>;
      };
    };
    Functions: {
      verify_and_mark_entry: {
        Args: {
          p_qr_token: string;
          p_scanned_by?: string;
        };
        Returns: {
          status: "SUCCESS" | "ALREADY_USED" | "INVALID";
          message: string;
          attendee_name?: string;
          enrollment_id?: string;
          pass_code?: string;
          pass_type?: string;
          entered_at?: string;
        };
      };
    };
  };
}
