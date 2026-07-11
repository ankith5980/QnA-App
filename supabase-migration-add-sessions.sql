-- ============================================
-- Migration: Add Sessions Table
-- Run this in your Supabase SQL Editor
-- (Only run this if you already have the questions table)
-- ============================================

-- 1. Create sessions table
CREATE TABLE IF NOT EXISTS sessions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  session_code TEXT UNIQUE NOT NULL,
  title TEXT DEFAULT 'Untitled Session' NOT NULL,
  status TEXT DEFAULT 'active' NOT NULL CHECK (status IN ('active', 'ended')),
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  ended_at TIMESTAMPTZ,
  question_count INTEGER DEFAULT 0 NOT NULL
);

-- 2. Indexes
CREATE INDEX IF NOT EXISTS idx_sessions_code ON sessions(session_code);
CREATE INDEX IF NOT EXISTS idx_sessions_status ON sessions(status);

-- 3. Enable RLS
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;

-- 4. RLS Policies
CREATE POLICY "Allow anonymous inserts" ON sessions
  FOR INSERT WITH CHECK (true);

CREATE POLICY "Allow anonymous reads" ON sessions
  FOR SELECT USING (true);

CREATE POLICY "Allow anonymous updates" ON sessions
  FOR UPDATE USING (true);

-- 5. Enable Realtime
ALTER PUBLICATION supabase_realtime ADD TABLE sessions;

-- 6. Trigger to auto-increment question_count
CREATE OR REPLACE FUNCTION increment_session_question_count()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE sessions
  SET question_count = question_count + 1
  WHERE session_code = NEW.session_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_increment_question_count
  AFTER INSERT ON questions
  FOR EACH ROW
  EXECUTE FUNCTION increment_session_question_count();
