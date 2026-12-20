CREATE TABLE if NOT EXISTS "sessions" (
  sid text primary key,
  expires integer,
  data text not null
)
