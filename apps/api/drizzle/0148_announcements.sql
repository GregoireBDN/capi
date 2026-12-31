-- #1850 the messages the admin shows some users at their next opening: the
-- message, whom it names, who saw it. The instance's own rows (ADR 0009 § 1):
-- the admin writes them, whoever opens Capi is shown theirs. Closed lists,
-- dates and lengths are checked here too.
CREATE TABLE "announcement_people" (
	"announcement_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"audience" text NOT NULL,
	CONSTRAINT "announcement_people_announcement_id_user_id_pk" PRIMARY KEY("announcement_id","user_id"),
	CONSTRAINT "announcement_people_named" CHECK ("announcement_people"."audience" in ('away', 'picked'))
);
--> statement-breakpoint
CREATE TABLE "announcement_views" (
	"announcement_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"last_shown_on" date NOT NULL,
	"done_at" timestamp with time zone,
	CONSTRAINT "announcement_views_announcement_id_user_id_pk" PRIMARY KEY("announcement_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "announcements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"kind" text NOT NULL,
	"title" text,
	"body" text,
	"page" text,
	"image" text,
	"image_width" integer,
	"image_height" integer,
	"audience" text NOT NULL,
	"repeat" text NOT NULL,
	"starts_on" date NOT NULL,
	"ends_on" date NOT NULL,
	"stopped_at" timestamp with time zone,
	CONSTRAINT "announcements_id_audience_unique" UNIQUE("id","audience"),
	CONSTRAINT "announcements_kind_known" CHECK ("announcements"."kind" in ('app', 'code', 'text')),
	CONSTRAINT "announcements_audience_known" CHECK ("announcements"."audience" in ('everyone', 'testers', 'without_app', 'without_code', 'away', 'picked')),
	CONSTRAINT "announcements_repeat_known" CHECK ("announcements"."repeat" in ('once', 'daily')),
	CONSTRAINT "announcements_page_known" CHECK ("announcements"."page" in ('statements', 'budget', 'accounts', 'notifications', 'modules')),
	CONSTRAINT "announcements_words_when_written" CHECK (("announcements"."kind" = 'text') = ("announcements"."title" is not null) and ("announcements"."kind" = 'text' or ("announcements"."body" is null and "announcements"."page" is null and "announcements"."image" is null))),
	CONSTRAINT "announcements_image_with_its_sides" CHECK (num_nulls("announcements"."image", "announcements"."image_width", "announcements"."image_height") in (0, 3)),
	CONSTRAINT "announcements_image_light" CHECK ("announcements"."image" like '/9j/%' and char_length("announcements"."image") <= 409600),
	CONSTRAINT "announcements_image_sides" CHECK ("announcements"."image_width" between 32 and 1200 and "announcements"."image_height" between 32 and 1200),
	CONSTRAINT "announcements_title_short" CHECK (char_length(btrim("announcements"."title")) between 1 and 40),
	CONSTRAINT "announcements_body_short" CHECK (char_length(btrim("announcements"."body")) between 1 and 120),
	CONSTRAINT "announcements_ends_after_start" CHECK ("announcements"."ends_on" - "announcements"."starts_on" between 0 and 89)
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "app_opened_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "announcement_people" ADD CONSTRAINT "announcement_people_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "announcement_people" ADD CONSTRAINT "announcement_people_announcement_fk" FOREIGN KEY ("announcement_id","audience") REFERENCES "public"."announcements"("id","audience") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "announcement_views" ADD CONSTRAINT "announcement_views_announcement_id_announcements_id_fk" FOREIGN KEY ("announcement_id") REFERENCES "public"."announcements"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "announcement_views" ADD CONSTRAINT "announcement_views_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_app_opened_by_user" CHECK ("users"."role" = 'user' or "users"."app_opened_at" is null);--> statement-breakpoint
CREATE TRIGGER "announcements_set_updated_at" BEFORE UPDATE ON "announcements" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
-- Never for an admin account, which opens Capi Admin only (#1764).
CREATE TRIGGER "announcement_people_not_for_admins" AFTER INSERT ON "announcement_people" REFERENCING NEW TABLE AS added
  FOR EACH STATEMENT EXECUTE FUNCTION private_rows_not_for_admins();--> statement-breakpoint
CREATE TRIGGER "announcement_views_not_for_admins" AFTER INSERT ON "announcement_views" REFERENCING NEW TABLE AS added
  FOR EACH STATEMENT EXECUTE FUNCTION private_rows_not_for_admins();--> statement-breakpoint
-- Existing rows: who is known to have opened the phone app, by the devices it
-- registered or a tester's days in it. The others are known at their next
-- opening of it.
UPDATE "users" SET "app_opened_at" = known."at"
  FROM (
    SELECT "user_id", min("at") AS "at" FROM (
      SELECT "user_id", "created_at" AS "at" FROM "native_devices"
      UNION ALL
      SELECT "user_id", "day"::timestamp AT TIME ZONE 'Europe/Paris' FROM "usage_days" WHERE "platform" = 'app'
    ) AS "seen" GROUP BY "user_id"
  ) AS known
  WHERE "users"."id" = known."user_id" AND "users"."role" = 'user';
