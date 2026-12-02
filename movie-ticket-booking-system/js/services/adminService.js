/**
 * Administrator & Counter Staff Management Service (SRS 3.2.11, 3.2.12, 3.2.13).
 * Enforces show time clash checks, deletion protection when bookings exist,
 * counter cash confirmation with 60-minute expiry check, and revenue reporting.
 */

import { generateId, generateReference } from '../utils/crypto.js';
import { buildScreenSeats } from '../models/schema.js';
import { COUNTER_CUTOFF_MS } from '../models/storage.js';
import { parseShowTimestamp } from '../utils/validators.js';

export class AdminService {
  /**
   * @param {import('../models/storage.js').Database} db
   * @param {import('./bookingService.js').BookingService} bookingService
   */
  constructor(db, bookingService) {
    this.db = db;
    this.bookingService = bookingService;
  }

  /* ==================== MOVIES CRUD ==================== */

  getAllMovies() {
    return [...this.db.read().movies].sort((a, b) => b.created_at - a.created_at);
  }

  saveMovie({ id = null, title, language, genre, duration_minutes, description, certificate = 'UA', rating = '8.0', status = 'Active', poster_gradient }) {
    const cleanTitle = String(title || '').trim();
    const cleanLang = String(language || '').trim();
    const cleanGenre = String(genre || '').trim();
    const duration = Number(duration_minutes);
    const cleanDesc = String(description || '').trim();

    if (!cleanTitle || !cleanLang || !cleanGenre || !duration || duration <= 0 || !cleanDesc) {
      return { ok: false, error: 'Mandatory data missing.' };
    }

    try {
      return this.db.transaction((draft) => {
        if (id) {
          const movie = draft.movies.find((m) => m.id === id);
          if (!movie) throw new Error('Movie not found.');
          Object.assign(movie, {
            title: cleanTitle,
            language: cleanLang,
            genre: cleanGenre,
            duration_minutes: duration,
            description: cleanDesc,
            certificate,
            rating,
            status,
            poster_gradient: poster_gradient || movie.poster_gradient,
          });
          this.db.logger.info('Admin', `Updated movie: ${cleanTitle}`);
          return { ok: true, movie, message: 'Movie updated successfully.' };
        }

        const movie = {
          id: generateId('mov'),
          title: cleanTitle,
          language: cleanLang,
          genre: cleanGenre,
          duration_minutes: duration,
          description: cleanDesc,
          certificate,
          rating,
          status,
          poster_gradient: poster_gradient || 'linear-gradient(135deg, #1e293b 0%, #2563eb 55%, #38bdf8 100%)',
          created_at: this.db.now(),
        };
        draft.movies.push(movie);
        this.db.logger.info('Admin', `Added movie: ${cleanTitle}`);
        return { ok: true, movie, message: 'Movie added successfully.' };
      });
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  deleteMovie(movieId) {
    try {
      return this.db.transaction((draft) => {
        const showIds = new Set(draft.shows.filter((s) => s.movie_id === movieId).map((s) => s.id));
        const hasBookings = draft.bookings.some((b) => showIds.has(b.show_id));
        if (hasBookings) {
          throw new Error('Item cannot be deleted because bookings exist.');
        }
        draft.shows = draft.shows.filter((s) => s.movie_id !== movieId);
        draft.movies = draft.movies.filter((m) => m.id !== movieId);
        this.db.logger.info('Admin', `Deleted movie ${movieId}`);
        return { ok: true, message: 'Movie deleted successfully.' };
      });
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  /* ==================== THEATRES & SCREENS CRUD ==================== */

  getAllTheatresWithScreens() {
    const data = this.db.read();
    return data.theatres.map((t) => ({
      ...t,
      screens: data.screens
        .filter((s) => s.theatre_id === t.id)
        .map((sc) => ({
          ...sc,
          seatCount: data.seats.filter((seat) => seat.screen_id === sc.id).length,
        })),
    }));
  }

  saveTheatre({ id = null, name, city, address }) {
    const cleanName = String(name || '').trim();
    const cleanCity = String(city || '').trim();
    const cleanAddr = String(address || '').trim();
    if (!cleanName || !cleanCity || !cleanAddr) {
      return { ok: false, error: 'Mandatory data missing.' };
    }

    try {
      return this.db.transaction((draft) => {
        if (id) {
          const theatre = draft.theatres.find((t) => t.id === id);
          if (!theatre) throw new Error('Theatre not found.');
          Object.assign(theatre, { name: cleanName, city: cleanCity, address: cleanAddr });
          return { ok: true, theatre, message: 'Theatre updated successfully.' };
        }
        const theatre = {
          id: generateId('tht'),
          name: cleanName,
          city: cleanCity,
          address: cleanAddr,
          created_at: this.db.now(),
        };
        draft.theatres.push(theatre);
        return { ok: true, theatre, message: 'Theatre added successfully.' };
      });
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  deleteTheatre(theatreId) {
    try {
      return this.db.transaction((draft) => {
        const screenIds = new Set(draft.screens.filter((s) => s.theatre_id === theatreId).map((s) => s.id));
        const showIds = new Set(draft.shows.filter((sh) => screenIds.has(sh.screen_id)).map((sh) => sh.id));
        const hasBookings = draft.bookings.some((b) => showIds.has(b.show_id));
        if (hasBookings) {
          throw new Error('Item cannot be deleted because bookings exist.');
        }
        draft.shows = draft.shows.filter((sh) => !screenIds.has(sh.screen_id));
        draft.seats = draft.seats.filter((seat) => !screenIds.has(seat.screen_id));
        draft.screens = draft.screens.filter((sc) => sc.theatre_id !== theatreId);
        draft.theatres = draft.theatres.filter((t) => t.id !== theatreId);
        return { ok: true, message: 'Theatre deleted successfully.' };
      });
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  saveScreen({ id = null, theatre_id, name, rows, cols, aisle_after_col = null }) {
    const cleanName = String(name || '').trim();
    const r = Number(rows);
    const c = Number(cols);
    if (!theatre_id || !cleanName || !r || !c || r < 1 || r > 15 || c < 2 || c > 16) {
      return { ok: false, error: 'Mandatory data missing or invalid seat layout dimensions (1-15 rows, 2-16 cols).' };
    }
    const aisle = aisle_after_col ? Number(aisle_after_col) : Math.floor(c / 2);

    try {
      return this.db.transaction((draft) => {
        if (id) {
          const screen = draft.screens.find((s) => s.id === id);
          if (!screen) throw new Error('Screen not found.');
          const showIds = new Set(draft.shows.filter((sh) => sh.screen_id === id).map((sh) => sh.id));
          const hasBookings = draft.bookings.some((b) => showIds.has(b.show_id));
          if (hasBookings && (screen.rows !== r || screen.cols !== c)) {
            throw new Error('Cannot resize seat layout because bookings exist for this screen.');
          }
          Object.assign(screen, { theatre_id, name: cleanName, rows: r, cols: c, aisle_after_col: aisle });
          if (!hasBookings) {
            draft.seats = draft.seats.filter((s) => s.screen_id !== id);
            draft.seats.push(...buildScreenSeats(id, r, c));
          }
          return { ok: true, screen, message: 'Screen updated successfully.' };
        }

        const screenId = generateId('scr');
        const screen = {
          id: screenId,
          theatre_id,
          name: cleanName,
          rows: r,
          cols: c,
          aisle_after_col: aisle,
          created_at: this.db.now(),
        };
        draft.screens.push(screen);
        draft.seats.push(...buildScreenSeats(screenId, r, c));
        this.db.logger.info('Admin', `Created screen ${cleanName} (${r}x${c} seats).`);
        return { ok: true, screen, message: 'Screen and seat layout created successfully.' };
      });
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  deleteScreen(screenId) {
    try {
      return this.db.transaction((draft) => {
        const showIds = new Set(draft.shows.filter((sh) => sh.screen_id === screenId).map((sh) => sh.id));
        const hasBookings = draft.bookings.some((b) => showIds.has(b.show_id));
        if (hasBookings) {
          throw new Error('Item cannot be deleted because bookings exist.');
        }
        draft.shows = draft.shows.filter((sh) => sh.screen_id !== screenId);
        draft.seats = draft.seats.filter((seat) => seat.screen_id !== screenId);
        draft.screens = draft.screens.filter((sc) => sc.id !== screenId);
        return { ok: true, message: 'Screen deleted successfully.' };
      });
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  /* ==================== SHOWS CRUD & OVERLAP CHECK ==================== */

  getAllShows() {
    const data = this.db.read();
    const movieMap = new Map(data.movies.map((m) => [m.id, m]));
    const screenMap = new Map(data.screens.map((s) => [s.id, s]));
    const theatreMap = new Map(data.theatres.map((t) => [t.id, t]));

    return [...data.shows]
      .sort((a, b) => `${a.show_date} ${a.show_time}`.localeCompare(`${b.show_date} ${b.show_time}`))
      .map((sh) => {
        const movie = movieMap.get(sh.movie_id) || {};
        const screen = screenMap.get(sh.screen_id) || {};
        const theatre = theatreMap.get(screen.theatre_id) || {};
        const bookingCount = data.bookings.filter((b) => b.show_id === sh.id && b.status !== 'Cancelled').length;
        return { ...sh, movie, screen, theatre, bookingCount };
      });
  }

  saveShow({ id = null, movie_id, screen_id, show_date, show_time, ticket_price, status = 'Active' }) {
    const price = Number(ticket_price);
    if (!movie_id || !screen_id || !show_date || !show_time || !price || price <= 0) {
      return { ok: false, error: 'Mandatory data missing.' };
    }

    try {
      return this.db.transaction((draft) => {
        const movie = draft.movies.find((m) => m.id === movie_id);
        if (!movie) throw new Error('Selected movie not found.');

        const newStart = parseShowTimestamp(show_date, show_time);
        const newEnd = newStart + (movie.duration_minutes || 120) * 60 * 1000;

        // Overlap check on the same screen (SRS 3.2.12)
        const movieMap = new Map(draft.movies.map((m) => [m.id, m]));
        for (const existing of draft.shows) {
          if (id && existing.id === id) continue;
          if (existing.screen_id !== screen_id || existing.status !== 'Active') continue;
          const exMovie = movieMap.get(existing.movie_id);
          const exStart = parseShowTimestamp(existing.show_date, existing.show_time);
          const exEnd = exStart + ((exMovie?.duration_minutes) || 120) * 60 * 1000;
          if (newStart < exEnd && exStart < newEnd) {
            throw new Error('Show time clashes with another show on the screen.');
          }
        }

        if (id) {
          const show = draft.shows.find((s) => s.id === id);
          if (!show) throw new Error('Show not found.');
          Object.assign(show, { movie_id, screen_id, show_date, show_time, ticket_price: price, status });
          return { ok: true, show, message: 'Show updated successfully.' };
        }

        const show = {
          id: generateId('shw'),
          movie_id,
          screen_id,
          show_date,
          show_time,
          ticket_price: price,
          status,
          created_at: this.db.now(),
        };
        draft.shows.push(show);
        this.db.logger.info('Admin', `Scheduled show for ${movie.title} on ${show_date} ${show_time}.`);
        return { ok: true, show, message: 'Show scheduled successfully.' };
      });
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  deleteShow(showId) {
    try {
      return this.db.transaction((draft) => {
        const hasBookings = draft.bookings.some((b) => b.show_id === showId);
        if (hasBookings) {
          throw new Error('Item cannot be deleted because bookings exist.');
        }
        draft.shows = draft.shows.filter((s) => s.id !== showId);
        return { ok: true, message: 'Show deleted successfully.' };
      });
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  /* ==================== COUPONS CRUD ==================== */

  getAllCoupons() {
    return [...this.db.read().coupons];
  }

  saveCoupon({ id = null, code, discount_type, discount_value, min_amount = 0, valid_until, is_active = true, description = '' }) {
    const cleanCode = String(code || '').trim().toUpperCase();
    const val = Number(discount_value);
    const minAmt = Number(min_amount || 0);
    if (!cleanCode || !discount_type || !val || val <= 0 || !valid_until) {
      return { ok: false, error: 'Mandatory data missing.' };
    }
    if (discount_type === 'PERCENT' && val > 100) {
      return { ok: false, error: 'Percentage discount cannot exceed 100%.' };
    }

    try {
      return this.db.transaction((draft) => {
        const duplicate = draft.coupons.find((c) => c.code.toUpperCase() === cleanCode && c.id !== id);
        if (duplicate) throw new Error('Coupon code already exists.');

        if (id) {
          const coupon = draft.coupons.find((c) => c.id === id);
          if (!coupon) throw new Error('Coupon not found.');
          Object.assign(coupon, {
            code: cleanCode,
            discount_type,
            discount_value: val,
            min_amount: minAmt,
            valid_until,
            is_active: Boolean(is_active),
            description: String(description || '').trim(),
          });
          return { ok: true, coupon, message: 'Coupon updated successfully.' };
        }

        const coupon = {
          id: generateId('cpn'),
          code: cleanCode,
          discount_type,
          discount_value: val,
          min_amount: minAmt,
          valid_until,
          is_active: Boolean(is_active),
          description: String(description || '').trim(),
        };
        draft.coupons.push(coupon);
        return { ok: true, coupon, message: 'Coupon added successfully.' };
      });
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  deleteCoupon(couponId) {
    try {
      return this.db.transaction((draft) => {
        draft.coupons = draft.coupons.filter((c) => c.id !== couponId);
        return { ok: true, message: 'Coupon deleted successfully.' };
      });
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  /* ==================== BOOKING MONITORING & COUNTER PAYMENT (SRS 3.2.13) ==================== */

  /**
   * Lists and filters bookings across all customers (SRS 3.2.13).
   * @param {{search?: string, movieId?: string, showDate?: string, status?: string}} [filters]
   */
  monitorBookings({ search = '', movieId = '', showDate = '', status = '' } = {}) {
    const data = this.db.read();
    const q = String(search || '').trim().toLowerCase();

    const enriched = data.bookings
      .map((b) => this.bookingService.getBookingDetailsFromData(data, b.id))
      .filter((b) => {
        if (!b) return false;
        if (movieId && b.movie.id !== movieId) return false;
        if (showDate && b.show.show_date !== showDate) return false;
        if (status && b.status !== status) return false;
        if (q) {
          const matchRef = b.booking_ref.toLowerCase().includes(q);
          const matchCustomer = (b.customer?.full_name || '').toLowerCase().includes(q);
          const matchEmail = (b.customer?.email || '').toLowerCase().includes(q);
          if (!matchRef && !matchCustomer && !matchEmail) return false;
        }
        return true;
      })
      .sort((a, b) => b.created_at - a.created_at);

    return enriched;
  }

  /**
   * Confirms cash received at the theatre counter (SRS 3.2.13).
   * Transitions Pending counter booking -> Confirmed and generates QR e-ticket + email.
   * @param {string} bookingIdOrRef
   * @returns {{ok: boolean, error?: string, booking?: object}}
   */
  confirmCounterPayment(bookingIdOrRef) {
    try {
      return this.db.transaction((draft) => {
        const now = this.db.now();
        const booking = draft.bookings.find(
          (b) => b.id === bookingIdOrRef || b.booking_ref.toUpperCase() === String(bookingIdOrRef || '').toUpperCase()
        );
        if (!booking) throw new Error('Booking reference not found.');
        if (booking.status === 'Confirmed') throw new Error('Booking is already confirmed.');
        if (booking.status === 'Cancelled') throw new Error('Pending booking has already expired or been cancelled.');
        if (booking.payment_method !== 'CASH_COUNTER') {
          throw new Error('Only counter cash bookings can be confirmed at the counter.');
        }

        const show = draft.shows.find((s) => s.id === booking.show_id);
        if (!show) throw new Error('Show not found.');
        const deadline = booking.counter_deadline_at || parseShowTimestamp(show.show_date, show.show_time) - COUNTER_CUTOFF_MS;
        if (now >= deadline) {
          booking.status = 'Cancelled';
          booking.updated_at = now;
          throw new Error('Pending booking has already expired (past 60-minute cutoff).');
        }

        booking.status = 'Confirmed';
        booking.updated_at = now;

        const pendingPay = [...draft.payments]
          .reverse()
          .find((p) => p.booking_id === booking.id && p.status === 'Pending');
        if (pendingPay) {
          pendingPay.status = 'Success';
          pendingPay.details_summary = 'Cash received and confirmed at theatre counter';
          pendingPay.updated_at = now;
        } else {
          draft.payments.push({
            id: generateId('pay'),
            booking_id: booking.id,
            transaction_ref: generateReference('CTR'),
            method: 'CASH_COUNTER',
            amount: booking.final_amount,
            status: 'Success',
            refund_amount: 0,
            details_summary: 'Cash received and confirmed at theatre counter',
            created_at: now,
            updated_at: now,
          });
        }

        const enriched = this.bookingService.getBookingDetailsFromData(draft, booking.id);
        this.bookingService._dispatchETicketEmail(draft, enriched, false);
        this.db.logger.info('Counter', `Confirmed counter cash payment for ${booking.booking_ref}.`);
        return { ok: true, booking: enriched, message: `Counter payment confirmed for ${booking.booking_ref}. E-ticket generated.` };
      });
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  /**
   * Computes booking & revenue summary by movie and by date (SRS 3.2.13).
   */
  getRevenueSummary() {
    const data = this.db.read();
    const enriched = data.bookings.map((b) => this.bookingService.getBookingDetailsFromData(data, b.id));

    let totalConfirmedBookings = 0;
    let totalConfirmedRevenue = 0;
    let pendingCounterCount = 0;
    let pendingCounterAmount = 0;
    let totalRefunded = 0;

    const byMovieMap = new Map();
    const byDateMap = new Map();

    for (const b of enriched) {
      if (!b) continue;
      if (b.status === 'Confirmed') {
        totalConfirmedBookings += 1;
        totalConfirmedRevenue += b.final_amount;
      } else if (b.status === 'Pending' && b.payment_method === 'CASH_COUNTER') {
        pendingCounterCount += 1;
        pendingCounterAmount += b.final_amount;
      } else if (b.status === 'Cancelled' && b.payment?.status === 'Refunded') {
        totalRefunded += b.payment.refund_amount || 0;
      }

      const mKey = b.movie.id || 'unknown';
      if (!byMovieMap.has(mKey)) {
        byMovieMap.set(mKey, {
          movieTitle: b.movie.title || 'Unknown',
          confirmedBookings: 0,
          seatsSold: 0,
          revenue: 0,
          pendingCounter: 0,
        });
      }
      const mRow = byMovieMap.get(mKey);
      if (b.status === 'Confirmed') {
        mRow.confirmedBookings += 1;
        mRow.seatsSold += b.seats.length;
        mRow.revenue += b.final_amount;
      } else if (b.status === 'Pending' && b.payment_method === 'CASH_COUNTER') {
        mRow.pendingCounter += 1;
      }

      const dKey = b.show.show_date || 'unknown';
      if (!byDateMap.has(dKey)) {
        byDateMap.set(dKey, { showDate: dKey, confirmedBookings: 0, seatsSold: 0, revenue: 0 });
      }
      const dRow = byDateMap.get(dKey);
      if (b.status === 'Confirmed') {
        dRow.confirmedBookings += 1;
        dRow.seatsSold += b.seats.length;
        dRow.revenue += b.final_amount;
      }
    }

    return {
      totals: {
        totalConfirmedBookings,
        totalConfirmedRevenue,
        pendingCounterCount,
        pendingCounterAmount,
        totalRefunded,
        activeMovies: data.movies.filter((m) => m.status === 'Active').length,
        activeShows: data.shows.filter((s) => s.status === 'Active').length,
      },
      byMovie: Array.from(byMovieMap.values()).sort((a, b) => b.revenue - a.revenue),
      byDate: Array.from(byDateMap.values()).sort((a, b) => a.showDate.localeCompare(b.showDate)),
    };
  }
}
