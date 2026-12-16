CREATE TABLE sessions (
  sid VARCHAR(128) CHARACTER SET ascii PRIMARY KEY,
  expires BIGINT NOT NULL,
  data MEDIUMTEXT NOT NULL,
  INDEX sessions_expires (expires)
)
