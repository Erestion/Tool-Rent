-- Up Migration
CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE TYPE booking_status AS ENUM ('pending', 'confirmed', 'rejected', 'cancelled', 'issued', 'returned');

CREATE TABLE bookings (
  id          SERIAL PRIMARY KEY,
  tool_id     INTEGER NOT NULL REFERENCES tools(id) ON DELETE CASCADE,
  renter_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  start_date  DATE NOT NULL,
  end_date    DATE NOT NULL,
  total_price NUMERIC(12,2) NOT NULL CHECK (total_price > 0),
  deposit     NUMERIC(10,2) NOT NULL CHECK (deposit >= 0),
  status      booking_status NOT NULL DEFAULT 'pending',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (end_date >= start_date),
  -- Захист від подвійного бронювання на рівні БД
  CONSTRAINT bookings_no_overlap EXCLUDE USING gist (
    tool_id WITH =, daterange(start_date, end_date, '[]') WITH &&
  ) WHERE (status IN ('confirmed', 'issued'))
);
CREATE INDEX idx_bookings_tool ON bookings(tool_id);
CREATE INDEX idx_bookings_renter ON bookings(renter_id);

-- Down Migration
DROP TABLE bookings;
DROP TYPE booking_status;
