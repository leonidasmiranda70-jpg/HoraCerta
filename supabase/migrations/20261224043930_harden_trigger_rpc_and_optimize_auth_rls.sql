-- Remove API execution privileges from an internal trigger function.
-- Existing triggers continue to invoke it; clients do not need RPC access.
REVOKE ALL ON FUNCTION public.enforce_active_subscription_for_operations() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enforce_active_subscription_for_operations() TO service_role;

-- Evaluate auth.uid() once per statement instead of once per row.
DROP POLICY IF EXISTS "owners read subscription" ON public.subscriptions;
CREATE POLICY "owners read subscription" ON public.subscriptions
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.businesses b
    WHERE b.id = subscriptions.business_id
      AND b.owner_id = (SELECT auth.uid())
  )
);

DROP POLICY IF EXISTS "users insert own profile" ON public.users;
CREATE POLICY "users insert own profile" ON public.users
FOR INSERT TO authenticated
WITH CHECK (id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "users read own profile" ON public.users;
CREATE POLICY "users read own profile" ON public.users
FOR SELECT TO authenticated
USING (id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "users update own profile" ON public.users;
CREATE POLICY "users update own profile" ON public.users
FOR UPDATE TO authenticated
USING (id = (SELECT auth.uid()))
WITH CHECK (id = (SELECT auth.uid()));
