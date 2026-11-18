begin;
  set local role authenticated;
  select set_config('request.jwt.claims',
         json_build_object('sub', '<demo.buyer user_id>', 'role', 'authenticated')::text, true);

  -- Expect: only Available listings plus the buyer's own
  select listing_id, status, seller_id from public.listing_details;

  -- Expect: 0 rows updated (the buyer doesn't own it)
  update public.listings set price = 1 where seller_id <> '<demo.buyer user_id>';

  -- Expect: error (seller_id must equal auth.uid())
  insert into public.listings (seller_id, category_id, location_id, title, description, price,
                               item_condition, contact_email)
  values ('<demo.seller user_id>', 1, 1, 'x', 'y', 1, 'Good', 'a@b.co');
rollback;
