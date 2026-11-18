-- 004_seed_lookups.sql
insert into public.categories (name, sort_order) values
  ('Electronics', 1), ('Textbooks', 2), ('Furniture', 3),
  ('Dorm Supplies', 4), ('Clothing', 5), ('Other', 6);

insert into public.meetup_locations (name, sort_order) values
  ('University Union', 1), ('Cook Library', 2), ('West Village', 3),
  ('Science Complex', 4), ('College of Liberal Arts', 5), ('SECU Arena', 6);
