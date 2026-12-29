-- #1693, a link to share: an invitation made from a first name only, with no
-- user until its guest gives their email. Forward only: nothing is rewritten,
-- every invitation of before has a user and no first name.
ALTER TABLE "invitations" ALTER COLUMN "user_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "invitations" ADD COLUMN "first_name" varchar(255);--> statement-breakpoint
ALTER TABLE "invitations" ADD COLUMN "tester" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_user_or_first_name" CHECK ("invitations"."user_id" is not null or "invitations"."first_name" is not null);--> statement-breakpoint
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_first_name_not_blank" CHECK (btrim("invitations"."first_name") <> '');--> statement-breakpoint
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_used_by_someone" CHECK ("invitations"."used_at" is null or "invitations"."user_id" is not null);--> statement-breakpoint
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_tester_of_a_shared_link" CHECK (not "invitations"."tester" or "invitations"."first_name" is not null);--> statement-breakpoint
-- An invitation keeps its user once it has one, and stays what it was made:
-- emailed, or a link to share.
CREATE FUNCTION invitations_keep_their_user() RETURNS trigger
  LANGUAGE plpgsql AS $$
  BEGIN
    IF OLD.user_id IS NOT NULL AND NEW.user_id IS DISTINCT FROM OLD.user_id THEN
      RAISE EXCEPTION 'an invitation keeps its user'
        USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.first_name IS DISTINCT FROM OLD.first_name THEN
      RAISE EXCEPTION 'an invitation stays emailed or shared'
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END
$$;--> statement-breakpoint
CREATE TRIGGER "invitations_keep_their_user" BEFORE UPDATE ON "invitations"
  FOR EACH ROW EXECUTE FUNCTION invitations_keep_their_user();--> statement-breakpoint
-- A shared link proves no address: the account it makes starts unverified,
-- and only the emailed link of `email_verification_tokens` changes that.
CREATE FUNCTION users_shared_link_unverified() RETURNS trigger
  LANGUAGE plpgsql AS $$
  BEGIN
    IF NEW.email_verified_at IS NOT NULL
       AND EXISTS (SELECT 1 FROM invitations
                   WHERE user_id = NEW.id AND first_name IS NOT NULL) THEN
      RAISE EXCEPTION 'a shared link does not verify an address'
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END
$$;--> statement-breakpoint
CREATE TRIGGER "users_shared_link_unverified" BEFORE UPDATE ON "users"
  FOR EACH ROW WHEN (OLD."status" = 'invited')
  EXECUTE FUNCTION users_shared_link_unverified();
