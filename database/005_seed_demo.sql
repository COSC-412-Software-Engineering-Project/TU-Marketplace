-- 005_seed_demo.sql  (run after creating the three demo users)
with src (ord, owner_email, title, description, price, category, cond, location,
          email, phone, status, created_at, photos) as (
  values
  (1, 'demo.seller@students.towson.edu', 'Study Laptop', 'Works great for coursework. Charging cable included.',
      240, 'Electronics', 'Good', 'University Union', 'demo.seller@example.com', null, 'Available',
      '2026-11-01T12:00:00Z'::timestamptz, array['photo-1496181133206-80ce9b88a853','photo-1517336714731-489689fd1ca8']),
  (2, 'demo.other@students.towson.edu', 'Desk Lamp', 'Desk lamp for late-night studying.',
      15, 'Dorm Supplies', 'Like New', 'Cook Library', null, '202-555-0102', 'Available',
      '2026-11-02T12:00:00Z'::timestamptz, array['photo-1507473885765-e6ed057f782c']),
  (3, 'demo.other@students.towson.edu', 'Course Textbooks', 'Clean pages with a few highlighted sections.',
      25, 'Textbooks', 'Good', 'College of Liberal Arts', 'books.demo@example.com', '202-555-0103', 'Available',
      '2026-11-03T12:00:00Z'::timestamptz, array['photo-1544947950-fa07a98d237f']),
  (4, 'demo.other@students.towson.edu', 'Dorm Plant', 'Potted plant for your dorm. Pickup on campus.',
      10, 'Dorm Supplies', 'Good', 'West Village', 'plant.demo@example.com', null, 'Available',
      '2026-11-03T13:00:00Z'::timestamptz, array['photo-1416879595882-3373a0480b5b']),
  (5, 'demo.seller@students.towson.edu', 'Office Chair', 'Comfortable chair, no tears.',
      30, 'Furniture', 'Good', 'Science Complex', 'demo.seller@example.com', null, 'Available',
      '2026-11-04T12:00:00Z'::timestamptz, array['photo-1592789705501-f9ae4278a3c9']),
  (6, 'demo.seller@students.towson.edu', 'Campus Hoodie', 'Size medium, barely worn.',
      20, 'Clothing', 'Like New', 'SECU Arena', null, '202-555-0101', 'Sold',
      '2026-11-01T10:00:00Z'::timestamptz, array['photo-1556821840-3a63f95609a7'])
),
ins as (
  insert into public.listings (seller_id, category_id, location_id, title, description, price,
                               item_condition, contact_email, contact_phone, status, created_at, updated_at)
  select p.user_id, c.category_id, m.location_id, s.title, s.description, s.price,
         s.cond, s.email, s.phone, s.status, s.created_at, s.created_at
  from src s
  join public.profiles         p on p.tu_email = s.owner_email
  join public.categories       c on c.name = s.category
  join public.meetup_locations m on m.name = s.location
  order by s.ord
  returning listing_id, title             -- integer IDs generated here (D11)
)
insert into public.listing_images (listing_id, image_url, storage_path, size_bytes, display_order)
select ins.listing_id,
       'https://images.unsplash.com/' || ph.photo || '?auto=format&fit=crop&w=900&q=80',
       null, null,                         -- external seed images: no Storage path or size
       (ph.ord - 1)::smallint
from ins
join src s on s.title = ins.title
cross join lateral unnest(s.photos) with ordinality as ph(photo, ord);
