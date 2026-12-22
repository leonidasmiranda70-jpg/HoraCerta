
-- A seven-day trial has the same feature entitlements as the Premium plan.
-- Keep the selected paid plan unchanged; only the trial's temporary access is elevated.

CREATE OR REPLACE FUNCTION public.enforce_premium_business_branding()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  v_has_access boolean := false;
BEGIN
  IF NEW.booking_brand_color IS DISTINCT FROM OLD.booking_brand_color
     OR NEW.booking_logo_url IS DISTINCT FROM OLD.booking_logo_url
     OR NEW.booking_cover_url IS DISTINCT FROM OLD.booking_cover_url
     OR NEW.reminder_enabled IS DISTINCT FROM OLD.reminder_enabled
     OR NEW.reminder_minutes IS DISTINCT FROM OLD.reminder_minutes
     OR NEW.loyalty_reward_points IS DISTINCT FROM OLD.loyalty_reward_points
     OR NEW.loyalty_reward_description IS DISTINCT FROM OLD.loyalty_reward_description THEN

    SELECT EXISTS (
      SELECT 1
      FROM public.subscriptions s
      WHERE s.business_id = NEW.id
        AND (
          (s.status = 'trial_active'
            AND s.trial_ends_at IS NOT NULL
            AND s.trial_ends_at > now())
          OR
          (s.status = 'active_paid'
            AND s.plan = 'premium'
            AND (s.current_period_end IS NULL OR s.current_period_end > now()))
        )
    ) INTO v_has_access;

    IF NOT v_has_access THEN
      RAISE EXCEPTION 'RECURSO_EXCLUSIVO_PREMIUM';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.award_premium_loyalty_points()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  v_has_access boolean := false;
  v_customer_id uuid;
  v_points integer;
  v_price integer;
BEGIN
  IF NEW.status <> 'done' OR OLD.status = 'done' THEN
    RETURN NEW;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.loyalty_transactions t
    WHERE t.appointment_id = NEW.id
  ) THEN
    RETURN NEW;
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.subscriptions s
    WHERE s.business_id = NEW.business_id
      AND (
        (s.status = 'trial_active'
          AND s.trial_ends_at IS NOT NULL
          AND s.trial_ends_at > now())
        OR
        (s.status = 'active_paid'
          AND s.plan = 'premium'
          AND (s.current_period_end IS NULL OR s.current_period_end > now()))
      )
  ) INTO v_has_access;

  IF NOT v_has_access THEN
    RETURN NEW;
  END IF;

  SELECT COALESCE(s.price_cents, 0)
    INTO v_price
  FROM public.services s
  WHERE s.id = NEW.service_id
    AND s.business_id = NEW.business_id;

  v_points := GREATEST(1, FLOOR(COALESCE(v_price, 0)::numeric / 100)::integer);

  INSERT INTO public.loyalty_customers(
    business_id, customer_phone, customer_name, points, visits, updated_at
  )
  VALUES (
    NEW.business_id, NEW.customer_phone, NEW.customer_name, v_points, 1, now()
  )
  ON CONFLICT (business_id, customer_phone)
  DO UPDATE SET
    customer_name = EXCLUDED.customer_name,
    points = public.loyalty_customers.points + EXCLUDED.points,
    visits = public.loyalty_customers.visits + 1,
    updated_at = now()
  RETURNING id INTO v_customer_id;

  INSERT INTO public.loyalty_transactions(
    business_id, customer_id, appointment_id, points, description
  )
  VALUES (
    NEW.business_id, v_customer_id, NEW.id, v_points,
    'Pontos por atendimento concluído'
  )
  ON CONFLICT (appointment_id) DO NOTHING;

  RETURN NEW;
END;
$function$;
