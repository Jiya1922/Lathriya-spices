-- ============================================================================
-- LATHRIYA SPICES - SUPABASE ROW LEVEL SECURITY (RLS) HARDENING SCRIPT
-- ============================================================================
-- Run this script in the Supabase SQL Editor (Dashboard -> SQL Editor).
--
-- Purpose:
--   Django connects to Supabase PostgreSQL server-side using the privileged
--   connection string (DATABASE_URL). However, Supabase automatically exposes
--   all tables in the `public` schema over PostgREST (anon / authenticated).
--   Enabling RLS on every table without permissive `anon` policies ensures
--   that no PII, orders, payments, carts, OAuth tokens, or sessions can be
--   read or modified via the public Supabase Data API.
-- ============================================================================

-- 1. Enable Row Level Security on all application & Django tables in `public`
DO $$
DECLARE
    tbl RECORD;
BEGIN
    FOR tbl IN
        SELECT tablename
        FROM pg_tables
        WHERE schemaname = 'public'
    LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl.tablename);
    END LOOP;
END $$;

-- 2. Revoke all direct PostgREST privileges from `anon` and `authenticated`
--    on sensitive tables (Auth, Sessions, Orders, Payments, Cart, Profiles, Contact)
REVOKE ALL ON TABLE
    public.auth_user,
    public.auth_group,
    public.auth_permission,
    public.auth_user_groups,
    public.auth_user_user_permissions,
    public.auth_group_permissions,
    public.django_session,
    public.django_admin_log,
    public.django_content_type,
    public.django_migrations,
    public.django_site,
    public.spices_order,
    public.spices_orderitem,
    public.spices_payment,
    public.spices_cartitem,
    public.spices_userprofile,
    public.spices_contactmessage,
    public.spices_review
FROM anon, authenticated;

-- Also lock down django-allauth tables if present
DO $$
DECLARE
    t TEXT;
BEGIN
    FOREACH t IN ARRAY ARRAY[
        'account_emailaddress',
        'account_emailconfirmation',
        'socialaccount_socialaccount',
        'socialaccount_socialapp',
        'socialaccount_socialapp_sites',
        'socialaccount_socialtoken'
    ]
    LOOP
        IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = t) THEN
            EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon, authenticated;', t);
        END IF;
    END LOOP;
END $$;

-- 3. Explicit deny-all policies for `anon` on private tables (defense in depth)
DO $$
DECLARE
    t TEXT;
BEGIN
    FOREACH t IN ARRAY ARRAY[
        'auth_user',
        'django_session',
        'spices_order',
        'spices_orderitem',
        'spices_payment',
        'spices_cartitem',
        'spices_userprofile',
        'spices_contactmessage'
    ]
    LOOP
        IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = t) THEN
            EXECUTE format('DROP POLICY IF EXISTS "deny_anon_all" ON public.%I;', t);
            EXECUTE format('CREATE POLICY "deny_anon_all" ON public.%I FOR ALL TO anon USING (false) WITH CHECK (false);', t);
        END IF;
    END LOOP;
END $$;

-- 4. Public read-only catalog policies (optional if PostgREST is queried by anon)
DROP POLICY IF EXISTS "public_read_categories" ON public.spices_category;
CREATE POLICY "public_read_categories"
    ON public.spices_category FOR SELECT
    TO anon, authenticated
    USING (true);

DROP POLICY IF EXISTS "public_read_products" ON public.spices_product;
CREATE POLICY "public_read_products"
    ON public.spices_product FOR SELECT
    TO anon, authenticated
    USING (true);

DROP POLICY IF EXISTS "public_read_variants" ON public.spices_productvariant;
CREATE POLICY "public_read_variants"
    ON public.spices_productvariant FOR SELECT
    TO anon, authenticated
    USING (true);
