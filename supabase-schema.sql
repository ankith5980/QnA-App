-- ============================================
-- Supabase SQL Schema for Q&A App
-- Run this in your Supabase SQL Editor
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
