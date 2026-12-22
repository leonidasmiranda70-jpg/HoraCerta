-- Harden RPC permissions without breaking trigger execution or public booking checks.
REVOKE EXECUTE ON FUNCTION public.create_business_subscription() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.enforce_monthly_appointment_limit() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.sync_auth_user_profile() FROM PUBLIC, anon, authenticated;

-- This helper is only needed by authenticated staff/business RLS checks.
REVOKE EXECUTE ON FUNCTION public.is_active_staff_for_business(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_active_staff_for_business(uuid) TO authenticated, service_role;

-- Loyalty redemption is an authenticated owner action, never an anonymous RPC.
REVOKE EXECUTE ON FUNCTION public.redeem_loyalty_points(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.redeem_loyalty_points(uuid, integer) TO authenticated, service_role;

-- Public booking pages must still check whether a business can receive bookings.
GRANT EXECUTE ON FUNCTION public.is_business_publicly_active(uuid) TO anon, authenticated, service_role;
