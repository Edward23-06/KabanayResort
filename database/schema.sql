-- Kabanay Beach Resort schema (MySQL 8+)
CREATE DATABASE IF NOT EXISTS kabanay_resort CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE kabanay_resort;

SET FOREIGN_KEY_CHECKS = 0;

CREATE TABLE roles (
  role_id INT AUTO_INCREMENT PRIMARY KEY,
  role_name VARCHAR(30) NOT NULL UNIQUE,
  description VARCHAR(255)
) ENGINE=InnoDB;

CREATE TABLE users (
  user_id INT AUTO_INCREMENT PRIMARY KEY,
  role_id INT NOT NULL,
  full_name VARCHAR(120) NOT NULL,
  username VARCHAR(50) NOT NULL UNIQUE,
  email VARCHAR(150) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  contact_number VARCHAR(30),
  status ENUM('active','inactive') NOT NULL DEFAULT 'active',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_users_role FOREIGN KEY (role_id) REFERENCES roles(role_id)
) ENGINE=InnoDB;

CREATE TABLE customers (
  customer_id INT AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  contact_number VARCHAR(30),
  address VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE staff (
  staff_id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL UNIQUE,
  position VARCHAR(80),
  department VARCHAR(80),
  hire_date DATE,
  status ENUM('active','inactive') NOT NULL DEFAULT 'active',
  -- JSON array of module keys this staff member may access, e.g. ["bookings","payments"]
  permissions JSON NULL,
  CONSTRAINT fk_staff_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE rooms (
  room_id INT AUTO_INCREMENT PRIMARY KEY,
  room_name VARCHAR(120) NOT NULL,
  room_type VARCHAR(60) NOT NULL,
  description TEXT,
  capacity INT NOT NULL DEFAULT 2,
  quantity INT NOT NULL DEFAULT 1,  -- number of identical units of this room/cottage
  bed_configuration VARCHAR(100),
  price_per_night DECIMAL(10,2) NOT NULL,
  amenities TEXT,
  status ENUM('Available','Maintenance','Inactive') NOT NULL DEFAULT 'Available',
  is_featured TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_rooms_status (status),
  INDEX idx_rooms_featured (is_featured)
) ENGINE=InnoDB;

CREATE TABLE room_images (
  image_id INT AUTO_INCREMENT PRIMARY KEY,
  room_id INT NOT NULL,
  image_path VARCHAR(255) NOT NULL,
  is_primary TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_roomimg_room FOREIGN KEY (room_id) REFERENCES rooms(room_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE bookings (
  booking_id INT AUTO_INCREMENT PRIMARY KEY,
  booking_reference VARCHAR(20) NOT NULL UNIQUE,
  customer_id INT NOT NULL,
  room_id INT NOT NULL,
  quantity INT NOT NULL DEFAULT 1,  -- number of units booked
  check_in_date DATE NOT NULL,
  check_out_date DATE NOT NULL,
  number_of_adults INT NOT NULL DEFAULT 1,
  number_of_children INT NOT NULL DEFAULT 0,
  number_of_guests INT NOT NULL DEFAULT 1,
  number_of_nights INT NOT NULL,
  room_total DECIMAL(10,2) NOT NULL DEFAULT 0,
  package_total DECIMAL(10,2) NOT NULL DEFAULT 0,
  services_total DECIMAL(10,2) NOT NULL DEFAULT 0,
  discount DECIMAL(10,2) NOT NULL DEFAULT 0,
  total_amount DECIMAL(10,2) NOT NULL DEFAULT 0,
  booking_status ENUM('Pending','Confirmed','Rejected','Cancelled','Checked-in','Checked-out') NOT NULL DEFAULT 'Pending',
  payment_status ENUM('Unpaid','Pending Verification','Paid','Partially Paid','Rejected','Refunded') NOT NULL DEFAULT 'Unpaid',
  special_requests TEXT,
  staff_notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_bookings_customer FOREIGN KEY (customer_id) REFERENCES customers(customer_id),
  CONSTRAINT fk_bookings_room FOREIGN KEY (room_id) REFERENCES rooms(room_id),
  INDEX idx_bookings_room_dates (room_id, check_in_date, check_out_date),
  INDEX idx_bookings_status (booking_status),
  INDEX idx_bookings_payment (payment_status),
  INDEX idx_bookings_customer (customer_id)
) ENGINE=InnoDB;

-- Per-year counter used to build KAB-YYYY-NNNNNN references safely under concurrency
CREATE TABLE booking_counters (
  year SMALLINT PRIMARY KEY,
  last_number INT NOT NULL DEFAULT 0
) ENGINE=InnoDB;

CREATE TABLE payments (
  payment_id INT AUTO_INCREMENT PRIMARY KEY,
  booking_id INT NOT NULL,
  payment_method VARCHAR(40) NOT NULL,
  amount DECIMAL(10,2) NOT NULL,
  transaction_reference VARCHAR(100),
  proof_of_payment VARCHAR(255),
  payment_status ENUM('Pending Verification','Paid','Rejected','Refunded') NOT NULL DEFAULT 'Pending Verification',
  payment_date DATETIME DEFAULT CURRENT_TIMESTAMP,
  verified_by INT NULL,
  verified_at DATETIME NULL,
  remarks TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_payments_booking FOREIGN KEY (booking_id) REFERENCES bookings(booking_id) ON DELETE CASCADE,
  CONSTRAINT fk_payments_verifier FOREIGN KEY (verified_by) REFERENCES users(user_id) ON DELETE SET NULL,
  INDEX idx_payments_status (payment_status)
) ENGINE=InnoDB;

CREATE TABLE services (
  service_id INT AUTO_INCREMENT PRIMARY KEY,
  service_name VARCHAR(120) NOT NULL,
  category VARCHAR(60),
  description TEXT,
  price DECIMAL(10,2) NOT NULL DEFAULT 0,
  status ENUM('Available','Unavailable') NOT NULL DEFAULT 'Available',
  is_featured TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE service_images (
  image_id INT AUTO_INCREMENT PRIMARY KEY,
  service_id INT NOT NULL,
  image_path VARCHAR(255) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_svcimg_service FOREIGN KEY (service_id) REFERENCES services(service_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE booking_services (
  booking_service_id INT AUTO_INCREMENT PRIMARY KEY,
  booking_id INT NOT NULL,
  service_id INT NOT NULL,
  quantity INT NOT NULL DEFAULT 1,
  unit_price DECIMAL(10,2) NOT NULL,
  subtotal DECIMAL(10,2) NOT NULL,
  CONSTRAINT fk_bs_booking FOREIGN KEY (booking_id) REFERENCES bookings(booking_id) ON DELETE CASCADE,
  CONSTRAINT fk_bs_service FOREIGN KEY (service_id) REFERENCES services(service_id)
) ENGINE=InnoDB;

CREATE TABLE packages (
  package_id INT AUTO_INCREMENT PRIMARY KEY,
  package_name VARCHAR(120) NOT NULL,
  description TEXT,
  price DECIMAL(10,2) NOT NULL DEFAULT 0,
  duration VARCHAR(60),
  discount DECIMAL(10,2) NOT NULL DEFAULT 0,
  valid_from DATE,
  valid_until DATE,
  image_path VARCHAR(255),
  status ENUM('Available','Unavailable') NOT NULL DEFAULT 'Available',
  is_featured TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE package_services (
  package_service_id INT AUTO_INCREMENT PRIMARY KEY,
  package_id INT NOT NULL,
  service_id INT NOT NULL,
  CONSTRAINT fk_ps_package FOREIGN KEY (package_id) REFERENCES packages(package_id) ON DELETE CASCADE,
  CONSTRAINT fk_ps_service FOREIGN KEY (service_id) REFERENCES services(service_id) ON DELETE CASCADE,
  UNIQUE KEY uq_package_service (package_id, service_id)
) ENGINE=InnoDB;

-- Packages chosen on a booking (needed to persist package selections)
CREATE TABLE booking_packages (
  booking_package_id INT AUTO_INCREMENT PRIMARY KEY,
  booking_id INT NOT NULL,
  package_id INT NOT NULL,
  unit_price DECIMAL(10,2) NOT NULL,
  discount DECIMAL(10,2) NOT NULL DEFAULT 0,
  subtotal DECIMAL(10,2) NOT NULL,
  CONSTRAINT fk_bp_booking FOREIGN KEY (booking_id) REFERENCES bookings(booking_id) ON DELETE CASCADE,
  CONSTRAINT fk_bp_package FOREIGN KEY (package_id) REFERENCES packages(package_id)
) ENGINE=InnoDB;

CREATE TABLE reviews (
  review_id INT AUTO_INCREMENT PRIMARY KEY,
  customer_id INT NOT NULL,
  booking_id INT NOT NULL,
  rating TINYINT NOT NULL,
  review_message TEXT NOT NULL,
  status ENUM('Pending','Approved','Rejected') NOT NULL DEFAULT 'Pending',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_reviews_customer FOREIGN KEY (customer_id) REFERENCES customers(customer_id) ON DELETE CASCADE,
  CONSTRAINT fk_reviews_booking FOREIGN KEY (booking_id) REFERENCES bookings(booking_id) ON DELETE CASCADE,
  CONSTRAINT chk_rating CHECK (rating BETWEEN 1 AND 5),
  UNIQUE KEY uq_review_booking (booking_id)
) ENGINE=InnoDB;

CREATE TABLE blog_categories (
  category_id INT AUTO_INCREMENT PRIMARY KEY,
  category_name VARCHAR(80) NOT NULL UNIQUE,
  description VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE blog_posts (
  post_id INT AUTO_INCREMENT PRIMARY KEY,
  category_id INT NULL,
  user_id INT NULL,
  title VARCHAR(200) NOT NULL,
  slug VARCHAR(220) NOT NULL UNIQUE,
  content MEDIUMTEXT NOT NULL,
  featured_image VARCHAR(255),
  status ENUM('Draft','Published') NOT NULL DEFAULT 'Draft',
  published_at DATETIME NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_posts_category FOREIGN KEY (category_id) REFERENCES blog_categories(category_id) ON DELETE SET NULL,
  CONSTRAINT fk_posts_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE SET NULL,
  INDEX idx_posts_status (status, published_at)
) ENGINE=InnoDB;

CREATE TABLE blog_comments (
  comment_id INT AUTO_INCREMENT PRIMARY KEY,
  post_id INT NOT NULL,
  guest_name VARCHAR(100) NOT NULL,
  email VARCHAR(150),
  comment TEXT NOT NULL,
  status ENUM('Pending','Approved','Rejected') NOT NULL DEFAULT 'Pending',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_comments_post FOREIGN KEY (post_id) REFERENCES blog_posts(post_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE contact_messages (
  message_id INT AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(150) NOT NULL,
  contact_number VARCHAR(30),
  subject VARCHAR(200) NOT NULL,
  message TEXT NOT NULL,
  status ENUM('New','Read','Replied','Archived') NOT NULL DEFAULT 'New',
  admin_remarks TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_contact_status (status)
) ENGINE=InnoDB;

CREATE TABLE gallery (
  gallery_id INT AUTO_INCREMENT PRIMARY KEY,
  image_path VARCHAR(255) NOT NULL,
  title VARCHAR(150),
  description VARCHAR(255),
  category VARCHAR(60),
  display_order INT NOT NULL DEFAULT 0,
  status ENUM('Enabled','Disabled') NOT NULL DEFAULT 'Enabled',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_gallery_order (display_order)
) ENGINE=InnoDB;

CREATE TABLE faqs (
  faq_id INT AUTO_INCREMENT PRIMARY KEY,
  question VARCHAR(255) NOT NULL,
  answer TEXT NOT NULL,
  display_order INT NOT NULL DEFAULT 0,
  status ENUM('Enabled','Disabled') NOT NULL DEFAULT 'Enabled',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE testimonials (
  testimonial_id INT AUTO_INCREMENT PRIMARY KEY,
  customer_name VARCHAR(120) NOT NULL,
  content TEXT NOT NULL,
  rating TINYINT NOT NULL DEFAULT 5,
  image_path VARCHAR(255),
  status ENUM('Pending','Approved','Rejected') NOT NULL DEFAULT 'Approved',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_t_rating CHECK (rating BETWEEN 1 AND 5)
) ENGINE=InnoDB;

-- Supporting tables (not in the 21-table ERD but required by the spec)
CREATE TABLE notifications (
  notification_id INT AUTO_INCREMENT PRIMARY KEY,
  type VARCHAR(40) NOT NULL,
  title VARCHAR(150) NOT NULL,
  message VARCHAR(255),
  link VARCHAR(255),
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_notif_read (is_read, created_at)
) ENGINE=InnoDB;

CREATE TABLE activity_logs (
  log_id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NULL,
  action VARCHAR(60) NOT NULL,
  module VARCHAR(60) NOT NULL,
  description VARCHAR(500),
  ip_address VARCHAR(64),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_logs_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE SET NULL,
  INDEX idx_logs_created (created_at),
  INDEX idx_logs_module (module)
) ENGINE=InnoDB;

CREATE TABLE settings (
  setting_key VARCHAR(60) PRIMARY KEY,
  setting_value TEXT
) ENGINE=InnoDB;

SET FOREIGN_KEY_CHECKS = 1;
