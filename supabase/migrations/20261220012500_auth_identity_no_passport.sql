ALTER TABLE public."User"
  ADD COLUMN "supabaseAuthId" TEXT,
  ALTER COLUMN "phone" DROP NOT NULL,
  ALTER COLUMN "passportEncrypted" DROP NOT NULL,
  ALTER COLUMN "passportHash" DROP NOT NULL;

CREATE UNIQUE INDEX "User_supabaseAuthId_key"
  ON public."User"("supabaseAuthId");

ALTER TABLE public."OtpChallenge"
  ALTER COLUMN "passportHash" DROP NOT NULL;
