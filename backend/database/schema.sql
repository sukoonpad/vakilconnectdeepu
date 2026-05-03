-- ============================================================
-- VakilConnect Database Schema (PostgreSQL 14+)
-- ============================================================

DROP TABLE IF EXISTS disputes, chat_messages, escrow_transactions, escrow_milestones,
  cases, reviews, subscriptions, advocate_verifications, advocates, otps, users CASCADE;

-- ============ USERS ============
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(255) UNIQUE,
  phone VARCHAR(20) UNIQUE,
  full_name VARCHAR(255),
  role VARCHAR(20) DEFAULT 'client' CHECK (role IN ('client','advocate','admin')),
  password_hash TEXT,
  kyc_verified BOOLEAN DEFAULT FALSE,
  profile_image TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_phone ON users(phone);

-- ============ OTPs ============
CREATE TABLE otps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  identifier VARCHAR(255) NOT NULL,
  otp_code VARCHAR(6) NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  verified BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_otps_identifier ON otps(identifier);

-- ============ ADVOCATES ============
CREATE TABLE advocates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  bar_council_id VARCHAR(100) UNIQUE NOT NULL,
  specializations TEXT[] NOT NULL,
  city VARCHAR(100) NOT NULL,
  state VARCHAR(100),
  experience_years INT NOT NULL,
  languages TEXT[],
  bio TEXT,
  starting_fee NUMERIC(10,2) NOT NULL,
  rating NUMERIC(3,2) DEFAULT 0,
  total_reviews INT DEFAULT 0,
  total_cases INT DEFAULT 0,
  verified BOOLEAN DEFAULT FALSE,
  verification_status VARCHAR(20) DEFAULT 'pending' CHECK (verification_status IN ('pending','approved','rejected')),
  subscription_plan VARCHAR(20) DEFAULT 'free' CHECK (subscription_plan IN ('free','standard','premium','enterprise')),
  response_time_hrs INT DEFAULT 24,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_advocates_city ON advocates(city);
CREATE INDEX idx_advocates_specializations ON advocates USING GIN(specializations);
CREATE INDEX idx_advocates_verified ON advocates(verified) WHERE verified = TRUE;

-- ============ VERIFICATIONS ============
CREATE TABLE advocate_verifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  advocate_id UUID REFERENCES advocates(id) ON DELETE CASCADE,
  bar_certificate_url TEXT,
  pan_card_url TEXT,
  aadhar_url TEXT,
  submitted_at TIMESTAMPTZ DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ,
  reviewed_by UUID REFERENCES users(id),
  status VARCHAR(20) DEFAULT 'pending',
  rejection_reason TEXT
);

-- ============ CASES ============
CREATE TABLE cases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_number VARCHAR(50) UNIQUE NOT NULL,
  client_id UUID NOT NULL REFERENCES users(id),
  advocate_id UUID REFERENCES advocates(id),
  case_type VARCHAR(100) NOT NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT NOT NULL,
  city VARCHAR(100) NOT NULL,
  budget_min NUMERIC(10,2),
  budget_max NUMERIC(10,2),
  urgency VARCHAR(20) DEFAULT 'normal' CHECK (urgency IN ('normal','high','urgent')),
  status VARCHAR(30) DEFAULT 'posted' CHECK (status IN ('posted','matched','hired','in_progress','completed','cancelled','disputed')),
  total_fee NUMERIC(10,2),
  platform_fee NUMERIC(10,2),
  timeline JSONB DEFAULT '[]',
  documents TEXT[],
  next_hearing DATE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);
CREATE INDEX idx_cases_client ON cases(client_id);
CREATE INDEX idx_cases_advocate ON cases(advocate_id);
CREATE INDEX idx_cases_status ON cases(status);
CREATE INDEX idx_cases_type ON cases(case_type);

-- ============ ESCROW MILESTONES ============
CREATE TABLE escrow_milestones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  milestone_name VARCHAR(255) NOT NULL,
  amount NUMERIC(10,2) NOT NULL,
  percentage INT NOT NULL,
  sequence_order INT NOT NULL,
  status VARCHAR(20) DEFAULT 'locked' CHECK (status IN ('locked','escrow','released','refunded')),
  razorpay_order_id VARCHAR(255),
  razorpay_payment_id VARCHAR(255),
  paid_at TIMESTAMPTZ,
  released_at TIMESTAMPTZ,
  approved_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_milestones_case ON escrow_milestones(case_id);
CREATE INDEX idx_milestones_status ON escrow_milestones(status);

-- ============ ESCROW TRANSACTIONS ============
CREATE TABLE escrow_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  milestone_id UUID REFERENCES escrow_milestones(id),
  case_id UUID NOT NULL REFERENCES cases(id),
  type VARCHAR(20) NOT NULL CHECK (type IN ('deposit','release','refund','commission')),
  amount NUMERIC(10,2) NOT NULL,
  razorpay_id VARCHAR(255),
  status VARCHAR(20) DEFAULT 'success',
  metadata JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_txn_case ON escrow_transactions(case_id);
CREATE INDEX idx_txn_created ON escrow_transactions(created_at DESC);

-- ============ CHAT ============
CREATE TABLE chat_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES users(id),
  receiver_id UUID NOT NULL REFERENCES users(id),
  message TEXT NOT NULL,
  attachment_url TEXT,
  message_type VARCHAR(20) DEFAULT 'text' CHECK (message_type IN ('text','image','document','system')),
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_chat_case ON chat_messages(case_id, created_at);

-- ============ REVIEWS ============
CREATE TABLE reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID UNIQUE REFERENCES cases(id),
  client_id UUID NOT NULL REFERENCES users(id),
  advocate_id UUID NOT NULL REFERENCES advocates(id),
  rating INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  review_text TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============ DISPUTES ============
CREATE TABLE disputes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID NOT NULL REFERENCES cases(id),
  raised_by UUID NOT NULL REFERENCES users(id),
  issue_type VARCHAR(100) NOT NULL,
  description TEXT NOT NULL,
  amount_in_dispute NUMERIC(10,2),
  status VARCHAR(20) DEFAULT 'open' CHECK (status IN ('open','mediating','resolved','refunded','closed')),
  resolution TEXT,
  resolved_by UUID REFERENCES users(id),
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============ SUBSCRIPTIONS ============
CREATE TABLE subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  advocate_id UUID NOT NULL REFERENCES advocates(id),
  plan VARCHAR(20) NOT NULL CHECK (plan IN ('free','standard','premium','enterprise')),
  mrr NUMERIC(10,2) NOT NULL,
  billing_cycle VARCHAR(20) DEFAULT 'monthly',
  status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active','due','cancelled','past_due')),
  razorpay_subscription_id VARCHAR(255),
  next_billing_date DATE,
  started_at TIMESTAMPTZ DEFAULT NOW(),
  cancelled_at TIMESTAMPTZ
);

-- ============ TRIGGERS ============
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_users_updated BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_advocates_updated BEFORE UPDATE ON advocates
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_cases_updated BEFORE UPDATE ON cases
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- Auto-update advocate rating when review is added
CREATE OR REPLACE FUNCTION update_advocate_rating()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE advocates SET
    rating = (SELECT AVG(rating)::numeric(3,2) FROM reviews WHERE advocate_id = NEW.advocate_id),
    total_reviews = (SELECT COUNT(*) FROM reviews WHERE advocate_id = NEW.advocate_id)
  WHERE id = NEW.advocate_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_update_rating AFTER INSERT OR UPDATE ON reviews
  FOR EACH ROW EXECUTE FUNCTION update_advocate_rating();

-- Generate case number automatically
CREATE OR REPLACE FUNCTION generate_case_number()
RETURNS TRIGGER AS $$
BEGIN
  NEW.case_number = 'VC-' || TO_CHAR(NOW(), 'YYYY') || '-' ||
    LPAD((SELECT COALESCE(MAX(SUBSTRING(case_number FROM 9)::INT), 0) + 1
          FROM cases WHERE case_number LIKE 'VC-' || TO_CHAR(NOW(),'YYYY') || '-%')::TEXT, 5, '0');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_case_number BEFORE INSERT ON cases
  FOR EACH ROW WHEN (NEW.case_number IS NULL)
  EXECUTE FUNCTION generate_case_number();
