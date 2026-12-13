-- #1057: the Skill version an assistant last reported on its access (date + short hash), nothing else.
ALTER TABLE "personal_access_tokens" ADD COLUMN "skill_version" varchar(18);--> statement-breakpoint
ALTER TABLE "oauth_grants" ADD COLUMN "skill_version" varchar(18);--> statement-breakpoint
ALTER TABLE "personal_access_tokens" ADD CONSTRAINT "personal_access_tokens_skill_version_format" CHECK ("personal_access_tokens"."skill_version" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}[.][0-9a-f]{7}$');--> statement-breakpoint
ALTER TABLE "oauth_grants" ADD CONSTRAINT "oauth_grants_skill_version_format" CHECK ("oauth_grants"."skill_version" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}[.][0-9a-f]{7}$');