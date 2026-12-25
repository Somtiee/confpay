/**
 * Mirrors supabase/migrations. Regenerate after a migration:
 * supabase gen types --lang=typescript --linked > src/server/supabase/database.types.ts
 */
export type MemberRole = "owner" | "admin" | "finance" | "employee";

type Timestamps = { created_at: string; updated_at: string };

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: { id: string; full_name: string } & Timestamps;
        Insert: never;
        Update: { full_name?: string };
        Relationships: [];
      };
      organisations: {
        Row: { id: string; name: string } & Timestamps;
        Insert: never;
        Update: { name?: string };
        Relationships: [];
      };
      organisation_members: {
        Row: { organisation_id: string; user_id: string; role: MemberRole; created_at: string };
        Insert: never;
        Update: never;
        Relationships: [
          {
            foreignKeyName: "organisation_members_organisation_id_fkey";
            columns: ["organisation_id"];
            isOneToOne: false;
            referencedRelation: "organisations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "organisation_members_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: Record<never, never>;
    Functions: {
      create_organisation: { Args: { organisation_name: string }; Returns: string };
    };
    Enums: { member_role: MemberRole };
    CompositeTypes: Record<never, never>;
  };
};
