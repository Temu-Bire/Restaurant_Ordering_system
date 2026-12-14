-- FR-62: one table cannot have two active reservations.
-- The application check gives a friendly error; this constraint closes the
-- race between concurrent requests.
CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE "Reservation"
  ADD CONSTRAINT reservation_no_overlap
  EXCLUDE USING gist (
    "tableId" WITH =,
    tsrange(
      "reservationAt",
      "reservationAt" + make_interval(mins => "durationMinutes")
    ) WITH &&
  )
  WHERE (status IN ('PENDING', 'CONFIRMED'));
