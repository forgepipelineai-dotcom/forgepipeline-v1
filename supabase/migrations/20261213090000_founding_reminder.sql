-- Founding reminder tracking on subscriptions table
CREATE TABLE IF NOT EXISTS subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  stripe_subscription_id text UNIQUE NOT NULL,
  stripe_customer_id text NOT NULL,
  founding_reminder_sent boolean DEFAULT false,
  founding_reminder_sent_at timestamptz,
  founding_phase_end timestamptz,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='subscriptions' AND column_name='founding_reminder_sent') THEN
    ALTER TABLE subscriptions ADD COLUMN founding_reminder_sent boolean DEFAULT false;
    ALTER TABLE subscriptions ADD COLUMN founding_reminder_sent_at timestamptz;
    ALTER TABLE subscriptions ADD COLUMN founding_phase_end timestamptz;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_subscriptions_founding_reminder ON subscriptions(founding_reminder_sent, founding_phase_end) WHERE founding_reminder_sent=false;
ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;
