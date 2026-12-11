-- Sign in with Apple, and Microsoft when its env is set (#897).
ALTER TABLE "user_identities" DROP CONSTRAINT "user_identities_provider_known";--> statement-breakpoint
ALTER TABLE "user_identities" ADD CONSTRAINT "user_identities_provider_known" CHECK ("user_identities"."provider" in ('google', 'apple', 'microsoft'));
