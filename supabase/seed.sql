-- FinTrack Demo Data Seed
-- Prerequisite:
--   1. Run supabase/schema.sql first.
--   2. Create two users in Supabase Dashboard -> Authentication -> Users (Auto-confirm enabled):
--      - demo1@fintrack.app
--      - demo2@fintrack.app
--   3. Run this script in the Supabase SQL Editor.

do $$
declare
  u1 uuid;
  u2 uuid;
  curr_month date := date_trunc('month', current_date)::date;
  prev_month date := (date_trunc('month', current_date) - interval '1 month')::date;

  -- Demo User 1 categories
  u1_cat_salary uuid;
  u1_cat_freelance uuid;
  u1_cat_housing uuid;
  u1_cat_groceries uuid;
  u1_cat_dining uuid;
  u1_cat_utilities uuid;
  u1_cat_transport uuid;
  u1_cat_subscriptions uuid;

  -- Demo User 2 categories
  u2_cat_retainer uuid;
  u2_cat_workshop uuid;
  u2_cat_studio uuid;
  u2_cat_groceries uuid;
  u2_cat_coffee uuid;
  u2_cat_software uuid;
  u2_cat_travel uuid;
  u2_cat_fitness uuid;
begin
  select id into u1 from auth.users where email = 'demo1@fintrack.app' limit 1;
  select id into u2 from auth.users where email = 'demo2@fintrack.app' limit 1;

  if u1 is null or u2 is null then
    raise exception 'Missing demo users in auth.users. Create demo1@fintrack.app and demo2@fintrack.app in Supabase Authentication before running seed.sql.';
  end if;

  -- Reset previous demo records cleanly for idempotent re-seeding
  delete from public.transactions where user_id in (u1, u2);
  delete from public.budgets where user_id in (u1, u2);
  delete from public.categories where user_id in (u1, u2);

  -- Ensure profiles are populated
  insert into public.profiles (id, email, full_name, currency)
  values
    (u1, 'demo1@fintrack.app', 'Alex Rivera', 'USD'),
    (u2, 'demo2@fintrack.app', 'Jordan Chen', 'USD')
  on conflict (id) do update
    set full_name = excluded.full_name,
        currency = excluded.currency;

  -- ==========================================================================
  -- DEMO USER 1: Alex Rivera (Salaried Product Designer)
  -- ==========================================================================
  insert into public.categories (user_id, name, type, color, icon)
  values (u1, 'Salary', 'income', '#16a34a', 'briefcase') returning id into u1_cat_salary;

  insert into public.categories (user_id, name, type, color, icon)
  values (u1, 'Freelance Design', 'income', '#15803d', 'sparkles') returning id into u1_cat_freelance;

  insert into public.categories (user_id, name, type, color, icon)
  values (u1, 'Housing & Rent', 'expense', '#dc2626', 'home') returning id into u1_cat_housing;

  insert into public.categories (user_id, name, type, color, icon)
  values (u1, 'Groceries', 'expense', '#ea580c', 'shopping-cart') returning id into u1_cat_groceries;

  insert into public.categories (user_id, name, type, color, icon)
  values (u1, 'Dining Out', 'expense', '#d97706', 'utensils') returning id into u1_cat_dining;

  insert into public.categories (user_id, name, type, color, icon)
  values (u1, 'Utilities', 'expense', '#2563eb', 'zap') returning id into u1_cat_utilities;

  insert into public.categories (user_id, name, type, color, icon)
  values (u1, 'Transit', 'expense', '#0891b2', 'bus') returning id into u1_cat_transport;

  insert into public.categories (user_id, name, type, color, icon)
  values (u1, 'Subscriptions', 'expense', '#7c3aed', 'repeat') returning id into u1_cat_subscriptions;

  -- Two months of budgets for Demo User 1
  insert into public.budgets (user_id, category_id, month, limit_amount)
  values
    (u1, u1_cat_housing, prev_month, 1650.00),
    (u1, u1_cat_groceries, prev_month, 550.00),
    (u1, u1_cat_dining, prev_month, 280.00),
    (u1, u1_cat_utilities, prev_month, 220.00),
    (u1, u1_cat_transport, prev_month, 140.00),
    (u1, u1_cat_subscriptions, prev_month, 90.00),
    (u1, u1_cat_housing, curr_month, 1650.00),
    (u1, u1_cat_groceries, curr_month, 600.00),
    (u1, u1_cat_dining, curr_month, 260.00),
    (u1, u1_cat_utilities, curr_month, 220.00),
    (u1, u1_cat_transport, curr_month, 140.00),
    (u1, u1_cat_subscriptions, curr_month, 90.00);

  -- Two months of transactions for Demo User 1
  insert into public.transactions
    (user_id, category_id, type, amount, description, notes, transaction_date, is_recurring, next_recurring_date)
  values
    -- Previous month
    (u1, u1_cat_salary, 'income', 5200.00, 'Monthly Paycheck', 'Primary employer direct deposit', prev_month + 0, true, curr_month + 0),
    (u1, u1_cat_housing, 'expense', 1650.00, 'Apartment Rent', 'Oakwood Residences', prev_month + 1, true, curr_month + 1),
    (u1, u1_cat_utilities, 'expense', 124.50, 'Electric & Gas Bill', 'Monthly energy usage', prev_month + 4, true, curr_month + 4),
    (u1, u1_cat_groceries, 'expense', 142.80, 'Trader Joe''s Weekly Haul', 'Produce and pantry staples', prev_month + 5, false, null),
    (u1, u1_cat_transport, 'expense', 65.00, 'Metro Monthly Pass', 'Commuter transit card', prev_month + 6, true, curr_month + 6),
    (u1, u1_cat_subscriptions, 'expense', 48.99, 'Streaming & Cloud Bundle', 'Music, TV, and cloud backup', prev_month + 8, true, curr_month + 8),
    (u1, u1_cat_dining, 'expense', 64.20, 'Dinner at Bistro Verde', 'Friday dinner with friends', prev_month + 10, false, null),
    (u1, u1_cat_groceries, 'expense', 168.40, 'Whole Foods Market', 'Weekly groceries', prev_month + 12, false, null),
    (u1, u1_cat_freelance, 'income', 750.00, 'UI Audit Retainer', 'Client landing page review', prev_month + 15, false, null),
    (u1, u1_cat_utilities, 'expense', 79.00, 'Fiber Internet', 'Home broadband plan', prev_month + 16, true, curr_month + 16),
    (u1, u1_cat_dining, 'expense', 89.50, 'Weekend Brunch & Coffee', 'Cafe outings', prev_month + 18, false, null),
    (u1, u1_cat_groceries, 'expense', 154.15, 'Neighborhood Co-op', 'Fresh produce & dairy', prev_month + 20, false, null),
    (u1, u1_cat_transport, 'expense', 42.30, 'Rideshare Airport Trip', 'Late evening ride', prev_month + 22, false, null),
    (u1, u1_cat_dining, 'expense', 73.00, 'Thai Takeout Night', 'Weeknight dinner', prev_month + 25, false, null),

    -- Current month
    (u1, u1_cat_salary, 'income', 5200.00, 'Monthly Paycheck', 'Primary employer direct deposit', curr_month + 0, true, (curr_month + interval '1 month')::date),
    (u1, u1_cat_housing, 'expense', 1650.00, 'Apartment Rent', 'Oakwood Residences', curr_month + 1, true, (curr_month + interval '1 month' + interval '1 day')::date),
    (u1, u1_cat_groceries, 'expense', 136.90, 'Trader Joe''s Groceries', 'Weekly restock', curr_month + 2, false, null),
    (u1, u1_cat_utilities, 'expense', 118.25, 'Electric & Gas Bill', 'Winter heating adjustment', curr_month + 3, true, (curr_month + interval '1 month' + interval '3 days')::date),
    (u1, u1_cat_transport, 'expense', 65.00, 'Metro Monthly Pass', 'Commuter transit card', curr_month + 4, true, (curr_month + interval '1 month' + interval '4 days')::date),
    (u1, u1_cat_dining, 'expense', 52.40, 'Ramen & Matcha', 'Lunch outing', curr_month + 5, false, null),
    (u1, u1_cat_subscriptions, 'expense', 48.99, 'Streaming & Cloud Bundle', 'Monthly auto-renewal', curr_month + 6, true, (curr_month + interval '1 month' + interval '6 days')::date),
    (u1, u1_cat_freelance, 'income', 1100.00, 'Design System Sprint', 'Component library milestone', curr_month + 7, false, null),
    (u1, u1_cat_groceries, 'expense', 149.60, 'Fresh Market Run', 'Meal prep ingredients', curr_month + 7, false, null);

  -- ==========================================================================
  -- DEMO USER 2: Jordan Chen (Independent Consultant)
  -- ==========================================================================
  insert into public.categories (user_id, name, type, color, icon)
  values (u2, 'Client Retainers', 'income', '#16a34a', 'wallet') returning id into u2_cat_retainer;

  insert into public.categories (user_id, name, type, color, icon)
  values (u2, 'Workshops', 'income', '#15803d', 'award') returning id into u2_cat_workshop;

  insert into public.categories (user_id, name, type, color, icon)
  values (u2, 'Studio & Coworking', 'expense', '#dc2626', 'building') returning id into u2_cat_studio;

  insert into public.categories (user_id, name, type, color, icon)
  values (u2, 'Groceries', 'expense', '#ea580c', 'shopping-bag') returning id into u2_cat_groceries;

  insert into public.categories (user_id, name, type, color, icon)
  values (u2, 'Coffee & Meals', 'expense', '#d97706', 'coffee') returning id into u2_cat_coffee;

  insert into public.categories (user_id, name, type, color, icon)
  values (u2, 'Software & Cloud', 'expense', '#2563eb', 'cpu') returning id into u2_cat_software;

  insert into public.categories (user_id, name, type, color, icon)
  values (u2, 'Travel', 'expense', '#0891b2', 'plane') returning id into u2_cat_travel;

  insert into public.categories (user_id, name, type, color, icon)
  values (u2, 'Health & Fitness', 'expense', '#059669', 'heart') returning id into u2_cat_fitness;

  -- Two months of budgets for Demo User 2
  insert into public.budgets (user_id, category_id, month, limit_amount)
  values
    (u2, u2_cat_studio, prev_month, 1200.00),
    (u2, u2_cat_groceries, prev_month, 480.00),
    (u2, u2_cat_coffee, prev_month, 220.00),
    (u2, u2_cat_software, prev_month, 180.00),
    (u2, u2_cat_travel, prev_month, 450.00),
    (u2, u2_cat_fitness, prev_month, 120.00),
    (u2, u2_cat_studio, curr_month, 1200.00),
    (u2, u2_cat_groceries, curr_month, 500.00),
    (u2, u2_cat_coffee, curr_month, 220.00),
    (u2, u2_cat_software, curr_month, 200.00),
    (u2, u2_cat_travel, curr_month, 400.00),
    (u2, u2_cat_fitness, curr_month, 120.00);

  -- Two months of transactions for Demo User 2
  insert into public.transactions
    (user_id, category_id, type, amount, description, notes, transaction_date, is_recurring, next_recurring_date)
  values
    -- Previous month
    (u2, u2_cat_retainer, 'income', 3400.00, 'Northstar Advisory Retainer', 'Monthly strategy retainer', prev_month + 1, true, curr_month + 1),
    (u2, u2_cat_studio, 'expense', 1150.00, 'Loft & Desk Lease', 'Shared workspace + apartment split', prev_month + 2, true, curr_month + 2),
    (u2, u2_cat_software, 'expense', 135.00, 'Dev & Design Tooling', 'Figma, GitHub, hosting', prev_month + 3, true, curr_month + 3),
    (u2, u2_cat_groceries, 'expense', 162.30, 'Farmers Market & Groceries', 'Weekly pantry items', prev_month + 5, false, null),
    (u2, u2_cat_fitness, 'expense', 95.00, 'Climbing Gym Membership', 'Monthly pass', prev_month + 7, true, curr_month + 7),
    (u2, u2_cat_coffee, 'expense', 46.80, 'Client Coffee Meetings', 'Downtown espresso bar', prev_month + 9, false, null),
    (u2, u2_cat_workshop, 'income', 1450.00, 'Product Strategy Workshop', 'Half-day team facilitation', prev_month + 13, false, null),
    (u2, u2_cat_travel, 'expense', 318.40, 'Amtrak & Hotel Stay', 'Regional client onsite', prev_month + 14, false, null),
    (u2, u2_cat_groceries, 'expense', 148.90, 'Supermarket Restock', 'Mid-month groceries', prev_month + 17, false, null),
    (u2, u2_cat_coffee, 'expense', 78.20, 'Team Working Lunch', 'Project kickoff lunch', prev_month + 21, false, null),
    (u2, u2_cat_software, 'expense', 32.00, 'Domain & DNS Renewals', 'Annual portfolio domains', prev_month + 24, false, null),

    -- Current month
    (u2, u2_cat_retainer, 'income', 3600.00, 'Northstar Advisory Retainer', 'Updated monthly retainer', curr_month + 1, true, (curr_month + interval '1 month' + interval '1 day')::date),
    (u2, u2_cat_studio, 'expense', 1150.00, 'Loft & Desk Lease', 'Monthly lease', curr_month + 2, true, (curr_month + interval '1 month' + interval '2 days')::date),
    (u2, u2_cat_software, 'expense', 142.00, 'Dev & Design Tooling', 'Cloud & productivity suite', curr_month + 3, true, (curr_month + interval '1 month' + interval '3 days')::date),
    (u2, u2_cat_groceries, 'expense', 174.10, 'Organic Grocer Haul', 'Weekly groceries', curr_month + 4, false, null),
    (u2, u2_cat_fitness, 'expense', 95.00, 'Climbing Gym Membership', 'Monthly pass', curr_month + 5, true, (curr_month + interval '1 month' + interval '5 days')::date),
    (u2, u2_cat_coffee, 'expense', 54.60, 'Cafe Work Sessions', 'Coffee and pastries', curr_month + 6, false, null),
    (u2, u2_cat_workshop, 'income', 900.00, 'UX Audit Session', 'Remote stakeholder workshop', curr_month + 7, false, null),
    (u2, u2_cat_travel, 'expense', 128.00, 'Regional Rail Ticket', 'Upcoming client visit', curr_month + 7, false, null);
end $$;
