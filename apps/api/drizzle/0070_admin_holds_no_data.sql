-- #704: the admin account manages the users only. It holds no private row:
-- no account, transaction, category or anything a `<table>_owner` policy
-- guards. The owner's money lives on a personal account, like a friend's.

-- Whether `uid` holds a row in any private table (every table with an
-- `<table>_owner` policy, so a new one is covered without a change here).
-- Read as that user, so row-level security lets the rows be seen whatever
-- the role; the transaction's own `app.user_id` is put back afterwards.
CREATE FUNCTION user_holds_private_rows(uid uuid) RETURNS boolean
  LANGUAGE plpgsql AS $$
  DECLARE
    previous text := current_setting('app.user_id', true);
    private_table text;
    found boolean := false;
  BEGIN
    PERFORM set_config('app.user_id', uid::text, true);
    FOR private_table IN
      SELECT tablename FROM pg_policies
       WHERE schemaname = 'public' AND policyname = tablename || '_owner'
    LOOP
      EXECUTE format(
        'SELECT EXISTS (SELECT 1 FROM %I WHERE user_id = $1)', private_table
      ) INTO found USING uid;
      EXIT WHEN found;
    END LOOP;
    PERFORM set_config('app.user_id', coalesce(previous, ''), true);
    RETURN found;
  END
$$;--> statement-breakpoint
-- A private row never belongs to an admin, whatever the write path.
CREATE FUNCTION private_rows_not_for_admins() RETURNS trigger
  LANGUAGE plpgsql AS $$
  BEGIN
    IF EXISTS (
      SELECT 1 FROM added JOIN users ON users.id = added.user_id
       WHERE users.role = 'admin'
    ) THEN
      RAISE EXCEPTION 'an admin account holds no private data'
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN NULL;
  END
$$;--> statement-breakpoint
-- On every private table: once per statement, so an import pays one lookup.
DO $$
  DECLARE private_table text;
  BEGIN
    FOR private_table IN
      SELECT tablename FROM pg_policies
       WHERE schemaname = 'public' AND policyname = tablename || '_owner'
    LOOP
      EXECUTE format(
        'CREATE TRIGGER %I AFTER INSERT ON %I REFERENCING NEW TABLE AS added '
        'FOR EACH STATEMENT EXECUTE FUNCTION private_rows_not_for_admins()',
        private_table || '_not_for_admins', private_table
      );
    END LOOP;
  END
$$;--> statement-breakpoint
-- An account that holds data never becomes an admin.
CREATE FUNCTION users_admin_holds_no_data() RETURNS trigger
  LANGUAGE plpgsql AS $$
  BEGIN
    IF user_holds_private_rows(NEW.id) THEN
      RAISE EXCEPTION 'an admin account holds no private data'
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END
$$;--> statement-breakpoint
CREATE TRIGGER "users_admin_holds_no_data" BEFORE UPDATE OF "role" ON "users"
  FOR EACH ROW WHEN (NEW.role = 'admin' AND OLD.role <> 'admin')
  EXECUTE FUNCTION users_admin_holds_no_data();--> statement-breakpoint
-- Existing rows: an admin that holds data (the owner, until now admin and
-- personal account at once) is split in two. Its account keeps everything
-- and becomes a regular user; a new admin account takes the plus address
-- `…+admin@…` (same mailbox) and the same password, and holds nothing. The
-- owner wrote the testers' notice: his personal account doesn't show it.
DO $$
  DECLARE
    owner record;
    admin_email text;
  BEGIN
    FOR owner IN
      SELECT * FROM users WHERE role = 'admin' ORDER BY created_at, id
    LOOP
      CONTINUE WHEN NOT user_holds_private_rows(owner.id);
      admin_email := regexp_replace(owner.email, '@([^@]*)$', '+admin@\1');
      IF EXISTS (SELECT 1 FROM users WHERE lower(email) = lower(admin_email)) THEN
        RAISE EXCEPTION 'the address of the separate admin account is taken'
          USING ERRCODE = 'unique_violation';
      END IF;
      INSERT INTO users (email, name, password_hash, theme, email_verified_at, role, status)
        VALUES (admin_email, owner.name, owner.password_hash, owner.theme,
                owner.email_verified_at, 'admin', 'active');
      UPDATE users
         SET role = 'user',
             privacy_notice_seen_at = coalesce(privacy_notice_seen_at, now())
       WHERE id = owner.id;
    END LOOP;
  END
$$;
