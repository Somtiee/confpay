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
type OrganisationWallet = { organisation_id: string; address: string; updated_at: string };
type PersonalWallet = { user_id: string; address: string; updated_at: string };

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: { id: string; email: string } & Profile & Timestamps;
        Insert: never;
        Update: Partial<Profile>;
        Relationships: [];
      };
      organisations: {
        Row: { id: string } & Organisation & Timestamps;
        Insert: never;
        Update: Partial<Organisation>;
        Relationships: [];
      };
      organisation_members: {
        Row: { organisation_id: string; user_id: string; created_at: string };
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
      organisation_wallets: {
        Row: OrganisationWallet;
        Insert: Pick<OrganisationWallet, "organisation_id" | "address">;
        Update: Partial<OrganisationWallet>;
        Relationships: [];
      };
      personal_wallets: {
        Row: PersonalWallet;
        Insert: Pick<PersonalWallet, "user_id" | "address">;
        Update: Partial<PersonalWallet>;
        Relationships: [];
      };
      invitations: {
        Row: {
          id: string;
          organisation_id: string;
          email: string;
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
          action: string;
          subject_id: string | null;
          subject_email: string | null;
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
      create_organisation: { Args: { organisation_name: string }; Returns: string };
      create_invitation: {
        Args: { target_organisation: string; invitee_email: string; invitee_role: MemberRole };
        Returns: string;
      };
      revoke_invitation: { Args: { invitation_id: string }; Returns: undefined };
      preview_invitation: {
        Args: { invitation_token: string };
        Returns: {
          problem: string | null;
          organisation_name: string | null;
          email: string | null;
          role: MemberRole | null;
        }[];
      };
      accept_invitation: {
        Args: { invitation_token: string };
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
    };
    Enums: { member_role: MemberRole; workspace: Workspace };
    CompositeTypes: Record<never, never>;
  };
};
