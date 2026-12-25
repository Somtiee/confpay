-- The full set of roles. In a file of its own: Postgres cannot use a new enum value in the
-- transaction that adds it.

alter type public.member_role rename value 'finance' to 'payroll_manager';
alter type public.member_role add value 'auditor';
alter type public.member_role add value 'contractor';
