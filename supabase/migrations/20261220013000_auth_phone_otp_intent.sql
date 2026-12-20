ALTER TABLE public."OtpChallenge"
  ADD COLUMN "intent" TEXT NOT NULL DEFAULT 'register';
