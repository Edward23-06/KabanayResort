USE Coraluxenay_resort;

INSERT INTO roles (role_name, description) VALUES
('Admin','Full access to the management system'),
('Staff','Access to assigned resort operations');

-- No users are seeded. Create the first Admin securely with: npm run create-admin

INSERT INTO rooms (room_name, room_type, description, capacity, bed_configuration, price_per_night, amenities, status, is_featured) VALUES
('Ocean View Villa','Villa','Private villa overlooking the turquoise sea with a terrace.',4,'1 King, 1 Sofa bed',8500.00,'Air conditioning,Wi-Fi,Private terrace,Mini bar','Available',1),
('Deluxe Beachfront Room','Deluxe',  'Spacious room steps from the shore.',3,'1 Queen, 1 Single',5200.00,'Air conditioning,Wi-Fi,TV,Balcony','Available',1),
('Garden Standard Room','Standard','Comfortable room facing the tropical garden.',2,'1 Queen',3200.00,'Air conditioning,Wi-Fi,TV','Available',0),
('Family Suite','Suite','Two-bedroom suite ideal for families.',6,'2 Queen',9800.00,'Air conditioning,Wi-Fi,Kitchenette,Living area','Available',1);

INSERT INTO services (service_name, category, description, price, status, is_featured) VALUES
('Swimming Pool Access','Facilities','Day access to the infinity pool.',300.00,'Available',1),
('Breakfast Buffet','Restaurant','Daily breakfast buffet per person.',450.00,'Available',1),
('Island Hopping Tour','Beach Activities','Half-day guided island hopping.',1800.00,'Available',1),
('Spa Massage (60 min)','Spa','Relaxing full-body massage.',1500.00,'Available',0),
('Event Hall Rental','Events','Hall for small events and gatherings.',12000.00,'Available',0);

INSERT INTO packages (package_name, description, price, duration, discount, valid_from, valid_until, status, is_featured) VALUES
('Romantic Getaway','Breakfast and spa massage for two.',3000.00,'2 nights',300.00,'2026-01-01','2027-12-31','Available',1),
('Family Fun','Pool access and island hopping for the family.',2100.00,'2 nights',0.00,'2026-01-01','2027-12-31','Available',1);

INSERT INTO package_services (package_id, service_id) VALUES (1,2),(1,4),(2,1),(2,3);

INSERT INTO faqs (question, answer, display_order, status) VALUES
('What are the check-in and check-out times?','Check-in is at 2:00 PM and check-out is at 12:00 NN.',1,'Enabled'),
('Do I need an account to book?','No. Guests can book without creating an account and track their booking using the reference and email.',2,'Enabled'),
('How do I pay?','Pay via GCash, bank transfer, or cash, then submit your reference number and proof of payment for verification.',3,'Enabled');

INSERT INTO testimonials (customer_name, content, rating, status) VALUES
('Maria S.','Beautiful resort and very friendly staff. We will be back!',5,'Approved'),
('John D.','Perfect beach getaway for the whole family.',5,'Approved');

INSERT INTO blog_categories (category_name, description) VALUES
('Travel','Travel tips and guides'),('Resort News','Updates from Coraluxenay');

INSERT INTO blog_posts (category_id, title, slug, content, status, published_at) VALUES
(1,'Top Beach Activities to Try This Season','top-beach-activities','From island hopping to sunset kayaking, here are our favorite beach activities.','Published',NOW()),
(2,'Welcome to the New Coraluxenay Website','welcome-new-website','Book your stay online without creating an account.','Published',NOW());

INSERT INTO gallery (image_path, title, category, display_order, status) VALUES
('/images/gallery-1.jpg','Beachfront','Beach',1,'Enabled'),
('/images/gallery-2.jpg','Infinity Pool','Facilities',2,'Enabled'),
('/images/gallery-3.jpg','Villa Interior','Rooms',3,'Enabled');

INSERT INTO settings (setting_key, setting_value) VALUES
('resort_name','Coraluxenay Resort'),
('payment_instructions','GCash: 09XX-XXX-XXXX (Coraluxenay Resort). Bank: ADD BANK DETAILS. Include your booking reference in the payment notes.');
