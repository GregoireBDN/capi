CREATE TABLE "password_sign_in_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"email_key" varchar(64) NOT NULL,
	"attempts" integer NOT NULL,
	"last_attempt_at" timestamp with time zone NOT NULL,
	"blocked_until" timestamp with time zone,
	CONSTRAINT "password_sign_in_attempts_email_key_unique" UNIQUE("email_key"),
	CONSTRAINT "password_sign_in_attempts_counted" CHECK ("password_sign_in_attempts"."attempts" > 0),
	CONSTRAINT "password_sign_in_attempts_email_key_hashed" CHECK ("password_sign_in_attempts"."email_key" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "password_sign_in_attempts_block_after_attempt" CHECK ("password_sign_in_attempts"."blocked_until" IS NULL OR "password_sign_in_attempts"."blocked_until" > "password_sign_in_attempts"."last_attempt_at")
);
--> statement-breakpoint
CREATE INDEX "password_sign_in_attempts_last_attempt_at_idx" ON "password_sign_in_attempts" USING btree ("last_attempt_at");--> statement-breakpoint
CREATE TRIGGER "password_sign_in_attempts_set_updated_at" BEFORE UPDATE ON "password_sign_in_attempts" FOR EACH ROW EXECUTE FUNCTION set_updated_at();