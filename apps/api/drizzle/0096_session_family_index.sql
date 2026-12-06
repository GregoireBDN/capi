-- #829: JwtGuard reads, on every request, whether the session (refresh-token
-- family) of an access JWT has ended. No change to existing rows.
CREATE INDEX "refresh_tokens_family_id_idx" ON "refresh_tokens" USING btree ("family_id");
