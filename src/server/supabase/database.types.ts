/**
 * Mirrors supabase/migrations. Regenerate after a migration:
 * supabase gen types --lang=typescript --linked > src/server/supabase/database.types.ts
 */
import type { MemberRole, Workspace } from "@/features/access/roles";
import type { Classification, EmploymentBasis, PayUnit } from "@/features/workforce/fields";
import type { OnboardingStep } from "@/features/organisation/steps";

export type PayFrequency = "weekly" | "fortnightly" | "twice_monthly" | "monthly";

type Timestamps = { created_at: string; updated_at: string };
type References<Name extends string, Column extends string, Table extends string> = {
  foreignKeyName: Name;
  columns: [Column];
  isOneToOne: false;
  referencedRelation: Table;
  referencedColumns: ["id"];
};

type Organisation = {
  name: string;
  legal_name: string | null;
  team_size: string | null;
  country: string | null;
  industry: string | null;
  website: string | null;
  onboarding_step: OnboardingStep;
  onboarded_at: string | null;
};
type Profile = {
  full_name: string;
  preferred_name: string | null;
  country: string | null;
  onboarded_at: string | null;
};
type PayrollSettings = {
  organisation_id: string;
  pay_frequency: PayFrequency;
  payment_asset: "cUSDCMock";
  updated_at: string;
};
type WalletKind = "externally_owned" | "smart_contract";
type Wallet = {
  id: string;
  user_id: string;
  address: string;
  chain_id: number;
  kind: WalletKind | null;
  status: "pending" | "verified" | "removed";
  verified_at: string | null;
  is_primary: boolean;
};
type WalletChallenge = {
  id: string;
  nonce: string;
  purpose: string;
  address: string;
  user_id: string | null;
  subject_id: string | null;
  issued_at: string;
  expires_at: string;
};
export type TransferStatus =
  "sending" | "submitted" | "confirmed" | "short" | "failed" | "released";
export type PaymentRequestStatus = "pending" | "approved" | "authorised" | "rejected" | "cancelled";
export type WorkerStatus = "invited" | "active" | "suspended" | "ended";
/** What pay_state() answers: "ready", or what stands in the way of paying someone. */
export type PayState =
  "ready" | "no_wallet" | "unapproved" | "excluded" | Exclude<WorkerStatus, "active">;
/** The part of an employment record that people who run the workforce write directly. */
type WorkerDetails = {
  full_name: string | null;
  contact_email: string | null;
  staff_number: string | null;
  job_title: string | null;
  department: string | null;
  employment_basis: EmploymentBasis | null;
  start_date: string | null;
  pay_frequency: PayFrequency | null;
  payroll_eligible: boolean;
};
export type UserSettings = {
  theme: "light" | "dark" | "system" | null;
  session_hours: 1 | 8 | 24;
  app_payments: boolean;
  app_people: boolean;
  app_documents: boolean;
  email_payments: boolean;
  email_people: boolean;
  email_documents: boolean;
};
export type OrganisationSettings = {
  admins_read_pay: boolean;
  auditors_read_pay: boolean;
  approve_payout_wallets: boolean;
  notify_approvers: boolean;
  notify_wallet_changes: boolean;
  email_invitations: boolean;
};
export type DocumentKind = "contract" | "payslip" | "statement" | "identity" | "tax" | "other";
export type MediaType = "application/pdf" | "image/png" | "image/jpeg";
/** A table the API can read and only database functions write. */
type ReadOnly<Row, Relationships extends unknown[] = []> = {
  Row: Row;
  Insert: never;
  Update: never;
  Relationships: Relationships;
};

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: { id: string; email: string | null } & Profile & Timestamps;
        Insert: never;
        Update: Partial<Profile>;
        Relationships: [];
      };
      organisations: {
        Row: { id: string; terms_version: string | null } & Organisation & Timestamps;
        Insert: never;
        Update: Partial<Organisation>;
        Relationships: [];
      };
      organisation_members: {
        Row: {
          organisation_id: string;
          user_id: string;
          wallet_address: string | null;
          created_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      member_roles: {
        Row: {
          organisation_id: string;
          user_id: string;
          role: MemberRole;
          workspace: Workspace;
          granted_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [
          References<"member_roles_organisation_id_fkey", "organisation_id", "organisations">,
          References<"member_roles_user_id_fkey", "user_id", "profiles">,
        ];
      };
      payroll_settings: {
        Row: PayrollSettings;
        Insert: Pick<PayrollSettings, "organisation_id" | "pay_frequency">;
        Update: Partial<PayrollSettings>;
        Relationships: [];
      };
      treasury_wallets: ReadOnly<{
        organisation_id: string;
        address: string;
        kind: WalletKind | null;
        verified_at: string | null;
        verified_by: string | null;
        updated_at: string;
      }>;
      personal_wallets: ReadOnly<{ user_id: string; address: string; updated_at: string }>;
      wallets: ReadOnly<Wallet & Timestamps>;
      wallet_sessions: ReadOnly<
        {
          session_id: string;
          user_id: string;
          wallet_id: string;
          signed_in_at: string;
          expires_at: string;
          revoked_at: string | null;
        },
        [References<"wallet_sessions_wallet_id_fkey", "wallet_id", "wallets">]
      >;
      payment_policies: ReadOnly<{
        organisation_id: string;
        required_approvals: number;
        requester_may_approve: boolean;
        updated_at: string;
      }>;
      payment_executors: ReadOnly<{
        organisation_id: string;
        user_id: string;
        address: string;
        granted_at: string;
      }>;
      payment_requests: ReadOnly<{
        id: string;
        organisation_id: string;
        reference: string;
        contents_hash: string;
        /** Null for a request from before payments recorded who they pay. */
        contents_salt: string | null;
        payee_count: number;
        treasury_address: string;
        required_approvals: number;
        status: PaymentRequestStatus;
        requested_by: string | null;
        created_at: string;
        expires_at: string;
      }>;
      payment_decisions: ReadOnly<
        {
          request_id: string;
          user_id: string;
          approved: boolean;
          decided_at: string;
        },
        [References<"payment_decisions_request_id_fkey", "request_id", "payment_requests">]
      >;
      payment_items: ReadOnly<
        {
          id: string;
          request_id: string;
          recipient_id: string | null;
          recipient_address: string;
          /** In the token's smallest unit. The database keeps it small enough to be exact here. */
          amount: number;
        },
        [
          References<"payment_items_request_id_fkey", "request_id", "payment_requests">,
          References<"payment_items_recipient_id_fkey", "recipient_id", "profiles">,
        ]
      >;
      payment_transfers: ReadOnly<
        {
          id: string;
          item_id: string;
          status: TransferStatus;
          started_by: string | null;
          started_at: string;
          treasury_nonce: number;
          recipient_balance: string;
          tx_hash: string | null;
          encrypted_amount: string | null;
          log_index: number | null;
          block_number: number | null;
          confirmed_at: string | null;
          amount_checked_at: string | null;
        },
        [References<"payment_transfers_item_id_fkey", "item_id", "payment_items">]
      >;
      invitations: {
        Row: {
          id: string;
          organisation_id: string;
          email: string | null;
          wallet_address: string | null;
          role: MemberRole;
          invited_by: string | null;
          created_at: string;
          expires_at: string;
          accepted_at: string | null;
          accepted_by: string | null;
          revoked_at: string | null;
          worker_id: string | null;
        };
        Insert: never;
        Update: never;
        Relationships: [References<"invitations_worker_id_fkey", "worker_id", "workers">];
      };
      workers: {
        Row: {
          id: string;
          organisation_id: string;
          user_id: string | null;
          wallet_address: string | null;
          classification: Classification;
          status: WorkerStatus;
          end_date: string | null;
          approved_payout_address: string | null;
          approved_payout_at: string | null;
          /** Worked out per row by functions of the same names. */
          worker_name: string;
          pay_state: PayState;
        } & WorkerDetails &
          Timestamps;
        Insert: never;
        Update: Partial<WorkerDetails>;
        Relationships: [];
      };
      /** The amounts themselves come from open_compensation(). */
      compensation: ReadOnly<{
        id: string;
        worker_id: string;
        unit: PayUnit;
        effective_from: string;
        created_at: string;
      }>;
      payment_destination_history: ReadOnly<{
        id: number;
        purpose: "payout" | "treasury";
        user_id: string | null;
        organisation_id: string | null;
        address: string;
        chain_id: number;
        verified_at: string | null;
        effective_from: string;
        effective_until: string | null;
      }>;
      documents: ReadOnly<
        {
          id: string;
          organisation_id: string;
          worker_id: string | null;
          kind: DocumentKind;
          title: string;
          shared: boolean;
          created_by: string | null;
          created_at: string;
        },
        [References<"documents_worker_id_fkey", "worker_id", "workers">]
      >;
      document_versions: ReadOnly<
        {
          id: string;
          document_id: string;
          version: number;
          file_name: string;
          media_type: MediaType;
          size_bytes: number;
          uploaded_by: string | null;
          created_at: string;
        },
        [References<"document_versions_document_id_fkey", "document_id", "documents">]
      >;
      notifications: {
        Row: {
          id: number;
          user_id: string;
          organisation_id: string | null;
          kind: string;
          details: Record<string, string>;
          created_at: string;
          read_at: string | null;
        };
        Insert: never;
        Update: { read_at: string };
        Relationships: [];
      };
      user_settings: {
        Row: { user_id: string } & UserSettings;
        Insert: { user_id: string } & Partial<UserSettings>;
        Update: Partial<UserSettings>;
        Relationships: [];
      };
      organisation_settings: ReadOnly<{ organisation_id: string } & OrganisationSettings>;
      audit_log: {
        Row: {
          id: number;
          organisation_id: string;
          actor_id: string | null;
          actor_email: string | null;
          actor_label: string | null;
          action: string;
          subject_id: string | null;
          subject_email: string | null;
          subject_label: string | null;
          details: Record<string, string>;
          created_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
    };
    Views: Record<never, never>;
    Functions: {
      create_organisation: {
        Args: { organisation_name: string; accepted_terms: string };
        Returns: string;
      };
      create_invitation: {
        Args: { target_organisation: string; invitee_wallet: string; invitee_role: MemberRole };
        Returns: string;
      };
      revoke_invitation: { Args: { invitation_id: string }; Returns: undefined };
      preview_invitation: {
        Args: { invitation_id: string };
        Returns: {
          problem: string | null;
          organisation_name: string | null;
          wallet_address: string | null;
          role: MemberRole | null;
        }[];
      };
      accept_invitation: {
        Args: { invitation_id: string };
        Returns: { organisation_id: string; workspace: Workspace }[];
      };
      change_member_role: {
        Args: { target_organisation: string; target_user: string; new_role: MemberRole };
        Returns: undefined;
      };
      remove_member_role: {
        Args: { target_organisation: string; target_user: string; target_workspace: Workspace };
        Returns: undefined;
      };
      my_invitations: {
        Args: Record<never, never>;
        Returns: { id: string; organisation_name: string; role: MemberRole }[];
      };
      end_wallet_sessions: { Args: { everywhere: boolean }; Returns: undefined };
      set_primary_wallet: { Args: { target_wallet: string }; Returns: undefined };
      remove_wallet: { Args: { target_wallet: string }; Returns: undefined };
      set_payout_wallet: { Args: { target_wallet: string }; Returns: undefined };
      set_payment_policy: {
        Args: { target_organisation: string; approvals: number; requester_approves: boolean };
        Returns: undefined;
      };
      set_payment_executor: {
        Args: { target_organisation: string; target_user: string; allowed: boolean };
        Returns: undefined;
      };
      request_payment: {
        Args: {
          target_organisation: string;
          payment_reference: string;
          payment_hash: string;
          payment_salt: string;
          items: { recipient: string; address: string; amount: string }[];
        };
        Returns: string;
      };
      decide_payment: { Args: { target_request: string; approve: boolean }; Returns: string };
      cancel_payment: { Args: { target_request: string }; Returns: undefined };
      my_payments: {
        Args: Record<never, never>;
        Returns: {
          id: string;
          organisation_id: string;
          reference: string;
          status: Extract<TransferStatus, "submitted" | "confirmed">;
          recipient_address: string;
          tx_hash: string;
          encrypted_amount: string | null;
          block_number: number | null;
          started_at: string;
          confirmed_at: string | null;
        }[];
      };
      workforce_summary: {
        Args: { target_organisation: string };
        Returns: {
          department: string | null;
          classification: Classification;
          status: WorkerStatus;
          pay_state: PayState;
          people: number;
        }[];
      };
      change_organisation_setting: {
        Args: {
          target_organisation: string;
          setting: keyof OrganisationSettings;
          enabled: boolean;
        };
        Returns: undefined;
      };
      invite_workers: {
        Args: { target_organisation: string; people: Record<string, unknown>[] };
        Returns: { worker_id: string; invitation_id: string }[];
      };
      set_worker_status: {
        Args: { target_worker: string; new_status: WorkerStatus };
        Returns: undefined;
      };
      delete_worker: { Args: { target_worker: string }; Returns: string[] };
      approve_payout_wallet: {
        Args: { target_worker: string; wallet_address: string };
        Returns: undefined;
      };
      set_compensation: {
        Args: { target_worker: string; sealed: string; pay_unit: PayUnit; starts: string | null };
        Returns: undefined;
      };
      open_compensation: {
        Args: { target_worker: string };
        Returns: {
          sealed_amount: string;
          unit: PayUnit;
          effective_from: string;
          created_at: string;
        }[];
      };
      open_document: {
        Args: { target_version: string };
        Returns: { file_name: string; media_type: MediaType }[];
      };
      share_document: { Args: { target_document: string; visible: boolean }; Returns: undefined };
      delete_document: { Args: { target_document: string }; Returns: string[] };
      my_employment: {
        Args: Record<never, never>;
        Returns: {
          id: string;
          organisation_id: string;
          classification: Classification;
          status: WorkerStatus;
          job_title: string | null;
          department: string | null;
          staff_number: string | null;
          employment_basis: EmploymentBasis | null;
          start_date: string | null;
          end_date: string | null;
          pay_frequency: PayFrequency | null;
          payout_approved: boolean;
        }[];
      };
      end_wallet_session: { Args: { target_session: string }; Returns: undefined };

      // The functions below answer to the secret key only.
      may_add_document: {
        Args: {
          target_user: string;
          target_organisation: string;
          target_worker: string | null;
          document_kind: DocumentKind;
        };
        Returns: boolean;
      };
      record_document: {
        Args: {
          target_user: string;
          target_organisation: string;
          target_worker: string | null;
          target_document: string;
          document_kind: DocumentKind;
          document_title: string;
          visible: boolean;
          new_version: string;
          name_of_file: string;
          type_of_file: MediaType;
          size_of_file: number;
        };
        Returns: undefined;
      };
      issue_wallet_challenge: {
        Args: {
          challenge_nonce: string;
          challenge_purpose: string;
          wallet_address: string;
          visitor: string;
          target_user: string | null;
          target_subject: string | null;
        };
        Returns: Pick<WalletChallenge, "id" | "issued_at" | "expires_at">[];
      };
      consume_wallet_challenge: {
        Args: { challenge_id: string; challenge_purpose: string };
        Returns: WalletChallenge[];
      };
      wallet_account: { Args: { wallet_address: string }; Returns: string | null };
      verify_wallet: {
        Args: { target_user: string; wallet_address: string; wallet_kind: WalletKind };
        Returns: string;
      };
      start_wallet_session: {
        Args: { new_session: string; target_user: string; wallet_address: string };
        Returns: undefined;
      };
      link_wallet: {
        Args: {
          target_user: string;
          target_session: string;
          wallet_address: string;
          wallet_kind: WalletKind;
        };
        Returns: undefined;
      };
      save_treasury_wallet: {
        Args: {
          target_user: string;
          target_organisation: string;
          wallet_address: string;
          wallet_kind: WalletKind;
        };
        Returns: undefined;
      };
      authorise_payment: {
        Args: {
          target_user: string;
          target_request: string;
          wallet_address: string;
          signed_nonce: string;
          signed: string;
        };
        Returns: undefined;
      };
      start_transfer: {
        Args: {
          target_user: string;
          target_item: string;
          sender_nonce: number;
          recipient_balance: string;
        };
        Returns: string;
      };
      record_transfer: {
        Args: { target_user: string; target_transfer: string; transaction_hash: string };
        Returns: undefined;
      };
      release_transfer: {
        Args: { target_user: string; target_transfer: string };
        Returns: undefined;
      };
      settle_transfer: {
        Args: {
          target_user: string;
          target_transfer: string;
          transaction_hash: string;
          /** Left out when the transaction was reverted. */
          proof?: {
            encrypted_amount: string;
            log_index: number;
            block_number: number;
            confirmed_at: string;
          };
        };
        Returns: undefined;
      };
      check_transfer: {
        Args: { target_user: string; target_transfer: string; in_full: boolean };
        Returns: undefined;
      };
    };
    Enums: { member_role: MemberRole; workspace: Workspace };
    CompositeTypes: Record<never, never>;
  };
};
