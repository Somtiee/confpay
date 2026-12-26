/**
 * Mirrors supabase/migrations. Regenerate after a migration:
 * supabase gen types --lang=typescript --linked > src/server/supabase/database.types.ts
 */
import type { MemberRole, Workspace } from "@/features/access/roles";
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
export type PaymentRequestStatus = "pending" | "approved" | "authorised" | "rejected" | "cancelled";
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
        payee_count: number;
        treasury_address: string;
        required_approvals: number;
        status: PaymentRequestStatus;
        requested_by: string | null;
        created_at: string;
        expires_at: string;
      }>;
      payment_decisions: ReadOnly<{
        request_id: string;
        user_id: string;
        approved: boolean;
        decided_at: string;
      }>;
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
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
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
          payees: number;
        };
        Returns: string;
      };
      decide_payment: { Args: { target_request: string; approve: boolean }; Returns: string };
      cancel_payment: { Args: { target_request: string }; Returns: undefined };

      // The functions below answer to the secret key only.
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
    };
    Enums: { member_role: MemberRole; workspace: Workspace };
    CompositeTypes: Record<never, never>;
  };
};
