USE kabanay_resort;

INSERT INTO roles (role_name, description) VALUES
('Admin','Full access to the management system'),
('Staff','Access to assigned resort operations');

-- No users are seeded. Create the first Admin securely with: npm run create-admin

-- NOTE: rooms, services, packages and prices below are SAMPLE DATA for Kabanay Beach Resort.
-- Replace them in Admin > Rooms / Services / Packages before going live.

INSERT INTO rooms (room_name, room_type, description, capacity, quantity, bed_configuration, price_per_night, amenities, status, is_featured) VALUES
('Beachfront Nipa Cottage','Cottage','Traditional thatched-roof cottage a few steps from the shore, with a veranda for sunrise coffee and the sea breeze.',4,5,'2 Double beds',3500.00,'Electric fan,Veranda,Private comfort room,Beach access','Available',1),
('Family Cottage','Cottage','Roomy cottage for the whole family, with space to gather and an outdoor grilling area nearby.',8,3,'2 Double beds + floor mats',5500.00,'Air conditioning,Veranda,Private comfort room,Grilling area','Available',1),
('Seaview Air-conditioned Room','Room','Cool, comfortable room with a view of the sea and coconut palms.',2,6,'1 Queen bed',2800.00,'Air conditioning,TV,Hot & cold shower,Wi-Fi','Available',1),
('Barkada Room','Room','Budget-friendly room for groups of friends, close to the beach and the gazebos.',6,4,'3 Double-deck beds',4500.00,'Air conditioning,Private comfort room,Wi-Fi','Available',0);

INSERT INTO room_images (room_id, image_path, is_primary) VALUES
(1,'/images/image_2.jpg',1),
(2,'/images/image_1.jpg',1);

INSERT INTO services (service_name, category, description, price, status, is_featured) VALUES
('Thatched Gazebo Rental (Day Use)','Facilities','Shaded open-air gazebo by the sea for picnics and get-togethers.',500.00,'Available',1),
('Grilling Area & Stone Table Use','Facilities','Use a stone table set and the grilling area for your own barbecue.',200.00,'Available',1),
('Videoke Rental','Entertainment','Sing along by the sea. Rate per day.',300.00,'Available',0),
('Boat Ride & Island Hopping','Beach Activities','Guided boat ride along the coast. Rate per boat.',1500.00,'Available',1),
('Bonfire & Beach Night','Beach Activities','Evening bonfire on the shore under the string lights.',800.00,'Available',1),
('Breakfast (per person)','Restaurant','Hearty Filipino-style breakfast served daily.',180.00,'Available',0),
('Function Area Rental','Events','Space for birthdays, reunions and small gatherings.',5000.00,'Available',0);

INSERT INTO packages (package_name, description, price, duration, discount, valid_from, valid_until, status, is_featured) VALUES
('Barkada Beach Weekend','Bonfire night and videoke for the whole group.',1100.00,'2 days / 1 night',100.00,'2026-01-01','2027-12-31','Available',1),
('Family Seaside Getaway','Gazebo, grilling area and breakfast for a relaxed family day by the sea.',880.00,'2 days / 1 night',0.00,'2026-01-01','2027-12-31','Available',1);

INSERT INTO package_services (package_id, service_id) VALUES (1,3),(1,5),(2,1),(2,2),(2,6);

INSERT INTO faqs (question, answer, display_order, status) VALUES
('What are the check-in and check-out times?','Check-in is at 2:00 PM and check-out is at 12:00 NN.',1,'Enabled'),
('Do I need an account to book?','No. You can book without creating an account and track your booking anytime using your booking reference and email.',2,'Enabled'),
('What happens after I submit a booking?','Your booking starts as Pending. The resort team reviews it and confirms once your payment is verified. You can check the status on the Check My Booking page.',3,'Enabled'),
('How do I pay?','Pay via GCash, bank transfer, or cash, then submit your reference number and proof of payment on the Submit Payment page for verification.',4,'Enabled'),
('Can I change or cancel my reservation?','Please contact the resort with your booking reference and we will help you. Changes depend on availability.',5,'Enabled');

-- No testimonials are seeded: only real guest feedback should appear on the site.
-- Guests can submit reviews from /review; approve them in Admin > Reviews / Testimonials.

INSERT INTO blog_categories (category_name, description) VALUES
('Travel','Travel tips and guides'),('Resort News','Updates from Kabanay Beach Resort');

INSERT INTO blog_posts (category_id, title, slug, content, status, published_at) VALUES
(1,'Things to Do at Kabanay Beach Resort','things-to-do-at-kabanay','Spend the day under the coconut palms, grill by the sea, ride out on a boat, or end the evening around a bonfire. Here are our favorite ways to enjoy the beach.','Published',NOW()),
(2,'Welcome to the New Kabanay Beach Resort Website','welcome-new-website','You can now browse our cottages and rooms, check availability and reserve your stay online, no account needed.','Published',NOW());

INSERT INTO gallery (image_path, title, category, display_order, status) VALUES
('/images/image_1.jpg','I love Kabanay','Beach',1,'Enabled'),
('/images/image_2.jpg','Thatched gazebo and seaside tables','Facilities',2,'Enabled');

INSERT INTO settings (setting_key, setting_value) VALUES
('resort_name','Kabanay Beach Resort'),
('tagline','Sun, sand & island breeze.'),
('about_text','Kabanay Beach Resort is a relaxed seaside getaway framed by coconut palms and thatched huts. Come for the sea breeze, the open shoreline and the sunsets, and stay in a cottage a few steps from the water.\nWhether you are planning a family weekend, a barkada outing or a quiet escape, we keep it simple: good company, fresh air and the sea at your doorstep.'),
('about_history','Add the story of Kabanay Beach Resort here from Admin > Settings.'),
('mission','To give every guest a warm, safe and memorable stay by the sea, with genuine island hospitality.'),
('vision','To be the most loved beach getaway in our community, known for its welcoming people and unspoiled shoreline.'),
('payment_instructions','GCash: 09XX-XXX-XXXX (Kabanay Beach Resort). Bank: ADD BANK DETAILS. Include your booking reference in the payment notes.');
