-- #1722: one hue for each family of categories, in place of 27 colours.
--
-- Existing rows: a default category that still has the colour it was made
-- with takes its family's. One whose colour the user changed is left as it
-- is, whatever it is now. Each user's rows as that user (row-level security
-- holds for the migrate role too, unless it is a superuser).
DO $$
  DECLARE
    previous text := current_setting('app.user_id', true);
    uid uuid;
  BEGIN
    FOR uid IN SELECT "id" FROM "users" LOOP
      PERFORM set_config('app.user_id', uid::text, true);
      UPDATE "categories" AS c
      SET "color" = f."color"
      FROM (VALUES
        ('rent', '#dc2626', '#2a78d6'),
        ('energy', '#ea580c', '#2a78d6'),
        ('groceries', '#d97706', '#eb6834'),
        ('restaurants_cafes', '#ca8a04', '#eb6834'),
        ('transport', '#0891b2', '#1baf7a'),
        ('subscriptions', '#7c3aed', '#d9578c'),
        ('insurance', '#4f46e5', '#2a78d6'),
        ('telecom', '#2563eb', '#2a78d6'),
        ('health', '#e11d48', '#d9578c'),
        ('shopping', '#db2777', '#d9578c'),
        ('leisure', '#c026d3', '#d9578c'),
        ('travel', '#0d9488', '#1baf7a'),
        ('bank_fees', '#57534e', '#6250d6'),
        ('cash_withdrawal', '#78716c', '#6250d6'),
        ('taxes', '#9f1239', '#6250d6'),
        ('gifts', '#be185d', '#d9578c'),
        ('shared_expenses', '#a16207', '#2a78d6'),
        ('gift_card_lost', '#be185d', '#d9578c'),
        ('other_expenses', '#6b7280', '#8a8f9c'),
        ('family_support', '#16a34a', '#15803d'),
        ('meal_vouchers', '#0f766e', '#15803d'),
        ('gift_cards', '#db2777', '#15803d'),
        ('benefits', '#65a30d', '#15803d'),
        ('refunds', '#059669', '#15803d'),
        ('other_income', '#4d7c0f', '#15803d'),
        ('internal_transfer', '#64748b', '#8a8f9c'),
        ('savings_transfer', '#0284c7', '#2a78d6'),
        ('investment_transfer', '#0369a1', '#6250d6')
      ) AS f("slug", "former", "color")
      WHERE c."user_id" = uid AND c."slug" = f."slug" AND lower(c."color") = f."former";
    END LOOP;
    PERFORM set_config('app.user_id', coalesce(previous, ''), true);
  END
$$;
