/**
 * Mirrors supabase/migrations. Regenerate after a migration:
 * supabase gen types --lang=typescript --linked > src/server/supabase/database.types.ts
 */
import type { MemberRole, Workspace } from "@/features/access/roles";
import type { Classification, EmploymentBasis, PayUnit } from "@/features/workforce/fields";
import type { OnboardingStep } from "@/features/organisation/steps";
import type { Frequency, Rule } from "@/features/payroll/recurrence";
import type { RunKind, RunStatus } from "@/features/payroll/runs";

export type PayFrequency = "weekly" | "fortnightly" | "twice_monthly" | "monthly";

type Timestamps = { created_at: string; updated_at: string };
type References<Name extends string, Column extends string, Table extends string> = {
  foreignKeyName: Name;
  columns: [Column];
  isOneToOne: false;
  referencedRelation: Table;
  referencedColumns: ["id"];
};

type OneToOne<Name extends string, Column extends string, Table extends string> = Omit<
  References<Name, Column, Table>,
  "isOneToOne"
> & { isOneToOne: true };

export type PlanStatus = "active" | "paused" | "archived";
/** The columns that say when a plan pays. */
export type RuleColumns = {
  frequency: Frequency;
  starts_on: string;
  every: number | null;
  every_unit: Rule["everyUnit"] | null;
  first_day: number | null;
  second_day: number | null;
  month_rule: Rule["monthRule"] | null;
  month_day: number | null;
  month_week: number | null;
  month_weekday: number | null;
  rolls: Rule["rolls"];
  cutoff_days: number;
};
type PayrollPlan = Timestamps &
  RuleColumns & {
    id: string;
    organisation_id: string;
    name: string;
    owner_id: string | null;
    asset: "cUSDCMock";
    status: PlanStatus;
    required_approvals: number;
    separate_approver: boolean;
    last_cycle: string | null;
    next_cycle: string | null;
    next_pay_date: string | null;
    next_run_at: string | null;
  };
type PayrollRun = Timestamps & {
  id: string;
  organisation_id: string;
  plan_id: string | null;
  cycle_date: string | null;
  kind: RunKind;
  corrects_id: string | null;
  name: string;
  asset: "cUSDCMock";
  cutoff_date: string | null;
  pay_date: string;
  status: RunStatus;
  held_status: RunStatus | null;
  submitted_at: string | null;
  late: boolean;
  required_approvals: number;
  separate_approver: boolean;
  version: number;
  created_by: string | null;
  closed_reason: string | null;
};

export type CopilotOutcome =
  "done" | "refused" | "failed" | "proposed" | "confirming" | "confirmed" | "discarded" | "expired";
type CopilotRequest = {
  id: string;
  organisation_id: string;
  user_id: string;
  conversation_id: string;
  answered_by: "model" | "checks";
  provider: string | null;
  model: string | null;
  status: "running" | "answered" | "failed" | "stopped";
  failure: string | null;
  input_tokens: number;
  output_tokens: number;
  started_at: string;
  finished_at: string | null;
};
type CopilotAction = {
  id: string;
  request_id: string;
  organisation_id: string;
  user_id: string;
  tool: string;
  outcome: CopilotOutcome;
  details: Record<string, string | number>;
  run_id: string | null;
  created_at: string;
  decided_at: string | null;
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
  "sending" | "submitted" | "confirmed" | "short" | "failed" | "released" | "extra";
export type TransferEnd = "declined" | "not_asked" | "replaced" | "given_up";
export type TransferEventKind =
  | "started"
  | "encrypting"
  | "signing"
  | "submitted"
  | "replaced"
  | "mined"
  | "missing"
  | "confirmed"
  | "checked"
  | "short"
  | "failed"
  | "released"
  | "found"
  | "extra";
/** Where a transaction was at the last look. */
export type Seen = "missing" | "pending" | "mined";
/** What has to be known about an attempt to look for it on chain. */
export type TransferFacts = {
  id: string;
  status: TransferStatus;
  tx_hash: string | null;
  tx_nonce: number | null;
  started_at: string;
  treasury_nonce: number;
  recipient_balance: string;
  searched_block: number | null;
  ended_because: TransferEnd | null;
  payer: string;
  recipient: string;
};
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
  app_announcements: boolean;
  app_reminders: boolean;
  app_approvals: boolean;
  app_payslips: boolean;
  /** Whether anything comes by email at all. Confirming an address switches it on. */
  email_enabled: boolean;
  email_reminders: boolean;
  email_approvals: boolean;
  email_payments: boolean;
  email_payslips: boolean;
  email_documents: boolean;
  email_people: boolean;
  email_announcements: boolean;
  email_security: boolean;
};
export type OrganisationSettings = {
  admins_read_pay: boolean;
  auditors_read_pay: boolean;
  approve_payout_wallets: boolean;
  notify_approvers: boolean;
  notify_wallet_changes: boolean;
};
/** What an organisation's mailbox sends. */
export type MailSettings = {
  email_invitations: boolean;
  email_reminders: boolean;
  email_approvals: boolean;
  email_payments: boolean;
  email_payslips: boolean;
  email_documents: boolean;
  email_people: boolean;
  email_announcements: boolean;
  email_senders: "managers" | "payroll";
  reminder_days: number;
  invitation_note: string | null;
};
export type Audience = "everyone" | "employee" | "contractor";
export type MailState = "waiting" | "sending" | "sent" | "failed" | "cancelled" | "unclear";
export type MailBreak = "revoked" | "permission" | "blocked";
/** What an email is made from. Read right before it is sent, so it says what is true then. */
export type LetterFacts = {
  kind: string;
  details: Record<string, string>;
  to: string;
  name: string | null;
  organisation: string;
  workspace: "employer" | "employee";
  invitation: {
    id: string;
    wallet: string;
    role: MemberRole;
    expires: string;
    note: string | null;
    by: string | null;
  } | null;
  announcement: { title: string; body: string } | null;
  by: string | null;
};
export type DocumentKind = "contract" | "payslip" | "statement" | "identity" | "tax" | "other";
export type MediaType = "application/pdf" | "image/png" | "image/jpeg";
/** Where a payday stands, for the person who is paid. */
export type PaydayStage =
  "planned" | "preparing" | "approval" | "approved" | "sending" | "failed" | "delayed" | "paid";
/** How a payment to someone went. "arrived" is on the blockchain, but its amount is not checked. */
export type ReceivedState = "confirming" | "arrived" | "paid" | "short" | "failed" | "extra";
type PayslipFacts = {
  run_name: string;
  kind: RunKind;
  frequency: Frequency | null;
  cycle_date: string | null;
  pay_date: string;
  transfer_id: string;
  created_at: string;
};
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
        /** Someone other than the person who asked has to approve. */
        separate_approver: boolean;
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
      payment_authorisations: ReadOnly<
        { request_id: string; user_id: string | null; address: string; authorised_at: string },
        [
          {
            foreignKeyName: "payment_authorisations_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: true;
            referencedRelation: "payment_requests";
            referencedColumns: ["id"];
          },
        ]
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
          number: number;
          step: "encrypting" | "signing" | null;
          submitted_at: string | null;
          ended_at: string | null;
          ended_because: TransferEnd | null;
          problem: string | null;
          sent_by: string | null;
          gas_used: number | null;
          gas_price: number | null;
          looked_at: string | null;
          looks: number;
          last_seen: Seen | null;
          confirmations: number | null;
          tx_nonce: number | null;
          started_block: number | null;
          searched_block: number | null;
        },
        [
          References<"payment_transfers_item_id_fkey", "item_id", "payment_items">,
          References<"payment_transfers_started_by_fkey", "started_by", "profiles">,
        ]
      >;
      payment_transfer_events: ReadOnly<
        {
          id: number;
          transfer_id: string;
          kind: TransferEventKind;
          tx_hash: string | null;
          reason: string | null;
          actor_id: string | null;
          created_at: string;
        },
        [
          References<
            "payment_transfer_events_transfer_id_fkey",
            "transfer_id",
            "payment_transfers"
          >,
          References<"payment_transfer_events_actor_id_fkey", "actor_id", "profiles">,
        ]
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
      organisation_settings: ReadOnly<
        { organisation_id: string } & OrganisationSettings & MailSettings
      >;
      /** For owners and admins. The address and what it was about are not given out. */
      mail_messages: ReadOnly<{
        id: string;
        organisation_id: string;
        recipient: string;
        kind: string;
        subject_id: string | null;
        status: MailState;
        attempts: number;
        error_code: string | null;
        next_try_at: string;
        created_at: string;
        ended_at: string | null;
      }>;
      announcements: ReadOnly<{
        id: string;
        organisation_id: string;
        title: string;
        body: string;
        created_at: string;
        audience: Audience;
        by_email: boolean;
      }>;
      payroll_calendars: ReadOnly<{
        organisation_id: string;
        time_zone: string;
        working_days: number[];
      }>;
      copilot_settings: ReadOnly<{
        organisation_id: string;
        ai_enabled: boolean;
        decided_by: string | null;
        decided_at: string;
      }>;
      copilot_requests: ReadOnly<
        CopilotRequest,
        [References<"copilot_requests_user_id_fkey", "user_id", "profiles">]
      >;
      copilot_messages: ReadOnly<
        {
          id: number;
          request_id: string;
          author: "you" | "copilot";
          sealed: string;
          created_at: string;
        },
        [References<"copilot_messages_request_id_fkey", "request_id", "copilot_requests">]
      >;
      copilot_actions: ReadOnly<
        CopilotAction,
        [
          References<"copilot_actions_request_id_fkey", "request_id", "copilot_requests">,
          References<"copilot_actions_user_id_fkey", "user_id", "profiles">,
          References<"copilot_actions_run_id_fkey", "run_id", "payroll_runs">,
        ]
      >;
      payroll_holidays: ReadOnly<{ organisation_id: string; day: string; name: string }>;
      payroll_plans: ReadOnly<
        PayrollPlan,
        [References<"payroll_plans_owner_id_fkey", "owner_id", "profiles">]
      >;
      payroll_plan_members: ReadOnly<
        { plan_id: string; worker_id: string; set_at: string },
        [
          References<"payroll_plan_members_plan_id_fkey", "plan_id", "payroll_plans">,
          References<"payroll_plan_members_worker_id_fkey", "worker_id", "workers">,
        ]
      >;
      payroll_runs: ReadOnly<
        PayrollRun,
        [References<"payroll_runs_plan_id_fkey", "plan_id", "payroll_plans">]
      >;
      payroll_run_items: ReadOnly<
        {
          id: string;
          run_id: string;
          worker_id: string | null;
          person: string;
          set_at: string;
          note: string | null;
          excluded_reason: string | null;
          excluded_by: string | null;
          import_id: string | null;
        },
        [
          References<"payroll_run_items_run_id_fkey", "run_id", "payroll_runs">,
          References<"payroll_run_items_worker_id_fkey", "worker_id", "workers">,
        ]
      >;
      payroll_imports: ReadOnly<
        {
          id: string;
          run_id: string;
          file_name: string;
          file_hash: string;
          rows_read: number;
          rows_used: number;
          imported_by: string | null;
          created_at: string;
        },
        [References<"payroll_imports_run_id_fkey", "run_id", "payroll_runs">]
      >;
      payroll_batches: ReadOnly<
        {
          id: string;
          run_id: string;
          number: number;
          request_id: string;
          created_by: string | null;
          created_at: string;
        },
        [
          References<"payroll_batches_run_id_fkey", "run_id", "payroll_runs">,
          OneToOne<"payroll_batches_request_id_fkey", "request_id", "payment_requests">,
        ]
      >;
      payroll_batch_items: ReadOnly<
        { payment_item_id: string; batch_id: string; run_item_id: string },
        [
          OneToOne<"payroll_batch_items_payment_item_id_fkey", "payment_item_id", "payment_items">,
          References<"payroll_batch_items_batch_id_fkey", "batch_id", "payroll_batches">,
          References<"payroll_batch_items_run_item_id_fkey", "run_item_id", "payroll_run_items">,
        ]
      >;
      payroll_run_events: ReadOnly<
        {
          id: number;
          run_id: string;
          from_status: RunStatus | null;
          to_status: RunStatus;
          submitted: boolean;
          actor_id: string | null;
          created_at: string;
        },
        [
          References<"payroll_run_events_run_id_fkey", "run_id", "payroll_runs">,
          References<"payroll_run_events_actor_id_fkey", "actor_id", "profiles">,
        ]
      >;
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
      set_copilot_ai: {
        Args: { target_organisation: string; enabled: boolean };
        Returns: undefined;
      };
      start_copilot_request: {
        Args: {
          target_organisation: string;
          conversation: string;
          by_model: boolean;
          ai_provider?: string;
          ai_model?: string;
        };
        Returns: string;
      };
      finish_copilot_request: {
        Args: {
          target_request: string;
          outcome: "answered" | "failed" | "stopped";
          why?: string;
          tokens_in?: number;
          tokens_out?: number;
          question?: string;
          answer?: string;
        };
        Returns: undefined;
      };
      record_copilot_action: {
        Args: {
          target_request: string;
          tool_name: string;
          result: "done" | "refused" | "failed" | "proposed";
          about?: Record<string, string | number>;
          draft?: string;
        };
        Returns: string;
      };
      claim_copilot_proposal: { Args: { target_action: string }; Returns: string };
      settle_copilot_proposal: {
        Args: {
          target_action: string;
          result: "confirmed" | "discarded" | "proposed";
          saved_run?: string;
          saved_announcement?: string;
          saved_note?: boolean;
        };
        Returns: undefined;
      };
      clear_copilot_messages: { Args: { target_organisation: string }; Returns: undefined };
      save_payroll_calendar: {
        Args: {
          target_organisation: string;
          zone: string;
          days: number[];
          holidays: { day: string; name: string }[];
        };
        Returns: undefined;
      };
      save_payroll_plan: {
        Args: {
          target_organisation: string;
          target_plan: string | null;
          plan_name: string;
          plan_owner: string;
          rule: RuleColumns;
          approvals: number;
          someone_else_approves: boolean;
          members: { worker: string; sealed: string | null }[];
        };
        Returns: string;
      };
      set_payroll_plan_status: {
        Args: { target_plan: string; new_status: PlanStatus };
        Returns: undefined;
      };
      prepare_next_cycle: { Args: { target_plan: string }; Returns: string };
      create_payroll_run: {
        Args: {
          target_organisation: string;
          key: string;
          run_kind: RunKind;
          run_name: string;
          due: string;
          corrected?: string;
        };
        Returns: string;
      };
      save_payroll_run: {
        Args: {
          target_run: string;
          seen_version: number;
          run_name: string;
          due: string;
          items: {
            worker: string;
            sealed: string | null;
            note: string | null;
            excluded: string | null;
            imported?: boolean;
          }[];
          source?: { file_name: string; file_hash: string; rows_read: number; rows_used: number };
        };
        Returns: number;
      };
      submit_payroll_run: {
        Args: {
          target_run: string;
          seen_version: number;
          payment_hash: string;
          payment_salt: string;
          items: { item: string; recipient: string; address: string; amount: string }[];
        };
        Returns: string;
      };
      withdraw_payroll_run: { Args: { target_run: string }; Returns: undefined };
      cancel_payroll_run: { Args: { target_run: string; reason: string }; Returns: undefined };
      hold_payroll_run: { Args: { target_run: string; held: boolean }; Returns: undefined };
      leave_out_unpaid: { Args: { target_item: string; reason: string }; Returns: undefined };
      open_payroll_run: {
        Args: { target_run: string };
        Returns: { item_id: string; sealed: string }[];
      };
      open_payroll_plan: {
        Args: { target_plan: string };
        Returns: { worker_id: string; sealed: string }[];
      };
      payroll_run_flags: {
        Args: { target_run: string };
        Returns: { item_id: string; flag: "pay_changed" | "paid_twice" }[];
      };
      upcoming_pay_dates: {
        Args: { target_organisation: string; how_many?: number };
        Returns: {
          plan_id: string;
          cycle_date: string;
          pay_date: string;
          cutoff_date: string;
          run_at: string;
        }[];
      };
      payroll_scheduler_last_ran: { Args: Record<never, never>; Returns: string | null };
      my_paydays: {
        Args: Record<never, never>;
        Returns: {
          organisation_id: string;
          id: string | null;
          /** Their own line of a prepared run. Null while it is only a date in a plan. */
          item_id: string | null;
          name: string;
          kind: RunKind;
          pay_date: string;
          stage: PaydayStage;
          frequency: Frequency | null;
          asset: string;
          today: string;
          time_zone: string;
        }[];
      };
      post_announcement: {
        Args: {
          target_organisation: string;
          heading: string;
          message: string;
          meant_for?: Audience;
          also_by_email?: boolean;
        };
        Returns: string;
      };
      announcement_reach: {
        Args: { target_organisation: string };
        Returns: { audience: Audience; people: number; by_email: number }[];
      };
      upcoming_reminders: {
        Args: { target_organisation: string };
        Returns: {
          run_id: string;
          run_name: string;
          pay_date: string;
          reminded_at: string | null;
          goes_out: string;
          people: number;
          by_email: number;
        }[];
      };
      remind_of_payday: { Args: { target_run: string }; Returns: undefined };
      email_invitation: {
        Args: { target_invitation: string; to_address?: string };
        Returns: string;
      };
      mail_progress: {
        Args: { target_organisation: string; event: "invitation" | "announcement.posted" };
        Returns: {
          subject_id: string;
          sent: number;
          waiting: number;
          failed: number;
          last_at: string;
        }[];
      };
      begin_mail_connection: {
        Args: { target_organisation: string; given_state_hash: string; sealed_secrets: string };
        Returns: undefined;
      };
      take_mail_attempt: {
        Args: { given_state_hash: string };
        Returns: { organisation_id: string; sealed: string }[];
      };
      /** Answers with a key to hand back to Google, if one is no longer needed. */
      save_mail_connection: {
        Args: {
          target_user: string;
          target_organisation: string;
          account_address: string;
          account_subject: string;
          refresh_token: string;
          access_token: string;
          access_expires: string;
          site: string;
        };
        Returns: string | null;
      };
      end_mail_connection: {
        Args: { target_user: string; target_organisation: string };
        Returns: string | null;
      };
      open_mail_connection: {
        Args: { target_organisation: string };
        Returns: {
          address: string;
          sealed_refresh: string;
          sealed_access: string | null;
          access_until: string | null;
        }[];
      };
      keep_mail_access: {
        Args: {
          target_organisation: string;
          given_refresh: string;
          access_token: string;
          access_expires: string;
        };
        Returns: undefined;
      };
      break_mail_connection: {
        Args: { target_organisation: string; given_refresh: string; reason: MailBreak };
        Returns: undefined;
      };
      pause_mail: { Args: { target_organisation: string; until: string }; Returns: undefined };
      mail_status: {
        Args: { target_organisation: string };
        Returns: {
          state: "none" | "connected" | "broken";
          /** For owners and admins, like who connected it. */
          address: string | null;
          because: MailBreak | null;
          connected_by: string | null;
          connected_at: string | null;
          checked_at: string | null;
          paused_until: string | null;
          may_send: boolean;
          waiting: number;
          sent_today: number;
        }[];
      };
      my_mailbox: { Args: Record<never, never>; Returns: string | null };
      change_mail_rules: {
        Args: {
          target_organisation: string;
          senders: MailSettings["email_senders"];
          days: number;
          note: string;
        };
        Returns: undefined;
      };
      send_test_mail: { Args: { target_organisation: string }; Returns: string };
      retry_mail: { Args: { target_message: string }; Returns: undefined };
      begin_address_check: {
        Args: { new_address: string; given_token_hash: string; sealed_token: string };
        Returns: string;
      };
      take_address_check: {
        Args: { given_token_hash: string };
        Returns: { user_id: string; address: string }[];
      };
      claim_mail: {
        Args: { how_many: number };
        Returns: { message_id: string; organisation_id: string }[];
      };
      start_mail: { Args: { target_message: string }; Returns: LetterFacts | null };
      finish_mail: {
        Args: {
          target_message: string;
          result: "sent" | "retry" | "failed" | "unclear";
          error?: string;
          accepted_as?: string;
          wait_seconds?: number;
        };
        Returns: MailState | null;
      };
      release_mail: { Args: { target_message: string }; Returns: undefined };
      claim_mail_checks: { Args: { how_many: number }; Returns: string[] };
      accept_mail_ticket: { Args: { given_ticket: string }; Returns: undefined };
      remove_announcement: { Args: { target_announcement: string }; Returns: undefined };
      my_payment_sender: { Args: { target_transfer: string }; Returns: string | null };
      my_pay_record: {
        Args: { target_transfer: string } | { target_run_item: string };
        Returns: {
          worker_id: string | null;
          amount: number;
          sealed: string | null;
          note: string | null;
        }[];
      };
      my_payslips: {
        Args: Record<never, never>;
        Returns: (PayslipFacts & { id: string; organisation_id: string })[];
      };
      my_payslip: {
        Args: { target_payslip: string };
        Returns: (PayslipFacts & {
          id: string;
          organisation_id: string;
          worker_id: string;
          organisation_name: string;
          person: string;
          classification: Classification;
          job_title: string | null;
          department: string | null;
          staff_number: string | null;
          asset: string;
          sealed: string;
          note: string | null;
          amount: number;
          tx_hash: string;
          block_number: number;
          recipient_address: string;
          confirmed_at: string;
        })[];
      };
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
          status: Exclude<TransferStatus, "sending" | "released">;
          state: ReceivedState;
          kind: RunKind | "single";
          pay_date: string | null;
          recipient_address: string;
          tx_hash: string;
          encrypted_amount: string | null;
          block_number: number | null;
          started_at: string;
          confirmed_at: string | null;
          payslip_id: string | null;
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
          setting: string;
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
          at_block: number;
          /** Where the database finds this site when it wants a transaction looked up. */
          site: string;
        };
        Returns: string;
      };
      payment_readiness: {
        Args: { target_user: string; target_request: string };
        Returns: {
          signer: boolean;
          authorised: boolean;
          in_time: boolean;
          approved: boolean;
          treasury: boolean;
          held: boolean;
          changed: string[];
        };
      };
      mark_transfer: {
        Args: { target_user: string; target_transfer: string; reached: "encrypting" | "signing" };
        Returns: undefined;
      };
      note_look: {
        Args: {
          target_transfer: string;
          seen?: Seen;
          blocks?: number;
          nonce?: number;
          searched?: number;
        };
        Returns: undefined;
      };
      earlier_attempts: { Args: { target_item: string }; Returns: TransferFacts[] };
      claim_reconciliation: {
        Args: { given_ticket: string; how_many: number };
        Returns: TransferFacts[];
      };
      reconciler_state: {
        Args: Record<never, never>;
        Returns: { asked_at: string | null; answered_at: string | null }[];
      };
      record_transfer: {
        /** Without a user, the server acts on what it found on chain by itself. */
        Args: {
          target_user: string | null;
          target_transfer: string;
          transaction_hash: string;
          /** Found by reading blocks, rather than reported by whoever sent it. */
          seen_in_block?: boolean;
        };
        Returns: undefined;
      };
      release_transfer: {
        Args: {
          target_user: string | null;
          target_transfer: string;
          because: TransferEnd;
          /** A code, never a message. */
          what_happened?: string;
        };
        Returns: undefined;
      };
      settle_transfer: {
        Args: {
          target_user: string | null;
          target_transfer: string;
          transaction_hash: string;
          /** Left out when the transaction was reverted. */
          proof?: {
            encrypted_amount: string;
            log_index: number;
            block_number: number;
            confirmed_at: string;
          };
          cost?: { sent_by: string; gas_used: number; gas_price: number };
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
