import test from 'node:test';
import assert from 'node:assert/strict';
import { Database, MemoryStorage } from '../js/models/storage.js';
import { AuthService, SESSION_TIMEOUT_MS } from '../js/services/authService.js';
import { MovieService } from '../js/services/movieService.js';
import { BookingService } from '../js/services/bookingService.js';
import { AdminService } from '../js/services/adminService.js';
import { parseShowTimestamp } from '../js/utils/validators.js';

function createTestEnv(initialNow = Date.parse('2026-12-02T10:00:00+05:30')) {
  let currentNow = initialNow;
  const storage = new MemoryStorage();
  const db = new Database(storage, () => currentNow);
  return {
    db,
    auth: new AuthService(db),
    movies: new MovieService(db),
    booking: null,
    admin: null,
    setNow: (ts) => {
      currentNow = ts;
    },
    advanceMs: (ms) => {
      currentNow += ms;
    },
    async init() {
      await db.init();
      this.booking = new BookingService(db);
      this.admin = new AdminService(db, this.booking);
      return this;
    },
  };
}

test('3.2.1 User registration hashes passwords, prevents duplicates, and enforces 30-min session timeout', async () => {
  const env = await createTestEnv();
  await env.init();

  const mismatch = await env.auth.registerCustomer({
    fullName: 'Test User',
    email: 'test@example.com',
    mobile: '9876543211',
    password: 'secret123',
    confirmPassword: 'different',
  });
  assert.equal(mismatch.ok, false);
  assert.match(mismatch.error, /do not match/i);

  const reg = await env.auth.registerCustomer({
    fullName: 'Test User',
    email: 'test@example.com',
    mobile: '9876543211',
    password: 'secret123',
    confirmPassword: 'secret123',
  });
  assert.equal(reg.ok, true);
  assert.equal(reg.message, 'Registration successful');

  // Verify password is stored hashed, never plain text
  const storedUser = env.db.read().users.find((u) => u.email === 'test@example.com');
  assert.ok(storedUser.password_hash);
  assert.notEqual(storedUser.password_hash, 'secret123');

  // Duplicate email rejected
  const dup = await env.auth.registerCustomer({
    fullName: 'Test User 2',
    email: 'test@example.com',
    mobile: '9876543212',
    password: 'secret123',
    confirmPassword: 'secret123',
  });
  assert.equal(dup.ok, false);
  assert.match(dup.error, /already registered/i);

  // Login and test 30-min inactivity expiry
  const login = await env.auth.loginCustomer({ email: 'test@example.com', password: 'secret123' });
  assert.equal(login.ok, true);
  assert.ok(env.auth.getCustomerSession(false).user);

  env.advanceMs(SESSION_TIMEOUT_MS + 1000);
  const expiredSession = env.auth.getCustomerSession(false);
  assert.equal(expiredSession.user, null);
  assert.equal(expiredSession.expired, true);
  assert.match(expiredSession.message, /Session expired/i);
});

test('3.2.2 & 3.2.3 Movie search and show timings hide already-started shows', async () => {
  const env = await createTestEnv(Date.parse('2026-12-02T14:00:00+05:30'));
  await env.init();

  const hindi = env.movies.searchMovies({ language: 'Hindi' });
  assert.ok(hindi.length >= 1);
  assert.ok(hindi.every((m) => m.language === 'Hindi'));

  const showsRes = env.movies.getMovieShows({ movieId: 'mov_1', showDate: '2026-12-02' });
  const allTimes = showsRes.theatreGroups.flatMap((g) => g.shows.map((s) => s.show_time));
  // 11:00 show has already started at 14:00 IST so must be hidden
  assert.equal(allTimes.includes('11:00'), false);
  assert.equal(allTimes.includes('18:30'), true);
});

test('3.2.4 & 3.2.5 Seat selection limits to 6 seats, holds for 10 mins, and prevents double-booking', async () => {
  const env = await createTestEnv(Date.parse('2026-12-02T10:00:00+05:30'));
  await env.init();

  const tooMany = env.booking.holdSeats({
    showId: 'shw_2',
    seatIds: ['scr_1_A1', 'scr_1_A2', 'scr_1_A3', 'scr_1_A4', 'scr_1_A5', 'scr_1_A6', 'scr_1_A7'],
    userId: 'usr_demo_1',
  });
  assert.equal(tooMany.ok, false);
  assert.match(tooMany.error, /More than 6 seats/i);

  const hold = env.booking.holdSeats({
    showId: 'shw_2',
    seatIds: ['scr_1_A1', 'scr_1_A2'],
    userId: 'usr_demo_1',
  });
  assert.equal(hold.ok, true);

  // Another user cannot hold the same seat while hold is active
  const conflict = env.booking.holdSeats({
    showId: 'shw_2',
    seatIds: ['scr_1_A2'],
    userId: 'usr_demo_2',
  });
  assert.equal(conflict.ok, false);
  assert.match(conflict.error, /already booked or held/i);

  // Advance 10 mins + 1s -> hold expires and user 2 can hold
  env.advanceMs(10 * 60 * 1000 + 1000);
  const afterExpiry = env.booking.holdSeats({
    showId: 'shw_2',
    seatIds: ['scr_1_A2'],
    userId: 'usr_demo_2',
  });
  assert.equal(afterExpiry.ok, true);
});

test('3.2.6 & 3.2.7 Coupons, card non-storage, safe payment retry, and QR e-ticket generation', async () => {
  const env = await createTestEnv(Date.parse('2026-12-02T10:00:00+05:30'));
  await env.init();

  const expiredCoupon = env.booking.validateCoupon({ code: 'EXPIRED10', subtotalAmount: 500 });
  assert.equal(expiredCoupon.ok, false);
  assert.match(expiredCoupon.error, /expired/i);

  env.booking.holdSeats({ showId: 'shw_2', seatIds: ['scr_1_B1', 'scr_1_B2'], userId: 'usr_demo_1' });
  const created = env.booking.createBooking({
    showId: 'shw_2',
    seatIds: ['scr_1_B1', 'scr_1_B2'],
    userId: 'usr_demo_1',
    couponCode: 'WELCOME50',
  });
  assert.equal(created.ok, true);
  assert.equal(created.booking.subtotal_amount, 520);
  assert.equal(created.booking.discount_amount, 50);
  assert.equal(created.booking.final_amount, 470);

  // Simulate payment failure -> booking fails but seats remain held for safe retry
  const failed = env.booking.processPayment({
    bookingId: created.booking.id,
    userId: 'usr_demo_1',
    method: 'CREDIT_CARD',
    details: { cardNumber: '4111111111119999', expiry: '12/29', cvv: '456' },
    simulateFailure: true,
  });
  assert.equal(failed.ok, false);
  assert.equal(failed.booking.status, 'Failed');
  assert.equal(failed.booking.canRetryPayment, true);

  // Verify raw card number and CVV are NEVER stored anywhere in DB
  const serializedDb = JSON.stringify(env.db.read());
  assert.equal(serializedDb.includes('4111111111119999'), false);
  assert.equal(serializedDb.includes('"456"'), false);

  // E-ticket must NOT be available before confirmation
  const noTicket = env.booking.getETicket(created.booking.id, 'usr_demo_1');
  assert.equal(noTicket.ok, false);

  // Retry payment without re-selecting seats -> succeeds
  const retried = env.booking.processPayment({
    bookingId: created.booking.id,
    userId: 'usr_demo_1',
    method: 'UPI',
    details: { upiId: 'avinash@okaxis' },
    simulateFailure: false,
  });
  assert.equal(retried.ok, true);
  assert.equal(retried.booking.status, 'Confirmed');

  const ticket = env.booking.getETicket(created.booking.id, 'usr_demo_1');
  assert.equal(ticket.ok, true);
  assert.ok(ticket.ticket.qrSvg.includes('<svg'));
  assert.ok(ticket.ticket.qrPayload.includes(retried.booking.booking_ref));
});

test('3.2.7 & 3.2.13 Counter cash payment confirmation and 60-min automatic expiry', async () => {
  const env = await createTestEnv(Date.parse('2026-12-02T10:00:00+05:30'));
  await env.init();

  // Confirm existing seeded counter booking bkg_seed_2 (show tomorrow 18:00)
  const confirmed = env.admin.confirmCounterPayment('bkg_seed_2');
  assert.equal(confirmed.ok, true);
  assert.equal(confirmed.booking.status, 'Confirmed');

  // Create another counter booking on shw_2 (today 18:30 -> counter deadline 17:30)
  env.booking.holdSeats({ showId: 'shw_2', seatIds: ['scr_1_E1'], userId: 'usr_demo_1' });
  const created = env.booking.createBooking({ showId: 'shw_2', seatIds: ['scr_1_E1'], userId: 'usr_demo_1' });
  const payCounter = env.booking.processPayment({
    bookingId: created.booking.id,
    userId: 'usr_demo_1',
    method: 'CASH_COUNTER',
  });
  assert.equal(payCounter.ok, true);
  assert.equal(payCounter.booking.status, 'Pending');

  // Advance past 17:30 IST -> booking must auto-cancel and admin confirmation must reject
  env.setNow(Date.parse('2026-12-02T17:31:00+05:30'));
  const expiredConfirm = env.admin.confirmCounterPayment(created.booking.id);
  assert.equal(expiredConfirm.ok, false);
  assert.match(expiredConfirm.error, /expired/i);

  const updated = env.booking.getBookingById(created.booking.id, 'usr_demo_1');
  assert.equal(updated.status, 'Cancelled');
});

test('3.2.10 Ticket cancellation allows full refund >= 2h before show and blocks < 2h', async () => {
  const env = await createTestEnv(Date.parse('2026-12-02T10:00:00+05:30'));
  await env.init();

  // Seeded confirmed booking bkg_seed_1 is tomorrow 18:00 -> > 2h ahead
  const cancelOk = env.booking.cancelBooking({ bookingId: 'bkg_seed_1', userId: 'usr_demo_1' });
  assert.equal(cancelOk.ok, true);
  assert.equal(cancelOk.refundAmount, 470);
  assert.equal(cancelOk.refundStatus, 'Refunded');
  assert.equal(cancelOk.booking.status, 'Cancelled');

  // Book shw_2 (18:30 today) and move clock to 17:00 (< 2 hours before 18:30)
  env.booking.holdSeats({ showId: 'shw_2', seatIds: ['scr_1_E2'], userId: 'usr_demo_1' });
  const b = env.booking.createBooking({ showId: 'shw_2', seatIds: ['scr_1_E2'], userId: 'usr_demo_1' });
  env.booking.processPayment({
    bookingId: b.booking.id,
    userId: 'usr_demo_1',
    method: 'UPI',
    details: { upiId: 'user@upi' },
  });

  const showStart = parseShowTimestamp('2026-12-02', '18:30');
  env.setNow(showStart - 90 * 60 * 1000); // 1.5h before show
  const cancelLate = env.booking.cancelBooking({ bookingId: b.booking.id, userId: 'usr_demo_1' });
  assert.equal(cancelLate.ok, false);
  assert.match(cancelLate.error, /Cancellation time is over/i);
});

test('3.2.12 Admin enforces show overlap clash checks and deletion protection', async () => {
  const env = await createTestEnv(Date.parse('2026-12-02T10:00:00+05:30'));
  await env.init();

  // shw_2 is mov_1 (148m) on scr_1 at 2026-12-02 18:30..20:58
  const clash = env.admin.saveShow({
    movie_id: 'mov_2',
    screen_id: 'scr_1',
    show_date: '2026-12-02',
    show_time: '19:30',
    ticket_price: 200,
  });
  assert.equal(clash.ok, false);
  assert.match(clash.error, /clashes/i);

  // Cannot delete mov_1 or shw_15 because bookings exist
  const delMovie = env.admin.deleteMovie('mov_1');
  assert.equal(delMovie.ok, false);
  assert.match(delMovie.error, /bookings exist/i);

  const delShow = env.admin.deleteShow('shw_15');
  assert.equal(delShow.ok, false);
  assert.match(delShow.error, /bookings exist/i);
});
