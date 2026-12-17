-- Runs once, when the MySQL volume is first created.
-- The app user gets the main database from MYSQL_DATABASE; this adds the test database.
CREATE DATABASE IF NOT EXISTS manishstore_test CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
GRANT ALL PRIVILEGES ON manishstore_test.* TO 'manishstore'@'%';
FLUSH PRIVILEGES;
