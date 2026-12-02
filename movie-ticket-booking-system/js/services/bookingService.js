/**
 * Booking, Seat Selection, Coupons, Payment, E-Ticket, History & Cancellation Service
 * Implements SRS 3.2.4, 3.2.5, 3.2.6, 3.2.7, 3.2.8, 3.2.9, 3.2.10.
 */

import { generateId, generateReference } from '../utils/crypto.js';
import { COUNTER_CUTOFF_MS, SEAT_HOLD_DURATION_MS } from '../models/storage.js';
import {
  formatDateDisplay,
  formatINR,
  formatTime12h,
  parseShowTimestamp,
  toISTDateString,
} from '../utils/validators.js';
import { generateQrSvg } from '../utils/qr.js';

export const MAX_SEATS_PER_BOOKING = 6; // SRS 3.2.4
export const CANCELLATION_CUTOFF_MS = 2 * 60 * 60 * 1000; // 2 hours before show (SRS 3.2.10)

export const PAYMENT_METHODS = [
  { id: 'CASH_COUNTER', label: 'Cash at Theatre Counter', subtitle: 'Pay cash before 60 mins of showtime' },
  { id: 'UPI', label: 'UPI', subtitle: 'GPay, PhonePe, Paytm, BHIM' },
  { id: 'DEBIT_CARD', label: 'Debit Card', subtitle: 'Visa, Mastercard, RuPay' },
  { id: 'CREDIT_CARD', label: 'Credit Card', subtitle: 'Instant card checkout' },
  { id: 'NET_BANKING', label: 'Net Banking', subtitle: 'All major Indian banks' },
  { id: 'MOBILE_WALLET', label: 'Mobile Wallet', subtitle: 'Paytm, Amazon Pay, PhonePe Wallet' },
];

export class BookingService {
  /**
   * @param {import('../models/storage.js').Database} db
   */
  constructor(db) {
    this.db = db;
  }

  /**
   * Returns complete seat layout and live availability for a show (SRS 3.2.4).
   * @param {string} showId
   * @param {string|null} [userId]
   * @returns {{ok: boolean, error?: string, show?: object, movie?: object, theatre?: object, screen?: object, rows?: Array<object>, activeHoldExpiresAt?: number|null}}
   */
  getSeatLayout(showId, userId = null) {
    const data = this.db.read();
    const show = data.shows.find((s) => s.id === showId && s.status === 'Active');
    if (!show) return { ok: false, error: 'Show not found.' };

    const startTs = parseShowTimestamp(show.show_date, show.show_time);
    if (startTs <= this.db.now()) {
      return { ok: false, error: 'Show has already started.' };
    }

    const movie = data.movies.find((m) => m.id === show.movie_id);
    const screen = data.screens.find((sc) => sc.id === show.screen_id);
    const theatre = screen ? data.theatres.find((t) => t.id === screen.theatre_id) : null;
    if (!movie || !screen || !theatre) {
      return { ok: false, error: 'Show configuration incomplete.' };
    }

    const activeBookingIds = new Set(
      data.bookings
        .filter((b) => b.show_id === showId && (b.status === 'Confirmed' || b.status === 'Pending'))
        .map((b) => b.id)
    );
    const bookedSeatIds = new Set(
      data.booking_seats.filter((bs) => activeBookingIds.has(bs.booking_id)).map((bs) => bs.seat_id)
    );

    const now = this.db.now();
    const holdBySeatId = new Map();
    let userHoldExpiresAt = null;
    for (const h of data.seat_holds) {
      if (h.show_id === showId && h.expires_at > now) {
        holdBySeatId.set(h.seat_id, h);
        if (userId && h.user_id === userId) {
          userHoldExpiresAt = Math.max(userHoldExpiresAt || 0, h.expires_at);
        }
      }
    }

    const screenSeats = data.seats
      .filter((s) => s.screen_id === screen.id)
      .sort((a, b) => a.row_label.localeCompare(b.row_label) || a.seat_number - b.seat_number);

    const rowsMap = new Map();
    for (const seat of screenSeats) {
      const hold = holdBySeatId.get(seat.id);
      let state = 'available';
      if (bookedSeatIds.has(seat.id)) {
        state = 'booked';
      } else if (hold) {
        state = userId && hold.user_id === userId ? 'held_self' : 'held_other';
      }

      if (!rowsMap.has(seat.row_label)) {
        rowsMap.set(seat.row_label, { rowLabel: seat.row_label, category: seat.category, seats: [] });
      }
      rowsMap.get(seat.row_label).seats.push({
        ...seat,
        price: show.ticket_price + (seat.price_offset || 0),
        state,
      });
    }

    return {
      ok: true,
      show,
      movie,
      theatre,
      screen,
      rows: Array.from(rowsMap.values()),
      activeHoldExpiresAt: userHoldExpiresAt,
    };
  }

  /**
   * Holds up to 6 seats for 10 minutes for a logged-in customer (SRS 3.2.4).
   * @param {{showId: string, seatIds: string[], userId: string}} params
   * @returns {{ok: boolean, error?: string, expiresAt?: number, seats?: Array<object>, subtotal?: number}}
   */
  holdSeats({ showId, seatIds, userId }) {
    if (!userId) return { ok: false, error: 'Please log in to select and hold seats.' };
    const uniqueSeatIds = [...new Set(seatIds || [])];
    if (uniqueSeatIds.length === 0) {
      return { ok: false, error: 'Please select at least 1 seat.' };
    }
    if (uniqueSeatIds.length > MAX_SEATS_PER_BOOKING) {
      return { ok: false, error: 'More than 6 seats selected.' };
    }

    try {
      return this.db.transaction((draft) => {
        const now = this.db.now();
        const show = draft.shows.find((s) => s.id === showId && s.status === 'Active');
        if (!show) throw new Error('Show not found.');
        if (parseShowTimestamp(show.show_date, show.show_time) <= now) {
          throw new Error('Show has already started.');
        }

        const screenSeats = new Map(
          draft.seats.filter((s) => s.screen_id === show.screen_id).map((s) => [s.id, s])
        );

        const activeBookingIds = new Set(
          draft.bookings
            .filter((b) => b.show_id === showId && (b.status === 'Confirmed' || b.status === 'Pending'))
            .map((b) => b.id)
        );
        const bookedSeatIds = new Set(
          draft.booking_seats.filter((bs) => activeBookingIds.has(bs.booking_id)).map((bs) => bs.seat_id)
        );
        const otherHeldIds = new Set(
          draft.seat_holds
            .filter((h) => h.show_id === showId && h.expires_at > now && h.user_id !== userId)
            .map((h) => h.seat_id)
        );

        const selectedSeats = [];
        let subtotal = 0;
        for (const sid of uniqueSeatIds) {
          const seat = screenSeats.get(sid);
          if (!seat) throw new Error('Invalid seat selected.');
          if (bookedSeatIds.has(sid) || otherHeldIds.has(sid)) {
            throw new Error('Seat already booked or held by another customer.');
          }
          const price = show.ticket_price + (seat.price_offset || 0);
          subtotal += price;
          selectedSeats.push({ ...seat, price });
        }

        // Replace existing holds for this user & show
        draft.seat_holds = draft.seat_holds.filter(
          (h) => !(h.show_id === showId && h.user_id === userId)
        );

        const expiresAt = now + SEAT_HOLD_DURATION_MS;
        for (const seat of selectedSeats) {
          draft.seat_holds.push({
            id: generateId('hold'),
            show_id: showId,
            seat_id: seat.id,
            user_id: userId,
            expires_at: expiresAt,
          });
        }

        return { ok: true, expiresAt, seats: selectedSeats, subtotal };
      });
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  /**
   * Validates a discount coupon and computes discount amount (SRS 3.2.6).
   * @param {{code: string, subtotalAmount: number}} params
   * @returns {{ok: boolean, error?: string, coupon?: object, discountAmount?: number, finalAmount?: number}}
   */
  validateCoupon({ code, subtotalAmount }) {
    const cleanCode = String(code || '').trim().toUpperCase();
    if (!cleanCode) {
      return { ok: false, error: 'Please enter a coupon code.' };
    }
    const data = this.db.read();
    const coupon = data.coupons.find((c) => c.code.toUpperCase() === cleanCode);
    if (!coupon) {
      return { ok: false, error: 'Invalid coupon code.' };
    }
    const todayIST = toISTDateString(this.db.now());
    if (coupon.valid_until && todayIST > coupon.valid_until) {
      return { ok: false, error: 'Coupon expired.' };
    }
    if (!coupon.is_active) {
      return { ok: false, error: 'Coupon cannot be used for this booking.' };
    }
    if (subtotalAmount < (coupon.min_amount || 0)) {
      return {
        ok: false,
        error: `Coupon cannot be used for this booking (minimum order ${formatINR(coupon.min_amount)}).`,
      };
    }

    let discountAmount = 0;
    if (coupon.discount_type === 'PERCENT') {
      discountAmount = Math.round((subtotalAmount * coupon.discount_value) / 100);
    } else {
      discountAmount = Number(coupon.discount_value || 0);
    }
    discountAmount = Math.max(0, Math.min(subtotalAmount, discountAmount));
    const finalAmount = subtotalAmount - discountAmount;

    return { ok: true, coupon, discountAmount, finalAmount };
  }

  /**
   * Applies or clears a coupon on an existing Pending/Failed booking before payment.
   * @param {{bookingId: string, userId: string, couponCode: string|null}} params
   * @returns {{ok: boolean, error?: string, message?: string, booking?: object}}
   */
  applyCouponToBooking({ bookingId, userId, couponCode }) {
    try {
      return this.db.transaction((draft) => {
        const booking = draft.bookings.find((b) => b.id === bookingId && b.user_id === userId);
        if (!booking) throw new Error('Booking not found.');
        if (booking.status === 'Confirmed' || booking.status === 'Cancelled') {
          throw new Error('Coupon cannot be changed for this booking.');
        }

        if (!couponCode || !String(couponCode).trim()) {
          booking.coupon_code = null;
          booking.discount_amount = 0;
          booking.final_amount = booking.subtotal_amount;
          booking.updated_at = this.db.now();
          return {
            ok: true,
            message: 'Coupon removed.',
            booking: this.getBookingDetailsFromData(draft, booking.id),
          };
        }

        const cRes = this.validateCoupon({
          code: couponCode,
          subtotalAmount: booking.subtotal_amount,
        });
        if (!cRes.ok) throw new Error(cRes.error);

        booking.coupon_code = cRes.coupon.code;
        booking.discount_amount = cRes.discountAmount;
        booking.final_amount = cRes.finalAmount;
        booking.updated_at = this.db.now();

        return {
          ok: true,
          message: `Coupon ${cRes.coupon.code} applied! Saved ${formatINR(cRes.discountAmount)}.`,
          booking: this.getBookingDetailsFromData(draft, booking.id),
        };
      });
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  /**
   * Creates a Pending booking for currently held seats (SRS 3.2.5).
   * @param {{showId: string, seatIds: string[], userId: string, couponCode?: string|null}} params
   * @returns {{ok: boolean, error?: string, booking?: object}}
   */
  createBooking({ showId, seatIds, userId, couponCode = null }) {
    if (!userId) return { ok: false, error: 'Please log in to create a booking.' };
    const uniqueSeatIds = [...new Set(seatIds || [])];
    if (uniqueSeatIds.length === 0) return { ok: false, error: 'No seats selected.' };
    if (uniqueSeatIds.length > MAX_SEATS_PER_BOOKING) return { ok: false, error: 'More than 6 seats selected.' };

    try {
      return this.db.transaction((draft) => {
        const now = this.db.now();
        const show = draft.shows.find((s) => s.id === showId && s.status === 'Active');
        if (!show) throw new Error('Show not found.');
        if (parseShowTimestamp(show.show_date, show.show_time) <= now) {
          throw new Error('Show has already started.');
        }

        // Verify seats are still held by this user and not expired
        const userHolds = draft.seat_holds.filter(
          (h) => h.show_id === showId && h.user_id === userId && h.expires_at > now
        );
        const heldMap = new Map(userHolds.map((h) => [h.seat_id, h]));
        for (const sid of uniqueSeatIds) {
          if (!heldMap.has(sid)) {
            throw new Error('Seat hold expired, please select seats again.');
          }
        }

        // Verify no active booking holds these seats (double-booking guard)
        const activeBookingIds = new Set(
          draft.bookings
            .filter((b) => b.show_id === showId && (b.status === 'Confirmed' || b.status === 'Pending'))
            .map((b) => b.id)
        );
        const takenSeatIds = new Set(
          draft.booking_seats.filter((bs) => activeBookingIds.has(bs.booking_id)).map((bs) => bs.seat_id)
        );
        for (const sid of uniqueSeatIds) {
          if (takenSeatIds.has(sid)) {
            throw new Error('Seat no longer available at confirmation.');
          }
        }

        const seatMap = new Map(draft.seats.map((s) => [s.id, s]));
        let subtotal = 0;
        const resolvedSeats = uniqueSeatIds.map((sid) => {
          const seat = seatMap.get(sid);
          if (!seat) throw new Error('Invalid seat selected.');
          const price = show.ticket_price + (seat.price_offset || 0);
          subtotal += price;
          return { seat, price };
        });

        let discountAmount = 0;
        let appliedCoupon = null;
        if (couponCode && String(couponCode).trim()) {
          const cRes = this.validateCoupon({ code: couponCode, subtotalAmount: subtotal });
          if (!cRes.ok) throw new Error(cRes.error);
          discountAmount = cRes.discountAmount;
          appliedCoupon = cRes.coupon.code;
        }

        const finalAmount = subtotal - discountAmount;
        const holdExpiresAt = Math.min(...uniqueSeatIds.map((sid) => heldMap.get(sid).expires_at));

        const booking = {
          id: generateId('bkg'),
          booking_ref: generateReference('MTBS'),
          user_id: userId,
          show_id: showId,
          coupon_code: appliedCoupon,
          subtotal_amount: subtotal,
          discount_amount: discountAmount,
          final_amount: finalAmount,
          status: 'Pending',
          payment_method: null,
          hold_expires_at: holdExpiresAt,
          counter_deadline_at: null,
          created_at: now,
          updated_at: now,
        };
        draft.bookings.push(booking);

        for (const { seat, price } of resolvedSeats) {
          draft.booking_seats.push({
            id: generateId('bs'),
            booking_id: booking.id,
            show_id: showId,
            seat_id: seat.id,
            seat_code: seat.seat_code,
            seat_price: price,
          });
        }

        this.db.logger.info('Booking', `Created pending booking ${booking.booking_ref} for ${uniqueSeatIds.length} seat(s).`);
        return { ok: true, booking: this.getBookingDetailsFromData(draft, booking.id) };
      });
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  /**
   * Validates payment fields without storing sensitive card data (SRS 3.2.7, 3.3.6).
   * @param {string} method
   * @param {object} details
   * @returns {{ok: boolean, error?: string, summary?: string}}
   */
  _validatePaymentDetails(method, details = {}) {
    switch (method) {
      case 'CASH_COUNTER':
        return { ok: true, summary: 'Cash at Theatre Counter' };
      case 'UPI': {
        const upiId = String(details.upiId || '').trim();
        if (!/^[\w.\-]{2,}@[a-zA-Z]{2,}$/.test(upiId)) {
          return { ok: false, error: 'Please enter a valid UPI ID (e.g. name@okaxis).' };
        }
        return { ok: true, summary: `UPI (${upiId})` };
      }
      case 'DEBIT_CARD':
      case 'CREDIT_CARD': {
        const digits = String(details.cardNumber || '').replace(/\s+/g, '');
        const expiry = String(details.expiry || '').trim();
        const cvv = String(details.cvv || '').trim();
        if (!/^\d{16}$/.test(digits)) {
          return { ok: false, error: 'Please enter a valid 16-digit card number.' };
        }
        if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(expiry)) {
          return { ok: false, error: 'Please enter card expiry in MM/YY format.' };
        }
        if (!/^\d{3,4}$/.test(cvv)) {
          return { ok: false, error: 'Please enter a valid 3 or 4 digit CVV.' };
        }
        // Card number & CVV are NEVER stored (SRS 3.2.7, 3.3.6)
        const label = method === 'CREDIT_CARD' ? 'Credit Card' : 'Debit Card';
        return { ok: true, summary: `${label} ending •••• ${digits.slice(-4)}` };
      }
      case 'NET_BANKING': {
        const bank = String(details.bank || '').trim();
        if (!bank) return { ok: false, error: 'Please select your bank.' };
        return { ok: true, summary: `Net Banking (${bank})` };
      }
      case 'MOBILE_WALLET': {
        const wallet = String(details.wallet || '').trim();
        if (!wallet) return { ok: false, error: 'Please select a mobile wallet.' };
        return { ok: true, summary: `Wallet (${wallet})` };
      }
      default:
        return { ok: false, error: 'Unsupported payment method.' };
    }
  }

  /**
   * Processes online or counter payment for a booking, supporting safe retry on failure (SRS 3.2.7).
   * @param {{bookingId: string, userId: string, method: string, details?: object, simulateFailure?: boolean, simulateEmailFailure?: boolean}} params
   * @returns {{ok: boolean, error?: string, emailWarning?: string, booking?: object, payment?: object}}
   */
  processPayment({
    bookingId,
    userId,
    method,
    details = {},
    simulateFailure = false,
    simulateEmailFailure = false,
  }) {
    const validation = this._validatePaymentDetails(method, details);
    if (!validation.ok) return { ok: false, error: validation.error };

    try {
      return this.db.transaction((draft) => {
        const now = this.db.now();
        const booking = draft.bookings.find((b) => b.id === bookingId && b.user_id === userId);
        if (!booking) throw new Error('Booking not found.');
        if (booking.status === 'Confirmed') throw new Error('Booking is already confirmed.');
        if (booking.status === 'Cancelled') throw new Error('Booking has been cancelled.');

        const show = draft.shows.find((s) => s.id === booking.show_id);
        if (!show) throw new Error('Show not found.');
        const showStart = parseShowTimestamp(show.show_date, show.show_time);
        if (showStart <= now) throw new Error('Show has already started.');

        // Verify seat hold is still valid for this user (even if retrying after Failed payment)
        const bookedSeats = draft.booking_seats.filter((bs) => bs.booking_id === booking.id);
        const userHolds = new Set(
          draft.seat_holds
            .filter((h) => h.show_id === booking.show_id && h.user_id === userId && h.expires_at > now)
            .map((h) => h.seat_id)
        );
        const holdValid = bookedSeats.every((bs) => userHolds.has(bs.seat_id));
        if (!holdValid && !(booking.status === 'Pending' && booking.hold_expires_at > now)) {
          throw new Error('Payment attempted after the seat hold expired.');
        }

        // Double-booking atomic check against other Confirmed/Pending bookings
        const otherActiveIds = new Set(
          draft.bookings
            .filter(
              (b) =>
                b.id !== booking.id &&
                b.show_id === booking.show_id &&
                (b.status === 'Confirmed' || b.status === 'Pending')
            )
            .map((b) => b.id)
        );
        const otherTakenSeats = new Set(
          draft.booking_seats.filter((bs) => otherActiveIds.has(bs.booking_id)).map((bs) => bs.seat_id)
        );
        for (const bs of bookedSeats) {
          if (otherTakenSeats.has(bs.seat_id)) {
            throw new Error('Seat no longer available at confirmation.');
          }
        }

        // Counter cash payment flow (SRS 3.2.7)
        if (method === 'CASH_COUNTER') {
          const deadline = showStart - COUNTER_CUTOFF_MS;
          if (now >= deadline) {
            throw new Error('Counter payment closes 60 minutes before show start. Please choose online payment.');
          }
          booking.status = 'Pending';
          booking.payment_method = 'CASH_COUNTER';
          booking.hold_expires_at = null;
          booking.counter_deadline_at = deadline;
          booking.updated_at = now;

          // Release temporary hold because booking_seats now lock the seats until counter deadline
          const bookedIds = new Set(bookedSeats.map((bs) => bs.seat_id));
          draft.seat_holds = draft.seat_holds.filter(
            (h) => !(h.show_id === booking.show_id && h.user_id === userId && bookedIds.has(h.seat_id))
          );

          const payment = {
            id: generateId('pay'),
            booking_id: booking.id,
            transaction_ref: generateReference('CTR'),
            method: 'CASH_COUNTER',
            amount: booking.final_amount,
            status: 'Pending',
            refund_amount: 0,
            details_summary: validation.summary,
            created_at: now,
            updated_at: now,
          };
          draft.payments.push(payment);
          this.db.logger.info('Payment', `Counter payment slip generated for ${booking.booking_ref}.`);
          return {
            ok: true,
            booking: this.getBookingDetailsFromData(draft, booking.id),
            payment,
          };
        }

        // Online payment simulation
        if (simulateFailure) {
          booking.status = 'Failed';
          booking.payment_method = method;
          booking.updated_at = now;

          const failedPayment = {
            id: generateId('pay'),
            booking_id: booking.id,
            transaction_ref: generateReference('TXN'),
            method,
            amount: booking.final_amount,
            status: 'Failed',
            refund_amount: 0,
            details_summary: `${validation.summary} — Declined by payment gateway`,
            created_at: now,
            updated_at: now,
          };
          draft.payments.push(failedPayment);
          this.db.logger.warn('Payment', `Payment failed for ${booking.booking_ref} (${method}). Seat hold retained for retry.`);
          return {
            ok: false,
            error: 'Payment failed or declined. Your seats are still held — you can retry payment without re-selecting seats.',
            booking: this.getBookingDetailsFromData(draft, booking.id),
            payment: failedPayment,
          };
        }

        // Online payment success
        booking.status = 'Confirmed';
        booking.payment_method = method;
        booking.hold_expires_at = null;
        booking.counter_deadline_at = null;
        booking.updated_at = now;

        const bookedIds = new Set(bookedSeats.map((bs) => bs.seat_id));
        draft.seat_holds = draft.seat_holds.filter(
          (h) => !(h.show_id === booking.show_id && h.user_id === userId && bookedIds.has(h.seat_id))
        );

        const payment = {
          id: generateId('pay'),
          booking_id: booking.id,
          transaction_ref: generateReference('TXN'),
          method,
          amount: booking.final_amount,
          status: 'Success',
          refund_amount: 0,
          details_summary: validation.summary,
          created_at: now,
          updated_at: now,
        };
        draft.payments.push(payment);

        const enriched = this.getBookingDetailsFromData(draft, booking.id);
        const emailResult = this._dispatchETicketEmail(draft, enriched, simulateEmailFailure);
        this.db.logger.info('Payment', `Online payment succeeded for ${booking.booking_ref} (${payment.transaction_ref}).`);

        return {
          ok: true,
          booking: enriched,
          payment,
          emailWarning: emailResult.ok ? null : 'E-mail could not be sent; the ticket remains available for download.',
        };
      });
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  /**
   * Simulates sending the QR e-ticket over SMTP (SRS 3.2.8).
   * @param {object} draft
   * @param {object} enrichedBooking
   * @param {boolean} [simulateError]
   */
  _dispatchETicketEmail(draft, enrichedBooking, simulateError = false) {
    const now = this.db.now();
    const user = draft.users.find((u) => u.id === enrichedBooking.user_id);
    if (!user) return { ok: false };

    if (simulateError) {
      draft.emails.unshift({
        id: generateId('eml'),
        to_email: user.email,
        subject: `MTBS E-Ticket: ${enrichedBooking.movie.title} (${enrichedBooking.booking_ref})`,
        booking_ref: enrichedBooking.booking_ref,
        body_html: '<p>SMTP delivery failed.</p>',
        status: 'Failed',
        sent_at: now,
      });
      this.db.logger.warn('Email', `SMTP delivery failed for ${enrichedBooking.booking_ref}.`);
      return { ok: false };
    }

    draft.emails.unshift({
      id: generateId('eml'),
      to_email: user.email,
      subject: `MTBS E-Ticket: ${enrichedBooking.movie.title} (${enrichedBooking.booking_ref})`,
      booking_ref: enrichedBooking.booking_ref,
      body_html: `
        <div style="font-family:sans-serif;line-height:1.5">
          <h3>Your Movie Ticket is Confirmed!</h3>
          <p>Hi ${user.full_name},</p>
          <p><strong>Booking Ref:</strong> ${enrichedBooking.booking_ref}</p>
          <p><strong>Movie:</strong> ${enrichedBooking.movie.title} (${enrichedBooking.movie.language})</p>
          <p><strong>Theatre:</strong> ${enrichedBooking.theatre.name} — ${enrichedBooking.screen.name}</p>
          <p><strong>Showtime:</strong> ${formatDateDisplay(enrichedBooking.show.show_date)} at ${formatTime12h(enrichedBooking.show.show_time)}</p>
          <p><strong>Seats:</strong> ${enrichedBooking.seatCodes.join(', ')}</p>
          <p><strong>Total Paid:</strong> ${formatINR(enrichedBooking.final_amount)} (Convenience Fee: ₹0)</p>
          <p>Present the attached QR code at the theatre entrance.</p>
        </div>
      `,
      status: 'Sent',
      sent_at: now,
    });
    return { ok: true };
  }

  /**
   * Resends e-ticket email on demand from the E-Ticket page.
   * @param {string} bookingId
   * @param {string} userId
   * @param {boolean} [simulateFailure]
   */
  resendETicketEmail(bookingId, userId, simulateFailure = false) {
    try {
      return this.db.transaction((draft) => {
        const booking = draft.bookings.find((b) => b.id === bookingId && b.user_id === userId);
        if (!booking || booking.status !== 'Confirmed') {
          throw new Error('E-ticket is not available for pending or cancelled bookings.');
        }
        const enriched = this.getBookingDetailsFromData(draft, booking.id);
        const res = this._dispatchETicketEmail(draft, enriched, simulateFailure);
        if (!res.ok) {
          return { ok: false, error: 'E-mail could not be sent; the ticket remains available for download.' };
        }
        return { ok: true, message: `E-ticket sent to ${enriched.customer?.email || 'your email'}.` };
      });
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  /**
   * Generates QR E-Ticket payload & SVG for a Confirmed booking (SRS 3.2.8).
   * @param {string} bookingId
   * @param {string|null} [userId]
   * @returns {{ok: boolean, error?: string, ticket?: object}}
   */
  getETicket(bookingId, userId = null) {
    const data = this.db.read();
    const booking = data.bookings.find((b) => b.id === bookingId && (!userId || b.user_id === userId));
    if (!booking) return { ok: false, error: 'Booking not found.' };
    if (booking.status !== 'Confirmed') {
      return { ok: false, error: 'E-ticket is not available for pending or cancelled bookings.' };
    }
    const enriched = this.getBookingDetailsFromData(data, booking.id);
    const qrPayload = [
      'MTBS-ETICKET',
      `REF:${enriched.booking_ref}`,
      `MOVIE:${enriched.movie.title}`,
      `THEATRE:${enriched.theatre.name}`,
      `SCREEN:${enriched.screen.name}`,
      `DATE:${enriched.show.show_date}`,
      `TIME:${enriched.show.show_time}`,
      `SEATS:${enriched.seatCodes.join(',')}`,
      `PAID:INR ${enriched.final_amount}`,
      'STATUS:CONFIRMED',
    ].join('|');

    const qrSvg = generateQrSvg(qrPayload, 4, 2);
    return {
      ok: true,
      ticket: {
        ...enriched,
        qrPayload,
        qrSvg,
      },
    };
  }

  /**
   * Lists customer's bookings newest first (SRS 3.2.9).
   * @param {string} userId
   * @returns {Array<object>}
   */
  getBookingHistory(userId) {
    const data = this.db.read();
    return data.bookings
      .filter((b) => b.user_id === userId)
      .sort((a, b) => b.created_at - a.created_at)
      .map((b) => this.getBookingDetailsFromData(data, b.id));
  }

  /**
   * Returns a single enriched booking for a customer.
   * @param {string} bookingId
   * @param {string|null} [userId]
   */
  getBookingById(bookingId, userId = null) {
    const data = this.db.read();
    const b = data.bookings.find((item) => item.id === bookingId && (!userId || item.user_id === userId));
    if (!b) return null;
    return this.getBookingDetailsFromData(data, b.id);
  }

  /**
   * Cancels a Confirmed (2-hr cutoff) or Pending counter booking and processes refund (SRS 3.2.10).
   * @param {{bookingId: string, userId: string}} params
   * @returns {{ok: boolean, error?: string, refundAmount?: number, refundStatus?: string, booking?: object}}
   */
  cancelBooking({ bookingId, userId }) {
    try {
      return this.db.transaction((draft) => {
        const now = this.db.now();
        const booking = draft.bookings.find((b) => b.id === bookingId && b.user_id === userId);
        if (!booking) throw new Error('Booking not found.');
        if (booking.status === 'Cancelled') throw new Error('Booking is already cancelled.');
        if (booking.status === 'Failed') throw new Error('Failed bookings do not need cancellation.');

        const show = draft.shows.find((s) => s.id === booking.show_id);
        if (!show) throw new Error('Show not found.');
        const showStart = parseShowTimestamp(show.show_date, show.show_time);

        if (booking.status === 'Confirmed') {
          // SRS 3.2.10: allow cancellation up to 2 hours before show starts
          if (showStart - now < CANCELLATION_CUTOFF_MS) {
            throw new Error('Cancellation time is over (must cancel at least 2 hours before showtime).');
          }
          booking.status = 'Cancelled';
          booking.updated_at = now;

          let refundAmount = booking.final_amount;
          let refundStatus = 'Refunded';
          const successPayment = [...draft.payments]
            .reverse()
            .find((p) => p.booking_id === booking.id && p.status === 'Success');
          if (successPayment) {
            successPayment.status = 'Refunded';
            successPayment.refund_amount = booking.final_amount;
            successPayment.updated_at = now;
          }

          this.db.logger.info('Cancellation', `Cancelled ${booking.booking_ref}; refunded ${formatINR(refundAmount)}.`);
          return {
            ok: true,
            refundAmount,
            refundStatus,
            booking: this.getBookingDetailsFromData(draft, booking.id),
          };
        }

        // Pending counter payment booking: cancel without refund
        if (booking.status === 'Pending') {
          booking.status = 'Cancelled';
          booking.updated_at = now;
          for (const p of draft.payments) {
            if (p.booking_id === booking.id && p.status === 'Pending') {
              p.status = 'Cancelled';
              p.updated_at = now;
            }
          }
          // Release any lingering seat holds just in case
          draft.seat_holds = draft.seat_holds.filter(
            (h) => !(h.show_id === booking.show_id && h.user_id === userId)
          );
          this.db.logger.info('Cancellation', `Cancelled pending booking ${booking.booking_ref}.`);
          return {
            ok: true,
            refundAmount: 0,
            refundStatus: 'Not Applicable (Counter Payment Pending)',
            booking: this.getBookingDetailsFromData(draft, booking.id),
          };
        }

        throw new Error('Booking cannot be cancelled.');
      });
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  /**
   * Lists simulated sent emails (optionally filtered by user email).
   * @param {string|null} [email]
   */
  getSentEmails(email = null) {
    const data = this.db.read();
    const list = data.emails || [];
    if (!email) return list;
    return list.filter((e) => e.to_email.toLowerCase() === email.toLowerCase());
  }

  /**
   * Helper to hydrate a booking record with movie, theatre, screen, show, seats, payment & customer.
   * @param {object} data
   * @param {string} bookingId
   */
  getBookingDetailsFromData(data, bookingId) {
    const booking = data.bookings.find((b) => b.id === bookingId);
    if (!booking) return null;
    const show = data.shows.find((s) => s.id === booking.show_id) || {};
    const movie = data.movies.find((m) => m.id === show.movie_id) || {};
    const screen = data.screens.find((sc) => sc.id === show.screen_id) || {};
    const theatre = data.theatres.find((t) => t.id === screen.theatre_id) || {};
    const seats = data.booking_seats.filter((bs) => bs.booking_id === booking.id);
    const payment = [...data.payments].reverse().find((p) => p.booking_id === booking.id) || null;
    const customer = data.users.find((u) => u.id === booking.user_id) || null;
    const now = this.db.now();
    const showStart = show.show_date && show.show_time ? parseShowTimestamp(show.show_date, show.show_time) : 0;

    // Can retry failed online booking if hold is still alive
    const userHolds = new Set(
      (data.seat_holds || [])
        .filter((h) => h.show_id === booking.show_id && h.user_id === booking.user_id && h.expires_at > now)
        .map((h) => h.seat_id)
    );
    const canRetryPayment =
      booking.status === 'Failed' &&
      seats.length > 0 &&
      seats.every((s) => userHolds.has(s.seat_id)) &&
      showStart > now;

    const canCancel =
      (booking.status === 'Confirmed' && showStart - now >= CANCELLATION_CUTOFF_MS) ||
      (booking.status === 'Pending' && showStart > now);

    return {
      ...booking,
      show,
      movie,
      screen,
      theatre,
      seats,
      seatCodes: seats.map((s) => s.seat_code),
      payment,
      customer: customer
        ? { id: customer.id, full_name: customer.full_name, email: customer.email, mobile: customer.mobile }
        : null,
      canRetryPayment,
      canCancel,
      showStartTs: showStart,
    };
  }
}
