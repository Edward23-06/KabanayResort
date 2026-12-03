-- Run once on an existing database (new installs already get these columns from schema.sql).
-- rooms.quantity    = how many identical units of this room/cottage the resort has
-- bookings.quantity = how many units a guest reserved in that booking
ALTER TABLE rooms    ADD COLUMN quantity INT NOT NULL DEFAULT 1 AFTER capacity;
ALTER TABLE bookings ADD COLUMN quantity INT NOT NULL DEFAULT 1 AFTER room_id;
