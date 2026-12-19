-- The owner's mark for a recurring item (#1217): `brand:<slug>`, `icon:<name>`
-- or `monogram`; null (every existing row) is automatic: the logo matched from
-- the name, else the initial. Under the user's key like the name, so its
-- format is checked by the API (`recurring/item-icon.ts`), not here.
ALTER TABLE "recurring_items" ADD COLUMN "icon" text;
