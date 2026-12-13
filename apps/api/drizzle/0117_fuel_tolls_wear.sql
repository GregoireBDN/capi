-- « Au km » (#1125): a car's wear per km (tenths of a cent) and a habitual
-- trip's toll (cents), both typed, optional, never negative.
ALTER TABLE "cars" ADD COLUMN "wear_per_km" integer;--> statement-breakpoint
ALTER TABLE "fuel_habits" ADD COLUMN "toll_cents" integer;--> statement-breakpoint
-- A car's wear is null or 0 to 10 €/km.
ALTER TABLE "cars" ADD CONSTRAINT "cars_wear_per_km_range" CHECK ("cars"."wear_per_km" is null or ("cars"."wear_per_km" >= 0 and "cars"."wear_per_km" <= 10000));--> statement-breakpoint
-- A trip's toll is null or 0 to 1 000 €.
ALTER TABLE "fuel_habits" ADD CONSTRAINT "fuel_habits_toll_range" CHECK ("fuel_habits"."toll_cents" is null or ("fuel_habits"."toll_cents" >= 0 and "fuel_habits"."toll_cents" <= 100000));
