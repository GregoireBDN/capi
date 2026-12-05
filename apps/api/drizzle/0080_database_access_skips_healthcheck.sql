-- #743 fix: the db container's healthcheck (pg_isready, every 5 s) signs in,
-- so it was recorded as a direct access. It now connects with the
-- application name `capi-healthcheck` (docker-compose.prod.yml) and is not
-- recorded here; log_connections still has its lines. Anyone can set that
-- name: like `capi-migrate`, the shipped log is the reference.
CREATE OR REPLACE FUNCTION record_database_access() RETURNS void
  LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
  BEGIN
    IF session_user = 'capi_app' THEN
      RETURN;
    END IF;
    IF current_setting('application_name', true) = 'capi-healthcheck' THEN
      RETURN;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'capi_app' AND rolcanlogin) THEN
      RETURN;
    END IF;
    INSERT INTO database_accesses (kind, role)
      VALUES (database_access_kind(current_setting('application_name', true)), session_user);
    DELETE FROM database_accesses WHERE created_at < now() - interval '13 months';
  END
$$;
