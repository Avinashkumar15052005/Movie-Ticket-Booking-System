/**
 * Customer UI Views: Browse/Search, Movie Shows, Seat Selection,
 * Booking Summary & Payment, QR E-Ticket, Counter Slip, Booking History & Emails.
 */

import {
  addDays,
  escapeHtml,
  formatDateDisplay,
  formatINR,
  formatTime12h,
  formatTimestampIST,
  toISTDateString,
} from '../utils/validators.js';
import { PAYMENT_METHODS } from '../services/bookingService.js';

function renderStepper(activeStep) {
  const steps = [
    'Select Movie',
    'Show & Theatre',
    'Select Seats',
    'Coupon & Payment',
    'E-Ticket / Slip',
  ];
  return `
    <div class="stepper no-print" aria-label="Booking progress">
      ${steps
        .map((label, idx) => {
          const stepNum = idx + 1;
          const cls = stepNum < activeStep ? 'done' : stepNum === activeStep ? 'active' : '';
          const sep = idx < steps.length - 1 ? '<span class="step-sep">›</span>' : '';
          return `
            <div class="step-item ${cls}">
              <span class="step-num">${stepNum < activeStep ? '✓' : stepNum}</span>
              <span>${escapeHtml(label)}</span>
            </div>
            ${sep}
          `;
        })
        .join('')}
    </div>
  `;
}

export function renderMoviesHomeView({ movies, languages, genres, filters }) {
  const cardsHtml =
    movies.length === 0
      ? `
      <div class="card" style="text-align:center;padding:36px 20px;">
        <h3 style="margin:0 0 8px;">No movie found for the search</h3>
        <p style="color:var(--text-muted);margin:0 0 16px;">Try clearing your filters or searching another movie title.</p>
        <button type="button" class="btn btn-outline" id="clear-movie-filters-btn">Show All Movies</button>
      </div>
    `
      : `
      <div class="movies-grid">
        ${movies
          .map(
            (m) => `
          <article class="movie-card">
            <div class="movie-poster" style="background:${escapeHtml(m.poster_gradient)}">
              <div class="movie-poster-top">
                <span class="poster-chip">${escapeHtml(m.certificate || 'UA')}</span>
                <span class="poster-chip">★ ${escapeHtml(m.rating || '8.0')}</span>
              </div>
              <div class="movie-poster-title">${escapeHtml(m.title)}</div>
            </div>
            <div class="movie-card-body">
              <div class="movie-meta">
                <span class="badge badge-neutral">${escapeHtml(m.language)}</span>
                <span class="badge badge-info">${escapeHtml(m.genre)}</span>
                <span>• ${m.duration_minutes} mins</span>
              </div>
              <p class="movie-desc">${escapeHtml(m.description)}</p>
              <a href="#/movie/${encodeURIComponent(m.id)}" class="btn btn-primary" style="width:100%;">
                View Shows &amp; Book
              </a>
            </div>
          </article>
        `
          )
          .join('')}
      </div>
    `;

  return `
    <section class="hero-banner">
      <div>
        <h1>Book Movie Tickets Without Queues or Hidden Fees</h1>
        <p>Browse running films, pick seats on a live screen layout, pay online or in cash at the cinema counter, and download your QR-coded e-ticket instantly.</p>
        <div class="hero-pills">
          <span class="hero-pill">₹0 Convenience Fee</span>
          <span class="hero-pill">10-Min Seat Hold</span>
          <span class="hero-pill">Cash at Counter &amp; Online</span>
          <span class="hero-pill">QR Code E-Ticket</span>
        </div>
      </div>
      <div>
        <a href="#/my-bookings" class="btn btn-outline" style="background:rgba(255,255,255,0.12);color:#fff;border-color:rgba(255,255,255,0.28);">
          My Bookings &amp; Tickets
        </a>
      </div>
    </section>

    <section class="card" style="margin-bottom:24px;">
      <form id="movie-search-form" class="filter-bar" style="margin-bottom:0;">
        <div class="form-group" style="margin-bottom:0;">
          <label for="search-query">Search Movie</label>
          <input id="search-query" name="query" type="search" class="form-control" placeholder="Search by movie title or keyword..." value="${escapeHtml(filters.query)}" />
        </div>
        <div class="form-group" style="margin-bottom:0;">
          <label for="filter-language">Language</label>
          <select id="filter-language" name="language" class="form-control">
            <option value="">All Languages</option>
            ${languages
              .map(
                (lang) =>
                  `<option value="${escapeHtml(lang)}" ${filters.language === lang ? 'selected' : ''}>${escapeHtml(lang)}</option>`
              )
              .join('')}
          </select>
        </div>
        <div class="form-group" style="margin-bottom:0;">
          <label for="filter-genre">Genre</label>
          <select id="filter-genre" name="genre" class="form-control">
            <option value="">All Genres</option>
            ${genres
              .map(
                (g) =>
                  `<option value="${escapeHtml(g)}" ${filters.genre === g ? 'selected' : ''}>${escapeHtml(g)}</option>`
              )
              .join('')}
          </select>
        </div>
        <div style="display:flex;gap:8px;">
          <button type="submit" class="btn btn-primary">Search</button>
          <button type="button" class="btn btn-outline" id="reset-search-btn">Reset</button>
        </div>
      </form>
    </section>

    <section>
      <div class="card-header">
        <h2 class="card-title">Now Showing (${movies.length})</h2>
        <span style="font-size:0.85rem;color:var(--text-muted);">Browsing requires no login • IST Showtimes</span>
      </div>
      ${cardsHtml}
    </section>
  `;
}

export function renderMovieDetailView({ movie, showDate, theatreId, theatres, theatreGroups, nowMs }) {
  if (!movie) {
    return `<div class="alert alert-error">Movie not found. <a href="#/movies">Back to movies</a></div>`;
  }

  const today = toISTDateString(nowMs);
  const quickDates = [
    { date: today, label: 'Today' },
    { date: addDays(today, 1), label: 'Tomorrow' },
    { date: addDays(today, 2), label: formatDateDisplay(addDays(today, 2)).split(',')[0] + ' ' + addDays(today, 2).slice(5) },
  ];

  const showsHtml =
    theatreGroups.length === 0
      ? `
      <div class="card" style="text-align:center;padding:30px 20px;">
        <h3 style="margin:0 0 8px;">No shows available for the chosen date</h3>
        <p style="color:var(--text-muted);margin:0 0 16px;">Shows that have already started are hidden automatically.</p>
        ${
          showDate === today
            ? `<button type="button" class="btn btn-primary" data-pick-date="${escapeHtml(addDays(today, 1))}">View Tomorrow's Shows</button>`
            : ''
        }
      </div>
    `
      : theatreGroups
          .map(
            (group) => `
          <div class="theatre-show-card">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:8px;">
              <div>
                <h3 style="margin:0;font-size:1.05rem;">${escapeHtml(group.theatre.name)}</h3>
                <div style="font-size:0.84rem;color:var(--text-muted);">${escapeHtml(group.theatre.address)}</div>
              </div>
              <span class="badge badge-neutral">${escapeHtml(group.theatre.city)}</span>
            </div>
            <div class="show-slots">
              ${group.shows
                .map((sh) =>
                  sh.soldOut
                    ? `
                  <button type="button" class="show-slot-btn sold-out" disabled>
                    <span class="slot-time">${escapeHtml(formatTime12h(sh.show_time))}</span>
                    <span class="slot-meta">${escapeHtml(sh.screenName)}</span>
                    <span class="badge badge-danger" style="margin-top:4px;">Show is sold out</span>
                  </button>
                `
                    : `
                  <button type="button" class="show-slot-btn" data-select-show="${escapeHtml(sh.id)}">
                    <span class="slot-time">${escapeHtml(formatTime12h(sh.show_time))}</span>
                    <span class="slot-meta">${escapeHtml(sh.screenName)}</span>
                    <span class="slot-meta" style="color:#065f46;font-weight:700;margin-top:4px;">
                      ${formatINR(sh.ticket_price)} • ${sh.availableSeats} seats left
                    </span>
                  </button>
                `
                )
                .join('')}
            </div>
          </div>
        `
          )
          .join('');

  return `
    ${renderStepper(2)}
    <div style="margin-bottom:16px;">
      <a href="#/movies" class="btn btn-outline btn-sm">← Back to Movies</a>
    </div>

    <div class="card movie-hero-grid" id="movie-hero-card">
      <div class="movie-poster" style="background:${escapeHtml(movie.poster_gradient)};border-radius:10px;height:180px;">
        <div class="movie-poster-top">
          <span class="poster-chip">${escapeHtml(movie.certificate)}</span>
          <span class="poster-chip">★ ${escapeHtml(movie.rating)}</span>
        </div>
        <div class="movie-poster-title">${escapeHtml(movie.title)}</div>
      </div>
      <div>
        <h1 style="margin:0 0 8px;font-size:1.55rem;">${escapeHtml(movie.title)}</h1>
        <div class="movie-meta" style="margin-bottom:12px;">
          <span class="badge badge-neutral">${escapeHtml(movie.language)}</span>
          <span class="badge badge-info">${escapeHtml(movie.genre)}</span>
          <span>• Duration: <strong>${movie.duration_minutes} mins</strong></span>
        </div>
        <p style="margin:0;color:var(--text-muted);">${escapeHtml(movie.description)}</p>
      </div>
    </div>

    <div class="card" style="margin-bottom:20px;">
      <div style="display:flex;justify-content:space-between;align-items:flex-end;flex-wrap:wrap;gap:14px;">
        <div>
          <label style="display:block;font-size:0.84rem;font-weight:700;margin-bottom:6px;">Select Show Date</label>
          <div class="date-tabs">
            ${quickDates
              .map(
                (qd) => `
              <button type="button" class="date-tab ${showDate === qd.date ? 'active' : ''}" data-pick-date="${escapeHtml(qd.date)}">
                ${escapeHtml(qd.label)}
              </button>
            `
              )
              .join('')}
            <input type="date" id="custom-show-date" class="form-control" style="width:auto;" value="${escapeHtml(showDate)}" min="${escapeHtml(today)}" />
          </div>
        </div>
        <div style="min-width:220px;">
          <label for="filter-theatre-select" style="display:block;font-size:0.84rem;font-weight:700;margin-bottom:6px;">Filter by Theatre</label>
          <select id="filter-theatre-select" class="form-control">
            <option value="">All Theatres</option>
            ${theatres
              .map(
                (t) =>
                  `<option value="${escapeHtml(t.id)}" ${theatreId === t.id ? 'selected' : ''}>${escapeHtml(t.name)}</option>`
              )
              .join('')}
          </select>
        </div>
      </div>
    </div>

    <h2 class="card-title" style="margin-bottom:12px;">Theatres &amp; Show Timings — ${escapeHtml(formatDateDisplay(showDate))}</h2>
    ${showsHtml}
  `;
}

export function renderSeatSelectionView({ layout, selectedSeatIds, holdExpiresAt, errorMsg = null }) {
  if (!layout.ok) {
    return `
      <div class="alert alert-error">${escapeHtml(layout.error)}</div>
      <a href="#/movies" class="btn btn-outline">Back to Movies</a>
    `;
  }

  const { show, movie, theatre, screen, rows } = layout;
  const seatLookup = new Map();
  for (const r of rows) {
    for (const s of r.seats) seatLookup.set(s.id, s);
  }
  const selectedSeats = selectedSeatIds.map((id) => seatLookup.get(id)).filter(Boolean);
  const subtotal = selectedSeats.reduce((sum, s) => sum + s.price, 0);

  return `
    ${renderStepper(3)}
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:16px;">
      <div>
        <a href="#/movie/${encodeURIComponent(movie.id)}" class="btn btn-outline btn-sm">← Change Showtime</a>
      </div>
      <div style="text-align:right;">
        <strong>${escapeHtml(movie.title)}</strong>
        <div style="font-size:0.84rem;color:var(--text-muted);">
          ${escapeHtml(theatre.name)} • ${escapeHtml(screen.name)} • ${escapeHtml(formatDateDisplay(show.show_date))} at ${escapeHtml(formatTime12h(show.show_time))}
        </div>
      </div>
    </div>

    ${
      holdExpiresAt
        ? `<div class="hold-banner" id="seat-hold-banner">
             <span>Seats locked for your session. Complete booking before timer expires:</span>
             <span id="hold-countdown" data-expires="${holdExpiresAt}" style="font-size:1.05rem;">10:00</span>
           </div>`
        : ''
    }
    ${errorMsg ? `<div class="alert alert-error">${escapeHtml(errorMsg)}</div>` : ''}

    <div class="seat-layout-wrap">
      <div class="card">
        <div class="screen-stage">
          <div class="screen-arc"></div>
          <div class="screen-label">SCREEN THIS WAY</div>
        </div>

        <div class="seat-grid-scroll">
          ${rows
            .map(
              (row) => `
            <div class="seat-row">
              <span class="seat-row-label">${escapeHtml(row.rowLabel)}</span>
              ${row.seats
                .map((seat) => {
                  const isSelected = selectedSeatIds.includes(seat.id);
                  let cls = 'available';
                  let disabled = false;
                  if (seat.state === 'booked') {
                    cls = 'booked';
                    disabled = true;
                  } else if (seat.state === 'held_other') {
                    cls = 'held-other';
                    disabled = true;
                  } else if (isSelected) {
                    cls = 'selected';
                  }
                  const execCls = seat.category === 'Executive' ? 'executive' : '';
                  const aisleHtml =
                    screen.aisle_after_col && seat.seat_number === screen.aisle_after_col
                      ? '<span class="seat-aisle"></span>'
                      : '';
                  return `
                    <button
                      type="button"
                      class="seat-btn ${cls} ${execCls}"
                      data-seat-id="${escapeHtml(seat.id)}"
                      title="${escapeHtml(seat.seat_code)} (${escapeHtml(seat.category)}) — ${formatINR(seat.price)}"
                      ${disabled ? 'disabled aria-disabled="true"' : ''}
                    >${seat.seat_number}</button>
                    ${aisleHtml}
                  `;
                })
                .join('')}
              <span class="seat-row-label">${escapeHtml(row.rowLabel)}</span>
            </div>
          `
            )
            .join('')}
        </div>

        <div class="seat-legend">
          <span class="legend-item"><span class="legend-box" style="background:#fff;border-color:#10b981;"></span> Available</span>
          <span class="legend-item"><span class="legend-box" style="background:#fff;border-color:#6366f1;"></span> Executive (+₹40)</span>
          <span class="legend-item"><span class="legend-box" style="background:#059669;border-color:#047857;"></span> Selected</span>
          <span class="legend-item"><span class="legend-box" style="background:#fef3c7;border-color:#d97706;"></span> Held</span>
          <span class="legend-item"><span class="legend-box" style="background:#e2e8f0;border-color:#cbd5e1;"></span> Booked</span>
        </div>
      </div>

      <aside class="card">
        <h3 class="card-title" style="margin-bottom:12px;">Selected Seats (Max 6)</h3>
        <div id="seat-selection-summary">
          ${
            selectedSeats.length === 0
              ? `<p style="color:var(--text-muted);font-size:0.9rem;">Click available seats on the layout to select up to 6 tickets.</p>`
              : `
            <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px;">
              ${selectedSeats.map((s) => `<span class="badge badge-success">${escapeHtml(s.seat_code)} (${formatINR(s.price)})</span>`).join('')}
            </div>
            <div class="summary-row">
              <span>Tickets (${selectedSeats.length})</span>
              <strong>${formatINR(subtotal)}</strong>
            </div>
            <div class="summary-row">
              <span>Convenience Fee</span>
              <strong style="color:var(--success);">₹0 (Free)</strong>
            </div>
            <div class="summary-row summary-total">
              <span>Payable Subtotal</span>
              <span>${formatINR(subtotal)}</span>
            </div>
          `
          }
        </div>
        <button
          type="button"
          id="proceed-to-checkout-btn"
          class="btn btn-primary btn-lg"
          style="width:100%;margin-top:14px;"
          ${selectedSeats.length === 0 ? 'disabled' : ''}
        >
          Hold Seats &amp; Proceed (${selectedSeats.length})
        </button>
        <p style="font-size:0.78rem;color:var(--text-muted);margin:10px 0 0;">
          Seats are held exclusively for 10 minutes once you proceed so nobody else can book them.
        </p>
      </aside>
    </div>
  `;
}

export function renderCheckoutView({ booking, selectedMethod, errorMsg = null, coupons = [] }) {
  if (!booking) {
    return `<div class="alert alert-error">Booking not found. <a href="#/movies">Browse Movies</a></div>`;
  }

  const now = Date.now();
  const holdExpired = booking.hold_expires_at && now >= booking.hold_expires_at;

  return `
    ${renderStepper(4)}
    ${
      booking.hold_expires_at && !holdExpired
        ? `<div class="hold-banner">
             <span>Seats ${escapeHtml(booking.seatCodes.join(', '))} are held for you</span>
             <span id="hold-countdown" data-expires="${booking.hold_expires_at}" style="font-size:1.08rem;">--:--</span>
           </div>`
        : ''
    }
    ${
      holdExpired
        ? `<div class="alert alert-error">
             Seat hold expired, please select seats again.
             <div style="margin-top:8px;"><a href="#/seats/${encodeURIComponent(booking.show_id)}" class="btn btn-primary btn-sm">Re-select Seats</a></div>
           </div>`
        : ''
    }
    ${errorMsg ? `<div class="alert alert-error">${escapeHtml(errorMsg)}</div>` : ''}

    <div class="seat-layout-wrap">
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Choose Payment Method</h2>
          <span class="badge badge-info">Ref: ${escapeHtml(booking.booking_ref)}</span>
        </div>

        <div class="payment-methods-grid">
          ${PAYMENT_METHODS.map(
            (pm) => `
            <button
              type="button"
              class="payment-method-card ${selectedMethod === pm.id ? 'selected' : ''}"
              data-payment-method="${escapeHtml(pm.id)}"
            >
              <span class="payment-method-title">${escapeHtml(pm.label)}</span>
              <span class="payment-method-sub">${escapeHtml(pm.subtitle)}</span>
            </button>
          `
          ).join('')}
        </div>

        <form id="payment-form" data-booking-id="${escapeHtml(booking.id)}" data-method="${escapeHtml(selectedMethod)}">
          ${renderPaymentFields(selectedMethod)}

          ${
            selectedMethod !== 'CASH_COUNTER'
              ? `
            <div class="demo-helper" style="margin-bottom:14px;">
              <strong>Gateway Simulation Controls (for SRS testing):</strong>
              <div style="display:flex;flex-direction:column;gap:6px;margin-top:6px;">
                <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
                  <input type="checkbox" id="sim-payment-failure" />
                  <span>Simulate payment decline / failure (test safe retry without losing seats)</span>
                </label>
                <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
                  <input type="checkbox" id="sim-email-failure" />
                  <span>Simulate SMTP email error (e-ticket still downloadable)</span>
                </label>
              </div>
            </div>
          `
              : `
            <div class="alert alert-warning">
              <strong>Cash at Theatre Counter:</strong> Your seats remain held until <strong>60 minutes before showtime</strong>.
              If cash is not confirmed at the counter by then, the booking is cancelled automatically.
            </div>
          `
          }

          <button type="submit" class="btn btn-success btn-lg" style="width:100%;" ${holdExpired ? 'disabled' : ''}>
            ${
              selectedMethod === 'CASH_COUNTER'
                ? `Reserve Seats &amp; Get Counter Slip (${formatINR(booking.final_amount)})`
                : booking.status === 'Failed'
                ? `Retry Payment — ${formatINR(booking.final_amount)}`
                : `Pay ${formatINR(booking.final_amount)} Now`
            }
          </button>
        </form>
      </div>

      <aside class="card">
        <h3 class="card-title" style="margin-bottom:10px;">Booking Summary</h3>
        <div style="margin-bottom:12px;">
          <strong>${escapeHtml(booking.movie.title)}</strong>
          <div style="font-size:0.84rem;color:var(--text-muted);">
            ${escapeHtml(booking.theatre.name)} • ${escapeHtml(booking.screen.name)}<br />
            ${escapeHtml(formatDateDisplay(booking.show.show_date))} • ${escapeHtml(formatTime12h(booking.show.show_time))}<br />
            Seats: <strong>${escapeHtml(booking.seatCodes.join(', '))}</strong>
          </div>
        </div>

        <div style="border-top:1px solid var(--border);padding-top:12px;margin-bottom:12px;">
          <label for="coupon-code-input" style="display:block;font-size:0.84rem;font-weight:700;margin-bottom:6px;">Discount Coupon</label>
          <div style="display:flex;gap:8px;">
            <input
              id="coupon-code-input"
              type="text"
              class="form-control"
              placeholder="Enter code (e.g. WELCOME50)"
              value="${escapeHtml(booking.coupon_code || '')}"
            />
            <button type="button" class="btn btn-outline" id="apply-coupon-btn" data-booking-id="${escapeHtml(booking.id)}">Apply</button>
            ${
              booking.coupon_code
                ? `<button type="button" class="btn btn-danger-outline btn-sm" id="remove-coupon-btn" data-booking-id="${escapeHtml(booking.id)}">✕</button>`
                : ''
            }
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;">
            ${coupons
              .slice(0, 4)
              .map(
                (c) => `
              <button type="button" class="badge badge-neutral" style="border:none;cursor:pointer;" data-fill-coupon="${escapeHtml(c.code)}" title="${escapeHtml(c.description)}">
                ${escapeHtml(c.code)}
              </button>
            `
              )
              .join('')}
          </div>
        </div>

        <div class="summary-row">
          <span>Tickets (${booking.seats.length})</span>
          <span>${formatINR(booking.subtotal_amount)}</span>
        </div>
        <div class="summary-row">
          <span>Coupon Discount ${booking.coupon_code ? `(${escapeHtml(booking.coupon_code)})` : ''}</span>
          <span style="color:var(--success);">- ${formatINR(booking.discount_amount)}</span>
        </div>
        <div class="summary-row">
          <span>Convenience Fee</span>
          <span style="color:var(--success);font-weight:700;">₹0 (Free)</span>
        </div>
        <div class="summary-row summary-total">
          <span>Final Payable</span>
          <span>${formatINR(booking.final_amount)}</span>
        </div>
      </aside>
    </div>
  `;
}

function renderPaymentFields(method) {
  switch (method) {
    case 'UPI':
      return `
        <div class="form-group">
          <label for="pay-upi-id">UPI ID *</label>
          <input id="pay-upi-id" name="upiId" type="text" class="form-control" placeholder="e.g. avinash@okaxis" value="avinash@okaxis" required />
        </div>
      `;
    case 'DEBIT_CARD':
    case 'CREDIT_CARD':
      return `
        <div class="alert alert-info" style="font-size:0.82rem;padding:8px 12px;">
          Security Guarantee: Card number and CVV are validated only and <strong>never stored</strong> in the database.
        </div>
        <div class="form-group">
          <label for="pay-card-num">${method === 'CREDIT_CARD' ? 'Credit' : 'Debit'} Card Number (16 digits) *</label>
          <input id="pay-card-num" name="cardNumber" type="text" maxlength="19" class="form-control" placeholder="4111 1111 1111 1234" value="4111111111111234" required />
        </div>
        <div class="form-grid">
          <div class="form-group">
            <label for="pay-card-exp">Expiry (MM/YY) *</label>
            <input id="pay-card-exp" name="expiry" type="text" maxlength="5" class="form-control" placeholder="12/28" value="12/28" required />
          </div>
          <div class="form-group">
            <label for="pay-card-cvv">CVV *</label>
            <input id="pay-card-cvv" name="cvv" type="password" maxlength="4" class="form-control" placeholder="123" value="123" required />
          </div>
        </div>
      `;
    case 'NET_BANKING':
      return `
        <div class="form-group">
          <label for="pay-bank">Select Bank *</label>
          <select id="pay-bank" name="bank" class="form-control" required>
            <option value="State Bank of India">State Bank of India (SBI)</option>
            <option value="HDFC Bank">HDFC Bank</option>
            <option value="ICICI Bank">ICICI Bank</option>
            <option value="Axis Bank">Axis Bank</option>
            <option value="Kotak Mahindra Bank">Kotak Mahindra Bank</option>
          </select>
        </div>
      `;
    case 'MOBILE_WALLET':
      return `
        <div class="form-group">
          <label for="pay-wallet">Select Mobile Wallet *</label>
          <select id="pay-wallet" name="wallet" class="form-control" required>
            <option value="Paytm Wallet">Paytm Wallet</option>
            <option value="PhonePe Wallet">PhonePe Wallet</option>
            <option value="Amazon Pay">Amazon Pay</option>
          </select>
        </div>
      `;
    default:
      return '';
  }
}

export function renderETicketView({ ticketResult, emailWarning = null }) {
  if (!ticketResult.ok) {
    return `
      <div class="alert alert-error">${escapeHtml(ticketResult.error)}</div>
      <a href="#/my-bookings" class="btn btn-outline">Go to My Bookings</a>
    `;
  }

  const t = ticketResult.ticket;
  return `
    ${renderStepper(5)}
    ${emailWarning ? `<div class="alert alert-warning no-print">${escapeHtml(emailWarning)}</div>` : ''}
    <div class="eticket-card" id="printable-eticket">
      <div class="eticket-header">
        <div>
          <span class="badge badge-success" style="margin-bottom:6px;">CONFIRMED E-TICKET</span>
          <h2 style="margin:0;font-size:1.35rem;">${escapeHtml(t.movie.title)}</h2>
          <div style="font-size:0.86rem;opacity:0.9;">${escapeHtml(t.movie.language)} • ${escapeHtml(t.movie.certificate)} • ${t.movie.duration_minutes} mins</div>
        </div>
        <div style="text-align:right;">
          <div style="font-size:0.75rem;opacity:0.8;">BOOKING REFERENCE</div>
          <div style="font-size:1.2rem;font-weight:900;letter-spacing:0.04em;">${escapeHtml(t.booking_ref)}</div>
        </div>
      </div>

      <div class="eticket-body">
        <div class="ticket-kv-grid">
          <div class="ticket-kv">
            <label>Theatre</label>
            <span>${escapeHtml(t.theatre.name)}</span>
          </div>
          <div class="ticket-kv">
            <label>Screen</label>
            <span>${escapeHtml(t.screen.name)}</span>
          </div>
          <div class="ticket-kv">
            <label>Date</label>
            <span>${escapeHtml(formatDateDisplay(t.show.show_date))}</span>
          </div>
          <div class="ticket-kv">
            <label>Showtime</label>
            <span>${escapeHtml(formatTime12h(t.show.show_time))}</span>
          </div>
          <div class="ticket-kv">
            <label>Seats (${t.seats.length})</label>
            <span style="color:var(--primary);">${escapeHtml(t.seatCodes.join(', '))}</span>
          </div>
          <div class="ticket-kv">
            <label>Amount Paid</label>
            <span>${formatINR(t.final_amount)} <small style="color:var(--success);font-weight:600;">(₹0 fee)</small></span>
          </div>
          <div class="ticket-kv">
            <label>Customer</label>
            <span>${escapeHtml(t.customer?.full_name || 'Guest')}</span>
          </div>
          <div class="ticket-kv">
            <label>Payment</label>
            <span>${escapeHtml(t.payment?.method || t.payment_method)} (${escapeHtml(t.payment?.transaction_ref || 'CONFIRMED')})</span>
          </div>
        </div>

        <div class="eticket-qr-box">
          ${t.qrSvg}
          <div style="font-size:0.76rem;font-weight:700;color:var(--text-muted);word-break:break-all;">
            ${escapeHtml(t.booking_ref)}
          </div>
          <div style="font-size:0.72rem;color:var(--text-muted);">Scan at theatre entry</div>
        </div>
      </div>
    </div>

    <div class="no-print" style="max-width:720px;margin:18px auto 0;display:flex;gap:10px;flex-wrap:wrap;justify-content:center;">
      <button type="button" class="btn btn-primary" id="print-ticket-btn">Print / Save PDF</button>
      <button type="button" class="btn btn-secondary" id="download-ticket-btn" data-booking-id="${escapeHtml(t.id)}">Download E-Ticket (.html)</button>
      <button type="button" class="btn btn-outline" id="resend-email-btn" data-booking-id="${escapeHtml(t.id)}">Send to E-mail</button>
      <a href="#/emails" class="btn btn-outline">View Email Outbox</a>
      <a href="#/my-bookings" class="btn btn-outline">My Bookings</a>
    </div>
  `;
}

export function renderCounterSlipView({ booking }) {
  if (!booking) {
    return `<div class="alert alert-error">Booking not found.</div>`;
  }
  return `
    ${renderStepper(5)}
    <div class="eticket-card">
      <div class="eticket-header" style="background:linear-gradient(125deg,#1e293b,#b45309);">
        <div>
          <span class="badge badge-warning" style="margin-bottom:6px;">PENDING COUNTER PAYMENT SLIP</span>
          <h2 style="margin:0;">${escapeHtml(booking.movie.title)}</h2>
        </div>
        <div style="text-align:right;">
          <div style="font-size:0.75rem;opacity:0.8;">BOOKING REFERENCE</div>
          <div style="font-size:1.25rem;font-weight:900;">${escapeHtml(booking.booking_ref)}</div>
        </div>
      </div>
      <div style="padding:24px;">
        <div class="alert alert-warning">
          Please pay <strong>${formatINR(booking.final_amount)}</strong> in cash at the <strong>${escapeHtml(booking.theatre.name)}</strong> counter
          before <strong>${escapeHtml(formatTimestampIST(booking.counter_deadline_at))}</strong> (60 mins before showtime).
          Unpaid bookings are cancelled automatically after the deadline.
        </div>
        <div class="ticket-kv-grid">
          <div class="ticket-kv"><label>Theatre &amp; Screen</label><span>${escapeHtml(booking.theatre.name)} — ${escapeHtml(booking.screen.name)}</span></div>
          <div class="ticket-kv"><label>Showtime</label><span>${escapeHtml(formatDateDisplay(booking.show.show_date))} • ${escapeHtml(formatTime12h(booking.show.show_time))}</span></div>
          <div class="ticket-kv"><label>Held Seats</label><span>${escapeHtml(booking.seatCodes.join(', '))}</span></div>
          <div class="ticket-kv"><label>Cash Due at Counter</label><span>${formatINR(booking.final_amount)} (₹0 fee)</span></div>
        </div>
      </div>
    </div>
    <div class="no-print" style="max-width:720px;margin:18px auto 0;display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
      <button type="button" class="btn btn-primary" id="print-ticket-btn">Print Counter Slip</button>
      <a href="#/my-bookings" class="btn btn-outline">Go to My Bookings</a>
      <a href="#/admin" class="btn btn-outline">Admin Counter Desk</a>
    </div>
  `;
}

export function renderMyBookingsView({ bookings, flashMsg = null }) {
  const badgeForStatus = (status) => {
    if (status === 'Confirmed') return 'badge-success';
    if (status === 'Pending') return 'badge-warning';
    if (status === 'Cancelled') return 'badge-neutral';
    return 'badge-danger';
  };

  return `
    <div class="card-header">
      <h1 class="card-title" style="font-size:1.45rem;">My Bookings</h1>
      <a href="#/movies" class="btn btn-primary btn-sm">+ Book Another Movie</a>
    </div>
    ${flashMsg ? `<div class="alert alert-success">${escapeHtml(flashMsg)}</div>` : ''}
    ${
      bookings.length === 0
        ? `
      <div class="card" style="text-align:center;padding:36px 20px;">
        <h3 style="margin:0 0 8px;">No bookings found</h3>
        <p style="color:var(--text-muted);margin:0 0 16px;">You haven't booked any movie tickets yet.</p>
        <a href="#/movies" class="btn btn-primary">Browse Movies</a>
      </div>
    `
        : bookings
            .map(
              (b) => `
          <div class="card" style="margin-bottom:14px;">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:12px;">
              <div>
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px;">
                  <span class="badge ${badgeForStatus(b.status)}">${escapeHtml(b.status)}</span>
                  <strong>${escapeHtml(b.booking_ref)}</strong>
                  <span style="font-size:0.82rem;color:var(--text-muted);">Booked ${escapeHtml(formatTimestampIST(b.created_at))}</span>
                </div>
                <h3 style="margin:4px 0;">${escapeHtml(b.movie.title || 'Movie')}</h3>
                <div style="font-size:0.88rem;color:var(--text-muted);">
                  ${escapeHtml(b.theatre.name || '')} (${escapeHtml(b.screen.name || '')}) •
                  ${escapeHtml(formatDateDisplay(b.show.show_date))} at ${escapeHtml(formatTime12h(b.show.show_time))}
                </div>
                <div style="font-size:0.88rem;margin-top:6px;">
                  Seats: <strong>${escapeHtml(b.seatCodes.join(', '))}</strong> •
                  Total: <strong>${formatINR(b.final_amount)}</strong>
                  ${b.payment ? `• Payment: <strong>${escapeHtml(b.payment.method)} (${escapeHtml(b.payment.status)})</strong>` : ''}
                  ${b.payment?.refund_amount > 0 ? `• <span style="color:var(--success);font-weight:700;">Refunded: ${formatINR(b.payment.refund_amount)}</span>` : ''}
                </div>
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                ${
                  b.status === 'Confirmed'
                    ? `<a href="#/ticket/${encodeURIComponent(b.id)}" class="btn btn-success btn-sm">View QR E-Ticket</a>`
                    : ''
                }
                ${
                  b.status === 'Pending' && b.payment_method === 'CASH_COUNTER'
                    ? `<a href="#/counter-slip/${encodeURIComponent(b.id)}" class="btn btn-outline btn-sm">Counter Slip</a>`
                    : ''
                }
                ${
                  b.status === 'Pending' && !b.payment_method
                    ? `<a href="#/checkout/${encodeURIComponent(b.id)}" class="btn btn-primary btn-sm">Complete Payment</a>`
                    : ''
                }
                ${
                  b.canRetryPayment
                    ? `<a href="#/checkout/${encodeURIComponent(b.id)}" class="btn btn-primary btn-sm">Retry Payment</a>`
                    : ''
                }
                ${
                  b.status === 'Confirmed' || b.status === 'Pending'
                    ? `<button type="button" class="btn btn-danger-outline btn-sm" data-cancel-booking="${escapeHtml(b.id)}">Cancel${b.status === 'Confirmed' ? ' & Refund' : ''}</button>`
                    : ''
                }
              </div>
            </div>
          </div>
        `
            )
            .join('')
    }
  `;
}

export function renderEmailsView({ emails, currentUserEmail = null }) {
  return `
    <div class="card-header">
      <div>
        <h1 class="card-title" style="font-size:1.4rem;">Simulated E-Mail Outbox (SMTP Log)</h1>
        <p style="margin:4px 0 0;color:var(--text-muted);font-size:0.88rem;">
          In this static GitHub Pages demo, e-ticket emails generated by MTBS are captured here for inspection.
          ${currentUserEmail ? `Showing emails for <strong>${escapeHtml(currentUserEmail)}</strong>.` : ''}
        </p>
      </div>
      <a href="#/movies" class="btn btn-outline btn-sm">Back to Movies</a>
    </div>
    ${
      emails.length === 0
        ? `<div class="card">No e-ticket emails sent yet. Confirm an online or counter booking to generate one.</div>`
        : emails
            .map(
              (em) => `
          <div class="card" style="margin-bottom:12px;">
            <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
              <div>
                <strong>${escapeHtml(em.subject)}</strong>
                <div style="font-size:0.82rem;color:var(--text-muted);">To: ${escapeHtml(em.to_email)} • ${escapeHtml(formatTimestampIST(em.sent_at))}</div>
              </div>
              <span class="badge ${em.status === 'Sent' ? 'badge-success' : 'badge-danger'}">${escapeHtml(em.status)}</span>
            </div>
            <div style="background:var(--surface-alt);padding:12px;border-radius:8px;font-size:0.88rem;">
              ${em.body_html}
            </div>
          </div>
        `
            )
            .join('')
    }
  `;
}
