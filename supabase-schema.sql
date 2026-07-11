-- ============================================
-- Supabase SQL Schema for Q&A App
-- Run this in your Supabase SQL Editor
-- ============================================

-- ============================================
-- 1. Sessions Table
-- ============================================

-- Create sessions table
CREATE TABLE sessions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  session_code TEXT UNIQUE NOT NULL,
  title TEXT DEFAULT 'Untitled Session' NOT NULL,
  status TEXT DEFAULT 'active' NOT NULL CHECK (status IN ('active', 'ended')),
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  ended_at TIMESTAMPTZ,
  question_count INTEGER DEFAULT 0 NOT NULL
);

-- Indexes for fast lookups
CREATE INDEX idx_sessions_code ON sessions(session_code);
CREATE INDEX idx_sessions_status ON sessions(status);

-- Enable Row Level Security
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;

-- RLS Policies (anonymous access — same pattern as questions)
CREATE POLICY "Allow anonymous inserts" ON sessions
  FOR INSERT WITH CHECK (true);

CREATE POLICY "Allow anonymous reads" ON sessions
  FOR SELECT USING (true);

CREATE POLICY "Allow anonymous updates" ON sessions
  FOR UPDATE USING (true);

-- Enable Realtime for sessions
ALTER PUBLICATION supabase_realtime ADD TABLE sessions;


-- ============================================
-- 2. Questions Table
-- ============================================

-- Create enum type for question status
CREATE TYPE question_status AS ENUM ('pending', 'approved', 'rejected', 'answered');

-- Create questions table
CREATE TABLE questions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  session_id TEXT NOT NULL,
  text TEXT NOT NULL,
  status question_status DEFAULT 'pending' NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- Index for fast session-based queries
CREATE INDEX idx_questions_session_id ON questions(session_id);
CREATE INDEX idx_questions_session_status ON questions(session_id, status);

-- Enable Row Level Security
ALTER TABLE questions ENABLE ROW LEVEL SECURITY;

-- Allow anonymous inserts (audience submits via API)
CREATE POLICY "Allow anonymous inserts" ON questions
  FOR INSERT WITH CHECK (true);

-- Allow anonymous reads (presenter dashboard reads)
CREATE POLICY "Allow anonymous reads" ON questions
  FOR SELECT USING (true);

-- Allow anonymous updates (presenter marks questions as answered)
CREATE POLICY "Allow anonymous updates" ON questions
  FOR UPDATE USING (true);

-- Enable Realtime for the questions table
ALTER PUBLICATION supabase_realtime ADD TABLE questions;


-- ============================================
-- 3. Trigger: Auto-increment session question_count
-- ============================================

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
