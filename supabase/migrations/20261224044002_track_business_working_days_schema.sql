ALTER TABLE public.businesses
  ADD COLUMN IF NOT EXISTS working_days smallint[]
  NOT NULL DEFAULT ARRAY[0,1,2,3,4,5,6]::smallint[];

ALTER TABLE public.businesses
  ALTER COLUMN working_days SET DEFAULT ARRAY[0,1,2,3,4,5,6]::smallint[];

UPDATE public.businesses
SET working_days = ARRAY[0,1,2,3,4,5,6]::smallint[]
WHERE working_days IS NULL;

ALTER TABLE public.businesses
  ALTER COLUMN working_days SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'businesses_working_days_valid'
      AND conrelid = 'public.businesses'::regclass
  ) THEN
    ALTER TABLE public.businesses
      ADD CONSTRAINT businesses_working_days_valid
      CHECK (
        working_days <@ ARRAY[0,1,2,3,4,5,6]::smallint[]
        AND cardinality(working_days) <= 7
      );
  END IF;
END
$$;
