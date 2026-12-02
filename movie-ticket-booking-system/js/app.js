/**
 * Main SPA Router & Controller (MVC Controller Layer).
 * Ties views, services, session inactivity monitoring, countdown timers, and modals together.
 */

import { Database } from './models/storage.js';
import { AuthService } from './services/authService.js';
import { MovieService } from './services/movieService.js';
import { BookingService } from './services/bookingService.js';
import { AdminService } from './services/adminService.js';
import { escapeHtml, formatDateDisplay, formatINR, formatTime12h, toISTDateString } from './utils/validators.js';
import { renderAdminLoginView, renderLoginView, renderRegisterView } from './views/authViews.js';
import {
  renderCounterSlipView,
  renderEmailsView,
  renderETicketView,
  renderMovieDetailView,
  renderMoviesHomeView,
  renderMyBookingsView,
  renderSeatSelectionView,
  renderCheckoutView,
} from './views/customerViews.js';
import {
  renderAdminDashboardView,
  renderCouponFormModal,
  renderMovieFormModal,
  renderScreenFormModal,
  renderShowFormModal,
  renderTheatreFormModal,
} from './views/adminViews.js';

const db = new Database();
const authService = new AuthService(db);
const movieService = new MovieService(db);
const bookingService = new BookingService(db);
const adminService = new AdminService(db, bookingService);

const uiState = {
  movieFilters: { query: '', language: '', genre: '' },
  showDate: toISTDateString(),
  theatreId: '',
  seatSelection: { showId: null, seatIds: [], errorMsg: null },
  selectedPaymentMethod: 'CASH_COUNTER',
  checkoutError: null,
  emailWarning: null,
  flashMessage: null,
  flashType: 'info',
  adminTab: 'overview',
  adminBookingFilters: { search: '', movieId: '', showDate: '', status: '' },
};

let countdownInterval = null;

function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, 4200);
}

function openModal(html) {
  const backdrop = document.getElementById('modal-backdrop');
  const box = document.getElementById('modal-box');
  box.innerHTML = html;
  backdrop.classList.remove('hidden');
}

function closeModal() {
  const backdrop = document.getElementById('modal-backdrop');
  backdrop.classList.add('hidden');
  document.getElementById('modal-box').innerHTML = '';
}

function navigate(hashRoute) {
  const target = hashRoute.startsWith('#') ? hashRoute : `#${hashRoute}`;
  if (window.location.hash === target) {
    render();
  } else {
    window.location.hash = target;
  }
}

function parseRoute() {
  const raw = window.location.hash.replace(/^#/, '') || '/movies';
  const [pathPart, queryPart] = raw.split('?');
  const segments = pathPart.split('/').filter(Boolean);
  const query = new URLSearchParams(queryPart || '');
  return { path: `/${segments.join('/')}`, segments, query };
}

function renderHeader(routePath) {
  const header = document.getElementById('site-header');
  const { user } = authService.getCustomerSession(false);
  const { admin } = authService.getAdminSession(false);

  const isActive = (prefix) => (routePath.startsWith(prefix) ? 'active' : '');

  header.innerHTML = `
    <div class="container header-inner">
      <a href="#/movies" class="brand">
        <span class="brand-badge">M</span>
        <span>
          MTBS Cinemas
          <span class="brand-sub">Movie Ticket Booking System</span>
        </span>
      </a>
      <nav class="nav-links" aria-label="Main navigation">
        <a href="#/movies" class="nav-link ${routePath === '/' || isActive('/movies') || isActive('/movie') ? 'active' : ''}">Movies</a>
        <a href="#/my-bookings" class="nav-link ${isActive('/my-bookings')}">My Bookings</a>
        <a href="#/emails" class="nav-link ${isActive('/emails')}">E-Mail Outbox</a>
        <a href="#/admin" class="nav-link ${isActive('/admin')}">Admin${admin ? ' ✓' : ''}</a>
        ${
          user
            ? `
          <span class="nav-user-pill">
            <span>Hi, <strong>${escapeHtml(user.full_name.split(' ')[0])}</strong></span>
            <button type="button" id="customer-logout-btn" class="btn btn-sm btn-outline" style="padding:3px 8px;background:rgba(255,255,255,0.14);color:#fff;border-color:rgba(255,255,255,0.2);">Logout</button>
          </span>
        `
            : `
          <a href="#/login" class="nav-link ${isActive('/login')}">Login</a>
          <a href="#/register" class="btn btn-primary btn-sm">Register</a>
        `
        }
      </nav>
    </div>
  `;
}

function startCountdownTimer() {
  if (countdownInterval) clearInterval(countdownInterval);
  const el = document.getElementById('hold-countdown');
  if (!el) return;

  const expiresAt = Number(el.dataset.expires);
  const update = () => {
    const remaining = expiresAt - Date.now();
    if (remaining <= 0) {
      el.textContent = '00:00 (Expired)';
      clearInterval(countdownInterval);
      db.sweepExpirations();
      showToast('Seat hold expired, please select seats again.', 'error');
      render();
      return;
    }
    const totalSec = Math.floor(remaining / 1000);
    const mins = String(Math.floor(totalSec / 60)).padStart(2, '0');
    const secs = String(totalSec % 60).padStart(2, '0');
    el.textContent = `${mins}:${secs}`;
  };
  update();
  countdownInterval = setInterval(update, 1000);
}

function render() {
  if (countdownInterval) {
    clearInterval(countdownInterval);
    countdownInterval = null;
  }

  const route = parseRoute();
  const main = document.getElementById('main-content');
  const customerSession = authService.getCustomerSession(false);

  if (customerSession.expired) {
    uiState.flashMessage = customerSession.message;
    uiState.flashType = 'error';
  }

  renderHeader(route.path);

  const [seg0, seg1] = route.segments;

  // 1. Movies Home
  if (!seg0 || seg0 === 'movies') {
    const { languages, genres } = movieService.getFilterOptions();
    const movies = movieService.searchMovies(uiState.movieFilters);
    main.innerHTML = renderMoviesHomeView({
      movies,
      languages,
      genres,
      filters: uiState.movieFilters,
    });
    return;
  }

  // 2. Customer Auth
  if (seg0 === 'login') {
    const nextRoute = route.query.get('next') || '/movies';
    const msg = uiState.flashMessage;
    const type = uiState.flashType;
    uiState.flashMessage = null;
    main.innerHTML = renderLoginView({ nextRoute, flashMessage: msg, flashType: type });
    return;
  }

  if (seg0 === 'register') {
    main.innerHTML = renderRegisterView();
    return;
  }

  // 3. Movie Details & Show Timings (no login required)
  if (seg0 === 'movie' && seg1) {
    const data = movieService.getMovieShows({
      movieId: seg1,
      showDate: uiState.showDate,
      theatreId: uiState.theatreId,
    });
    main.innerHTML = renderMovieDetailView({
      movie: data.movie,
      showDate: data.showDate,
      theatreId: uiState.theatreId,
      theatres: movieService.getTheatres(),
      theatreGroups: data.theatreGroups,
      nowMs: db.now(),
    });
    return;
  }

  // 4. Seat Selection (login required)
  if (seg0 === 'seats' && seg1) {
    if (!customerSession.user) {
      uiState.flashMessage = 'Please log in to select seats and book tickets.';
      uiState.flashType = 'info';
      navigate(`/login?next=${encodeURIComponent(`/seats/${seg1}`)}`);
      return;
    }
    const layout = bookingService.getSeatLayout(seg1, customerSession.user.userId);
    if (uiState.seatSelection.showId !== seg1) {
      uiState.seatSelection = { showId: seg1, seatIds: [], errorMsg: null };
      if (layout.ok) {
        const preHeld = layout.rows
          .flatMap((r) => r.seats)
          .filter((s) => s.state === 'held_self')
          .map((s) => s.id);
        uiState.seatSelection.seatIds = preHeld;
      }
    }
    main.innerHTML = renderSeatSelectionView({
      layout,
      selectedSeatIds: uiState.seatSelection.seatIds,
      holdExpiresAt: layout.activeHoldExpiresAt,
      errorMsg: uiState.seatSelection.errorMsg,
    });
    startCountdownTimer();
    return;
  }

  // 5. Checkout & Payment (login required)
  if (seg0 === 'checkout' && seg1) {
    if (!customerSession.user) {
      navigate(`/login?next=${encodeURIComponent(`/checkout/${seg1}`)}`);
      return;
    }
    const booking = bookingService.getBookingById(seg1, customerSession.user.userId);
    if (booking && booking.status === 'Confirmed') {
      navigate(`/ticket/${booking.id}`);
      return;
    }
    const err = uiState.checkoutError;
    uiState.checkoutError = null;
    main.innerHTML = renderCheckoutView({
      booking,
      selectedMethod: uiState.selectedPaymentMethod,
      errorMsg: err,
      coupons: adminService.getAllCoupons().filter((c) => c.is_active),
    });
    startCountdownTimer();
    return;
  }

  // 6. QR E-Ticket
  if (seg0 === 'ticket' && seg1) {
    const adminSession = authService.getAdminSession(false);
    const allowedUserId = adminSession.admin ? null : customerSession.user?.userId;
    if (!customerSession.user && !adminSession.admin) {
      navigate(`/login?next=${encodeURIComponent(`/ticket/${seg1}`)}`);
      return;
    }
    const ticketResult = bookingService.getETicket(seg1, allowedUserId);
    const warning = uiState.emailWarning;
    uiState.emailWarning = null;
    main.innerHTML = renderETicketView({ ticketResult, emailWarning: warning });
    return;
  }

  // 7. Pending Counter Slip
  if (seg0 === 'counter-slip' && seg1) {
    if (!customerSession.user) {
      navigate(`/login?next=${encodeURIComponent(`/counter-slip/${seg1}`)}`);
      return;
    }
    const booking = bookingService.getBookingById(seg1, customerSession.user.userId);
    main.innerHTML = renderCounterSlipView({ booking });
    return;
  }

  // 8. My Bookings
  if (seg0 === 'my-bookings') {
    if (!customerSession.user) {
      uiState.flashMessage = 'Please log in to view your booking history.';
      uiState.flashType = 'info';
      navigate('/login?next=/my-bookings');
      return;
    }
    const bookings = bookingService.getBookingHistory(customerSession.user.userId);
    const msg = uiState.flashMessage;
    uiState.flashMessage = null;
    main.innerHTML = renderMyBookingsView({ bookings, flashMsg: msg });
    return;
  }

  // 9. Simulated Email Outbox
  if (seg0 === 'emails') {
    const emails = bookingService.getSentEmails(customerSession.user?.email || null);
    main.innerHTML = renderEmailsView({
      emails,
      currentUserEmail: customerSession.user?.email || null,
    });
    return;
  }

  // 10. Admin Login & Dashboard (SRS 3.2.11)
  if (seg0 === 'admin-login') {
    const adminSession = authService.getAdminSession(false);
    if (adminSession.admin) {
      navigate('/admin');
      return;
    }
    main.innerHTML = renderAdminLoginView({ flashMessage: adminSession.expired ? adminSession.message : null });
    return;
  }

  if (seg0 === 'admin') {
    const adminSession = authService.getAdminSession(false);
    if (!adminSession.admin) {
      main.innerHTML = renderAdminLoginView({
        flashMessage: adminSession.expired ? adminSession.message : null,
      });
      return;
    }
    main.innerHTML = renderAdminDashboardView({
      admin: adminSession.admin,
      activeTab: uiState.adminTab,
      revenueSummary: adminService.getRevenueSummary(),
      bookings: adminService.monitorBookings(uiState.adminBookingFilters),
      bookingFilters: uiState.adminBookingFilters,
      movies: adminService.getAllMovies(),
      theatres: adminService.getAllTheatresWithScreens(),
      shows: adminService.getAllShows(),
      coupons: adminService.getAllCoupons(),
      logs: db.logger.getAll(),
    });
    return;
  }

  // Fallback
  navigate('/movies');
}

function downloadTicketHtml(bookingId) {
  const adminSession = authService.getAdminSession(false);
  const customerSession = authService.getCustomerSession(false);
  const res = bookingService.getETicket(bookingId, adminSession.admin ? null : customerSession.user?.userId);
  if (!res.ok) {
    showToast(res.error, 'error');
    return;
  }
  const t = res.ticket;
  const htmlDoc = `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><title>MTBS E-Ticket ${escapeHtml(t.booking_ref)}</title>
<style>body{font-family:sans-serif;background:#f8fafc;padding:24px;} .card{max-width:640px;margin:auto;background:#fff;border:1px solid #cbd5e1;border-radius:12px;overflow:hidden;}
.hdr{background:#0f172a;color:#fff;padding:20px;} .bdy{padding:20px;display:flex;justify-content:space-between;gap:20px;align-items:center;}
.qr svg{width:150px;height:150px;}</style></head>
<body><div class="card"><div class="hdr"><h2>${escapeHtml(t.movie.title)}</h2><p>Ref: ${escapeHtml(t.booking_ref)}</p></div>
<div class="bdy"><div><p><strong>Theatre:</strong> ${escapeHtml(t.theatre.name)} (${escapeHtml(t.screen.name)})</p>
<p><strong>Showtime:</strong> ${escapeHtml(formatDateDisplay(t.show.show_date))} at ${escapeHtml(formatTime12h(t.show.show_time))}</p>
<p><strong>Seats:</strong> ${escapeHtml(t.seatCodes.join(', '))}</p>
<p><strong>Amount Paid:</strong> ${escapeHtml(formatINR(t.final_amount))} (Convenience Fee: ₹0)</p></div>
<div class="qr">${t.qrSvg}</div></div></div></body></html>`;

  const blob = new Blob([htmlDoc], { type: 'text/html' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${t.booking_ref}-eticket.html`;
  a.click();
  URL.revokeObjectURL(url);
}

/* ==================== GLOBAL EVENT DELEGATION ==================== */

function attachGlobalListeners() {
  // Track activity for 30-min session timeout
  ['click', 'keydown'].forEach((evt) => {
    document.addEventListener(evt, () => authService.touchActivity(), { passive: true });
  });

  document.addEventListener('click', async (e) => {
    const target = e.target;

    // Modal close
    if (target.closest('[data-close-modal]') || target.id === 'modal-backdrop') {
      closeModal();
      return;
    }

    // Customer logout
    if (target.id === 'customer-logout-btn') {
      authService.logoutCustomer();
      showToast('Logged out successfully.', 'info');
      navigate('/movies');
      return;
    }

    // Admin logout
    if (target.id === 'admin-logout-btn') {
      authService.logoutAdmin();
      showToast('Admin logged out.', 'info');
      navigate('/admin-login');
      return;
    }

    // Demo quick-fill buttons
    const demoCustBtn = target.closest('[data-demo-login]');
    if (demoCustBtn) {
      document.getElementById('login-email').value = demoCustBtn.dataset.demoLogin;
      document.getElementById('login-password').value = demoCustBtn.dataset.demoPass;
      return;
    }
    const demoAdminBtn = target.closest('[data-demo-admin]');
    if (demoAdminBtn) {
      document.getElementById('admin-username').value = demoAdminBtn.dataset.demoAdmin;
      document.getElementById('admin-password').value = demoAdminBtn.dataset.demoPass;
      return;
    }

    // Reset movie search
    if (target.id === 'reset-search-btn' || target.id === 'clear-movie-filters-btn') {
      uiState.movieFilters = { query: '', language: '', genre: '' };
      render();
      return;
    }

    // Date tab selection on movie detail
    const dateBtn = target.closest('[data-pick-date]');
    if (dateBtn) {
      uiState.showDate = dateBtn.dataset.pickDate;
      render();
      return;
    }

    // Show slot click -> Seat Selection
    const showBtn = target.closest('[data-select-show]');
    if (showBtn) {
      const showId = showBtn.dataset.selectShow;
      uiState.seatSelection = { showId, seatIds: [], errorMsg: null };
      navigate(`/seats/${showId}`);
      return;
    }

    // Seat toggle
    const seatBtn = target.closest('[data-seat-id]');
    if (seatBtn && !seatBtn.disabled) {
      const seatId = seatBtn.dataset.seatId;
      const list = uiState.seatSelection.seatIds;
      const idx = list.indexOf(seatId);
      uiState.seatSelection.errorMsg = null;
      if (idx >= 0) {
        list.splice(idx, 1);
      } else {
        if (list.length >= 6) {
          uiState.seatSelection.errorMsg = 'More than 6 seats selected.';
          showToast('More than 6 seats selected (maximum 6 per booking).', 'error');
          render();
          return;
        }
        list.push(seatId);
      }
      render();
      return;
    }

    // Proceed to Checkout (Hold Seats + Create Booking)
    if (target.id === 'proceed-to-checkout-btn') {
      const { user } = authService.getCustomerSession();
      if (!user) {
        navigate('/login');
        return;
      }
      const { showId, seatIds } = uiState.seatSelection;
      const holdRes = bookingService.holdSeats({ showId, seatIds, userId: user.userId });
      if (!holdRes.ok) {
        uiState.seatSelection.errorMsg = holdRes.error;
        showToast(holdRes.error, 'error');
        render();
        return;
      }
      const bRes = bookingService.createBooking({ showId, seatIds, userId: user.userId });
      if (!bRes.ok) {
        uiState.seatSelection.errorMsg = bRes.error;
        showToast(bRes.error, 'error');
        render();
        return;
      }
      uiState.seatSelection.seatIds = [];
      navigate(`/checkout/${bRes.booking.id}`);
      return;
    }

    // Payment method selection
    const pmCard = target.closest('[data-payment-method]');
    if (pmCard) {
      uiState.selectedPaymentMethod = pmCard.dataset.paymentMethod;
      render();
      return;
    }

    // Fill coupon pill
    const couponPill = target.closest('[data-fill-coupon]');
    if (couponPill) {
      const inp = document.getElementById('coupon-code-input');
      if (inp) inp.value = couponPill.dataset.fillCoupon;
      return;
    }

    // Apply coupon
    if (target.id === 'apply-coupon-btn') {
      const { user } = authService.getCustomerSession();
      const bookingId = target.dataset.bookingId;
      const code = document.getElementById('coupon-code-input')?.value || '';
      const res = bookingService.applyCouponToBooking({ bookingId, userId: user.userId, couponCode: code });
      if (!res.ok) {
        uiState.checkoutError = res.error;
        showToast(res.error, 'error');
      } else {
        showToast(res.message, 'success');
      }
      render();
      return;
    }

    // Remove coupon
    if (target.id === 'remove-coupon-btn') {
      const { user } = authService.getCustomerSession();
      const bookingId = target.dataset.bookingId;
      const res = bookingService.applyCouponToBooking({ bookingId, userId: user.userId, couponCode: null });
      if (res.ok) showToast('Coupon removed.', 'info');
      render();
      return;
    }

    // Print / Download / Resend E-Ticket
    if (target.id === 'print-ticket-btn') {
      window.print();
      return;
    }
    if (target.id === 'download-ticket-btn') {
      downloadTicketHtml(target.dataset.bookingId);
      return;
    }
    if (target.id === 'resend-email-btn') {
      const { user } = authService.getCustomerSession();
      if (!user) {
        showToast('Please log in as the ticket owner to resend email.', 'warning');
        return;
      }
      const res = bookingService.resendETicketEmail(target.dataset.bookingId, user.userId);
      showToast(res.ok ? res.message : res.error, res.ok ? 'success' : 'error');
      return;
    }

    // Cancel booking
    const cancelBtn = target.closest('[data-cancel-booking]');
    if (cancelBtn) {
      const bookingId = cancelBtn.dataset.cancelBooking;
      const { user } = authService.getCustomerSession();
      if (!user) return;
      if (!window.confirm('Are you sure you want to cancel this booking?')) return;
      const res = bookingService.cancelBooking({ bookingId, userId: user.userId });
      if (!res.ok) {
        showToast(res.error, 'error');
      } else {
        uiState.flashMessage =
          res.refundAmount > 0
            ? `Booking cancelled. Full refund of ${formatINR(res.refundAmount)} (${res.refundStatus}) initiated.`
            : 'Pending booking cancelled and seats released.';
        showToast(uiState.flashMessage, 'success');
      }
      render();
      return;
    }

    // Admin Tabs
    const adminTabBtn = target.closest('[data-admin-tab]');
    if (adminTabBtn) {
      uiState.adminTab = adminTabBtn.dataset.adminTab;
      render();
      return;
    }

    // Admin Confirm Counter Payment
    const counterBtn = target.closest('[data-confirm-counter]');
    if (counterBtn) {
      const res = adminService.confirmCounterPayment(counterBtn.dataset.confirmCounter);
      showToast(res.ok ? res.message : res.error, res.ok ? 'success' : 'error');
      render();
      return;
    }

    // Admin CRUD Modals & Deletes
    if (target.id === 'add-movie-btn') {
      openModal(renderMovieFormModal());
      return;
    }
    const editMovieBtn = target.closest('[data-edit-movie]');
    if (editMovieBtn) {
      const movie = adminService.getAllMovies().find((m) => m.id === editMovieBtn.dataset.editMovie);
      openModal(renderMovieFormModal(movie));
      return;
    }
    const delMovieBtn = target.closest('[data-delete-movie]');
    if (delMovieBtn) {
      const res = adminService.deleteMovie(delMovieBtn.dataset.deleteMovie);
      showToast(res.ok ? res.message : res.error, res.ok ? 'success' : 'error');
      render();
      return;
    }

    if (target.id === 'add-theatre-btn') {
      openModal(renderTheatreFormModal());
      return;
    }
    const editTheatreBtn = target.closest('[data-edit-theatre]');
    if (editTheatreBtn) {
      const t = adminService.getAllTheatresWithScreens().find((x) => x.id === editTheatreBtn.dataset.editTheatre);
      openModal(renderTheatreFormModal(t));
      return;
    }
    const delTheatreBtn = target.closest('[data-delete-theatre]');
    if (delTheatreBtn) {
      const res = adminService.deleteTheatre(delTheatreBtn.dataset.deleteTheatre);
      showToast(res.ok ? res.message : res.error, res.ok ? 'success' : 'error');
      render();
      return;
    }

    if (target.id === 'add-screen-btn') {
      openModal(renderScreenFormModal({ theatres: adminService.getAllTheatresWithScreens() }));
      return;
    }
    const editScreenBtn = target.closest('[data-edit-screen]');
    if (editScreenBtn) {
      const theatres = adminService.getAllTheatresWithScreens();
      const sc = theatres.flatMap((t) => t.screens).find((s) => s.id === editScreenBtn.dataset.editScreen);
      openModal(renderScreenFormModal({ screen: sc, theatres }));
      return;
    }
    const delScreenBtn = target.closest('[data-delete-screen]');
    if (delScreenBtn) {
      const res = adminService.deleteScreen(delScreenBtn.dataset.deleteScreen);
      showToast(res.ok ? res.message : res.error, res.ok ? 'success' : 'error');
      render();
      return;
    }

    if (target.id === 'add-show-btn') {
      openModal(
        renderShowFormModal({
          movies: adminService.getAllMovies(),
          theatres: adminService.getAllTheatresWithScreens(),
        })
      );
      return;
    }
    const editShowBtn = target.closest('[data-edit-show]');
    if (editShowBtn) {
      const show = adminService.getAllShows().find((s) => s.id === editShowBtn.dataset.editShow);
      openModal(
        renderShowFormModal({
          show,
          movies: adminService.getAllMovies(),
          theatres: adminService.getAllTheatresWithScreens(),
        })
      );
      return;
    }
    const delShowBtn = target.closest('[data-delete-show]');
    if (delShowBtn) {
      const res = adminService.deleteShow(delShowBtn.dataset.deleteShow);
      showToast(res.ok ? res.message : res.error, res.ok ? 'success' : 'error');
      render();
      return;
    }

    if (target.id === 'add-coupon-btn') {
      openModal(renderCouponFormModal());
      return;
    }
    const editCouponBtn = target.closest('[data-edit-coupon]');
    if (editCouponBtn) {
      const coupon = adminService.getAllCoupons().find((c) => c.id === editCouponBtn.dataset.editCoupon);
      openModal(renderCouponFormModal(coupon));
      return;
    }
    const delCouponBtn = target.closest('[data-delete-coupon]');
    if (delCouponBtn) {
      const res = adminService.deleteCoupon(delCouponBtn.dataset.deleteCoupon);
      showToast(res.ok ? res.message : res.error, res.ok ? 'success' : 'error');
      render();
      return;
    }

    // Download Logs & Reset Demo DB
    if (target.id === 'download-logs-btn') {
      const blob = new Blob([JSON.stringify(db.logger.getAll(), null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `mtbs-logs-${toISTDateString()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      return;
    }

    if (target.id === 'reset-demo-db-btn') {
      if (!window.confirm('Reset all movies, shows, bookings, and users to initial demo data?')) return;
      await db.resetDemoData();
      showToast('Demo database reset successfully.', 'success');
      render();
    }
  });

  document.addEventListener('change', (e) => {
    const target = e.target;
    if (target.id === 'custom-show-date') {
      uiState.showDate = target.value || toISTDateString();
      render();
    } else if (target.id === 'filter-theatre-select') {
      uiState.theatreId = target.value;
      render();
    } else if (target.id === 'filter-language' || target.id === 'filter-genre') {
      uiState.movieFilters.language = document.getElementById('filter-language')?.value || '';
      uiState.movieFilters.genre = document.getElementById('filter-genre')?.value || '';
      render();
    }
  });

  document.addEventListener('submit', async (e) => {
    const form = e.target;
    e.preventDefault();
    const fd = new FormData(form);
    const dataObj = Object.fromEntries(fd.entries());

    // Movie search
    if (form.id === 'movie-search-form') {
      uiState.movieFilters = {
        query: dataObj.query || '',
        language: dataObj.language || '',
        genre: dataObj.genre || '',
      };
      render();
      return;
    }

    // Customer Login
    if (form.id === 'customer-login-form') {
      const res = await authService.loginCustomer({
        email: dataObj.email,
        password: dataObj.password,
      });
      if (!res.ok) {
        const errBox = document.getElementById('auth-error');
        errBox.textContent = res.error;
        errBox.classList.remove('hidden');
        return;
      }
      showToast(`Welcome back, ${res.user.full_name}!`, 'success');
      navigate(form.dataset.next || '/movies');
      return;
    }

    // Customer Registration
    if (form.id === 'customer-register-form') {
      const res = await authService.registerCustomer(dataObj);
      if (!res.ok) {
        const errBox = document.getElementById('register-error');
        errBox.textContent = res.error;
        errBox.classList.remove('hidden');
        return;
      }
      uiState.flashMessage = 'Registration successful. Please log in with your credentials.';
      uiState.flashType = 'success';
      showToast('Registration successful!', 'success');
      navigate('/login');
      return;
    }

    // Admin Login
    if (form.id === 'admin-login-form') {
      const res = await authService.loginAdmin(dataObj);
      if (!res.ok) {
        const errBox = document.getElementById('admin-auth-error');
        errBox.textContent = res.error;
        errBox.classList.remove('hidden');
        return;
      }
      showToast(`Signed in as ${res.admin.full_name}`, 'success');
      navigate('/admin');
      return;
    }

    // Payment Submit
    if (form.id === 'payment-form') {
      const { user } = authService.getCustomerSession();
      if (!user) {
        navigate('/login');
        return;
      }
      const bookingId = form.dataset.bookingId;
      const method = form.dataset.method;
      const simulateFailure = Boolean(document.getElementById('sim-payment-failure')?.checked);
      const simulateEmailFailure = Boolean(document.getElementById('sim-email-failure')?.checked);

      const res = bookingService.processPayment({
        bookingId,
        userId: user.userId,
        method,
        details: dataObj,
        simulateFailure,
        simulateEmailFailure,
      });

      if (!res.ok) {
        uiState.checkoutError = res.error;
        showToast(res.error, 'error');
        render();
        return;
      }

      if (method === 'CASH_COUNTER') {
        showToast('Seats reserved! Present this slip at the theatre counter.', 'success');
        navigate(`/counter-slip/${bookingId}`);
      } else {
        uiState.emailWarning = res.emailWarning;
        showToast('Payment successful! Your QR E-Ticket is ready.', 'success');
        navigate(`/ticket/${bookingId}`);
      }
      return;
    }

    // Admin Booking Filter
    if (form.id === 'admin-booking-filter-form') {
      uiState.adminBookingFilters = {
        search: dataObj.search || '',
        movieId: dataObj.movieId || '',
        showDate: dataObj.showDate || '',
        status: dataObj.status || '',
      };
      render();
      return;
    }

    // Admin Modal Forms
    const showModalErr = (msg) => {
      const box = document.getElementById('modal-form-error');
      if (box) {
        box.textContent = msg;
        box.classList.remove('hidden');
      }
    };

    if (form.id === 'admin-movie-form') {
      const res = adminService.saveMovie({ id: form.dataset.id || null, ...dataObj });
      if (!res.ok) return showModalErr(res.error);
      closeModal();
      showToast(res.message, 'success');
      render();
      return;
    }

    if (form.id === 'admin-theatre-form') {
      const res = adminService.saveTheatre({ id: form.dataset.id || null, ...dataObj });
      if (!res.ok) return showModalErr(res.error);
      closeModal();
      showToast(res.message, 'success');
      render();
      return;
    }

    if (form.id === 'admin-screen-form') {
      const res = adminService.saveScreen({ id: form.dataset.id || null, ...dataObj });
      if (!res.ok) return showModalErr(res.error);
      closeModal();
      showToast(res.message, 'success');
      render();
      return;
    }

    if (form.id === 'admin-show-form') {
      const res = adminService.saveShow({ id: form.dataset.id || null, ...dataObj });
      if (!res.ok) return showModalErr(res.error);
      closeModal();
      showToast(res.message, 'success');
      render();
      return;
    }

    if (form.id === 'admin-coupon-form') {
      const res = adminService.saveCoupon({
        id: form.dataset.id || null,
        ...dataObj,
        is_active: dataObj.is_active === 'true',
      });
      if (!res.ok) return showModalErr(res.error);
      closeModal();
      showToast(res.message, 'success');
      render();
    }
  });
}

async function bootstrap() {
  await db.init();
  attachGlobalListeners();
  window.addEventListener('hashchange', render);
  if (!window.location.hash) {
    window.location.hash = '#/movies';
  } else {
    render();
  }
}

bootstrap();
