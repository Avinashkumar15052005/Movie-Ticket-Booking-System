/**
 * Administrator & Counter Staff Portal Views (SRS 3.2.11, 3.2.12, 3.2.13, 3.3.7).
 */

import {
  escapeHtml,
  formatDateDisplay,
  formatINR,
  formatTime12h,
  formatTimestampIST,
  toISTDateString,
} from '../utils/validators.js';

export function renderAdminDashboardView({
  admin,
  activeTab,
  revenueSummary,
  bookings,
  bookingFilters,
  movies,
  theatres,
  shows,
  coupons,
  logs,
}) {
  const tabs = [
    { id: 'overview', label: 'Overview & Revenue' },
    { id: 'bookings', label: `Bookings & Counter (${revenueSummary.totals.pendingCounterCount} pending)` },
    { id: 'movies', label: `Movies (${movies.length})` },
    { id: 'theatres', label: `Theatres & Screens (${theatres.length})` },
    { id: 'shows', label: `Shows (${shows.length})` },
    { id: 'coupons', label: `Coupons (${coupons.length})` },
    { id: 'logs', label: 'System Logs & Reset' },
  ];

  return `
    <div class="card-header">
      <div>
        <h1 class="card-title" style="font-size:1.45rem;">Administrator &amp; Counter Portal</h1>
        <div style="font-size:0.86rem;color:var(--text-muted);">
          Signed in as <strong>${escapeHtml(admin.full_name)}</strong> (${escapeHtml(admin.role)})
        </div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <a href="#/movies" class="btn btn-outline btn-sm">Customer Storefront</a>
        <button type="button" id="admin-logout-btn" class="btn btn-danger-outline btn-sm">Admin Logout</button>
      </div>
    </div>

    <div class="admin-tabs">
      ${tabs
        .map(
          (t) => `
        <button type="button" class="admin-tab ${activeTab === t.id ? 'active' : ''}" data-admin-tab="${escapeHtml(t.id)}">
          ${escapeHtml(t.label)}
        </button>
      `
        )
        .join('')}
    </div>

    <div id="admin-tab-body">
      ${renderAdminTabBody({
        activeTab,
        revenueSummary,
        bookings,
        bookingFilters,
        movies,
        theatres,
        shows,
        coupons,
        logs,
      })}
    </div>
  `;
}

function renderAdminTabBody({
  activeTab,
  revenueSummary,
  bookings,
  bookingFilters,
  movies,
  theatres,
  shows,
  coupons,
  logs,
}) {
  switch (activeTab) {
    case 'overview':
      return renderOverviewTab(revenueSummary);
    case 'bookings':
      return renderBookingsTab({ bookings, bookingFilters, movies });
    case 'movies':
      return renderMoviesTab(movies);
    case 'theatres':
      return renderTheatresTab(theatres);
    case 'shows':
      return renderShowsTab({ shows, movies, theatres });
    case 'coupons':
      return renderCouponsTab(coupons);
    case 'logs':
      return renderLogsTab(logs);
    default:
      return renderOverviewTab(revenueSummary);
  }
}

function renderOverviewTab({ totals, byMovie, byDate }) {
  return `
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">Confirmed Revenue</div>
        <div class="kpi-value" style="color:var(--success);">${formatINR(totals.totalConfirmedRevenue)}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Confirmed Bookings</div>
        <div class="kpi-value">${totals.totalConfirmedBookings}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Pending Counter Cash</div>
        <div class="kpi-value" style="color:var(--warning);">${totals.pendingCounterCount} <small style="font-size:0.85rem;">(${formatINR(totals.pendingCounterAmount)})</small></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Total Refunds Issued</div>
        <div class="kpi-value" style="color:var(--danger);">${formatINR(totals.totalRefunded)}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Active Movies / Shows</div>
        <div class="kpi-value">${totals.activeMovies} / ${totals.activeShows}</div>
      </div>
    </div>

    <div class="form-grid" style="grid-template-columns:repeat(auto-fit,minmax(320px,1fr));">
      <div class="card">
        <h3 class="card-title" style="margin-bottom:12px;">Bookings &amp; Revenue by Movie</h3>
        <div class="table-responsive">
          <table class="data-table">
            <thead>
              <tr><th>Movie</th><th>Confirmed</th><th>Seats</th><th>Pending Cash</th><th>Revenue</th></tr>
            </thead>
            <tbody>
              ${
                byMovie.length === 0
                  ? '<tr><td colspan="5">No bookings recorded yet.</td></tr>'
                  : byMovie
                      .map(
                        (r) => `
                    <tr>
                      <td><strong>${escapeHtml(r.movieTitle)}</strong></td>
                      <td>${r.confirmedBookings}</td>
                      <td>${r.seatsSold}</td>
                      <td>${r.pendingCounter}</td>
                      <td><strong>${formatINR(r.revenue)}</strong></td>
                    </tr>
                  `
                      )
                      .join('')
              }
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <h3 class="card-title" style="margin-bottom:12px;">Bookings &amp; Revenue by Show Date</h3>
        <div class="table-responsive">
          <table class="data-table">
            <thead>
              <tr><th>Show Date</th><th>Confirmed</th><th>Seats</th><th>Revenue</th></tr>
            </thead>
            <tbody>
              ${
                byDate.length === 0
                  ? '<tr><td colspan="4">No bookings recorded yet.</td></tr>'
                  : byDate
                      .map(
                        (r) => `
                    <tr>
                      <td><strong>${escapeHtml(formatDateDisplay(r.showDate))}</strong></td>
                      <td>${r.confirmedBookings}</td>
                      <td>${r.seatsSold}</td>
                      <td><strong>${formatINR(r.revenue)}</strong></td>
                    </tr>
                  `
                      )
                      .join('')
              }
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

function renderBookingsTab({ bookings, bookingFilters, movies }) {
  return `
    <div class="card" style="margin-bottom:16px;">
      <form id="admin-booking-filter-form" class="filter-bar" style="margin-bottom:0;">
        <div class="form-group" style="margin-bottom:0;">
          <label for="ab-search">Booking Ref or Customer Name</label>
          <input id="ab-search" name="search" type="search" class="form-control" placeholder="e.g. MTBS-2026 or Avinash" value="${escapeHtml(bookingFilters.search)}" />
        </div>
        <div class="form-group" style="margin-bottom:0;">
          <label for="ab-movie">Movie</label>
          <select id="ab-movie" name="movieId" class="form-control">
            <option value="">All Movies</option>
            ${movies
              .map(
                (m) =>
                  `<option value="${escapeHtml(m.id)}" ${bookingFilters.movieId === m.id ? 'selected' : ''}>${escapeHtml(m.title)}</option>`
              )
              .join('')}
          </select>
        </div>
        <div class="form-group" style="margin-bottom:0;">
          <label for="ab-status">Status</label>
          <select id="ab-status" name="status" class="form-control">
            <option value="">All Statuses</option>
            ${['Confirmed', 'Pending', 'Cancelled', 'Failed']
              .map((st) => `<option value="${st}" ${bookingFilters.status === st ? 'selected' : ''}>${st}</option>`)
              .join('')}
          </select>
        </div>
        <div style="display:flex;gap:8px;">
          <input type="date" name="showDate" class="form-control" value="${escapeHtml(bookingFilters.showDate)}" title="Filter by show date" />
          <button type="submit" class="btn btn-primary">Filter</button>
        </div>
      </form>
    </div>

    <div class="card">
      <div class="card-header">
        <h3 class="card-title">Bookings &amp; Payments (${bookings.length})</h3>
      </div>
      <div class="table-responsive">
        <table class="data-table">
          <thead>
            <tr>
              <th>Ref</th>
              <th>Customer</th>
              <th>Movie &amp; Show</th>
              <th>Seats</th>
              <th>Amount</th>
              <th>Payment</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            ${
              bookings.length === 0
                ? '<tr><td colspan="8">Booking reference not found for the selected filters.</td></tr>'
                : bookings
                    .map(
                      (b) => `
                  <tr>
                    <td>
                      <strong>${escapeHtml(b.booking_ref)}</strong>
                      <div style="font-size:0.75rem;color:var(--text-muted);">${escapeHtml(formatTimestampIST(b.created_at))}</div>
                    </td>
                    <td>
                      <strong>${escapeHtml(b.customer?.full_name || 'N/A')}</strong>
                      <div style="font-size:0.76rem;color:var(--text-muted);">${escapeHtml(b.customer?.email || '')}</div>
                    </td>
                    <td>
                      <strong>${escapeHtml(b.movie.title || '')}</strong>
                      <div style="font-size:0.76rem;color:var(--text-muted);">
                        ${escapeHtml(b.theatre.name || '')} • ${escapeHtml(b.show.show_date || '')} ${escapeHtml(formatTime12h(b.show.show_time))}
                      </div>
                    </td>
                    <td>${escapeHtml(b.seatCodes.join(', '))}</td>
                    <td>
                      <strong>${formatINR(b.final_amount)}</strong>
                      ${b.discount_amount > 0 ? `<div style="font-size:0.74rem;color:var(--success);">-${formatINR(b.discount_amount)} (${escapeHtml(b.coupon_code)})</div>` : ''}
                    </td>
                    <td>
                      ${escapeHtml(b.payment?.method || b.payment_method || 'Unpaid')}
                      <div style="font-size:0.74rem;color:var(--text-muted);">${escapeHtml(b.payment?.status || '')}</div>
                    </td>
                    <td>
                      <span class="badge ${
                        b.status === 'Confirmed'
                          ? 'badge-success'
                          : b.status === 'Pending'
                          ? 'badge-warning'
                          : b.status === 'Cancelled'
                          ? 'badge-neutral'
                          : 'badge-danger'
                      }">${escapeHtml(b.status)}</span>
                    </td>
                    <td>
                      ${
                        b.status === 'Pending' && b.payment_method === 'CASH_COUNTER'
                          ? `<button type="button" class="btn btn-success btn-sm" data-confirm-counter="${escapeHtml(b.id)}">Confirm Cash Received</button>`
                          : b.status === 'Confirmed'
                          ? `<a href="#/ticket/${encodeURIComponent(b.id)}" class="btn btn-outline btn-sm">View E-Ticket</a>`
                          : '<span style="color:var(--text-muted);font-size:0.8rem;">—</span>'
                      }
                    </td>
                  </tr>
                `
                    )
                    .join('')
            }
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderMoviesTab(movies) {
  return `
    <div class="card">
      <div class="card-header">
        <h3 class="card-title">Manage Movies</h3>
        <button type="button" class="btn btn-primary btn-sm" id="add-movie-btn">+ Add Movie</button>
      </div>
      <div class="table-responsive">
        <table class="data-table">
          <thead>
            <tr><th>Title</th><th>Language</th><th>Genre</th><th>Duration</th><th>Status</th><th>Actions</th></tr>
          </thead>
          <tbody>
            ${movies
              .map(
                (m) => `
              <tr>
                <td><strong>${escapeHtml(m.title)}</strong></td>
                <td>${escapeHtml(m.language)}</td>
                <td>${escapeHtml(m.genre)}</td>
                <td>${m.duration_minutes} mins</td>
                <td><span class="badge ${m.status === 'Active' ? 'badge-success' : 'badge-neutral'}">${escapeHtml(m.status)}</span></td>
                <td style="white-space:nowrap;">
                  <button type="button" class="btn btn-outline btn-sm" data-edit-movie="${escapeHtml(m.id)}">Edit</button>
                  <button type="button" class="btn btn-danger-outline btn-sm" data-delete-movie="${escapeHtml(m.id)}">Delete</button>
                </td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderTheatresTab(theatres) {
  return `
    <div class="card" style="margin-bottom:16px;">
      <div class="card-header">
        <h3 class="card-title">Manage Theatres &amp; Screens</h3>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn btn-primary btn-sm" id="add-theatre-btn">+ Add Theatre</button>
          <button type="button" class="btn btn-secondary btn-sm" id="add-screen-btn">+ Add Screen &amp; Seat Layout</button>
        </div>
      </div>
      ${theatres
        .map(
          (t) => `
        <div class="theatre-show-card">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:10px;">
            <div>
              <h4 style="margin:0;">${escapeHtml(t.name)} (${escapeHtml(t.city)})</h4>
              <div style="font-size:0.84rem;color:var(--text-muted);">${escapeHtml(t.address)}</div>
            </div>
            <div style="display:flex;gap:6px;">
              <button type="button" class="btn btn-outline btn-sm" data-edit-theatre="${escapeHtml(t.id)}">Edit Theatre</button>
              <button type="button" class="btn btn-danger-outline btn-sm" data-delete-theatre="${escapeHtml(t.id)}">Delete</button>
            </div>
          </div>
          <div style="margin-top:12px;">
            ${
              t.screens.length === 0
                ? '<div style="font-size:0.85rem;color:var(--text-muted);">No screens added yet.</div>'
                : `<div class="table-responsive">
                    <table class="data-table">
                      <thead><tr><th>Screen</th><th>Dimensions</th><th>Total Seats</th><th>Actions</th></tr></thead>
                      <tbody>
                        ${t.screens
                          .map(
                            (sc) => `
                          <tr>
                            <td><strong>${escapeHtml(sc.name)}</strong></td>
                            <td>${sc.rows} rows × ${sc.cols} cols</td>
                            <td>${sc.seatCount} seats</td>
                            <td>
                              <button type="button" class="btn btn-outline btn-sm" data-edit-screen="${escapeHtml(sc.id)}">Edit</button>
                              <button type="button" class="btn btn-danger-outline btn-sm" data-delete-screen="${escapeHtml(sc.id)}">Delete</button>
                            </td>
                          </tr>
                        `
                          )
                          .join('')}
                      </tbody>
                    </table>
                  </div>`
            }
          </div>
        </div>
      `
        )
        .join('')}
    </div>
  `;
}

function renderShowsTab({ shows }) {
  return `
    <div class="card">
      <div class="card-header">
        <h3 class="card-title">Manage Shows (Overlap Clash Protected)</h3>
        <button type="button" class="btn btn-primary btn-sm" id="add-show-btn">+ Schedule Show</button>
      </div>
      <div class="table-responsive">
        <table class="data-table">
          <thead>
            <tr><th>Movie</th><th>Theatre &amp; Screen</th><th>Date</th><th>Time</th><th>Price</th><th>Bookings</th><th>Actions</th></tr>
          </thead>
          <tbody>
            ${shows
              .map(
                (sh) => `
              <tr>
                <td><strong>${escapeHtml(sh.movie.title || 'Unknown')}</strong></td>
                <td>${escapeHtml(sh.theatre.name || '')} • ${escapeHtml(sh.screen.name || '')}</td>
                <td>${escapeHtml(formatDateDisplay(sh.show_date))}</td>
                <td>${escapeHtml(formatTime12h(sh.show_time))}</td>
                <td><strong>${formatINR(sh.ticket_price)}</strong></td>
                <td>${sh.bookingCount}</td>
                <td style="white-space:nowrap;">
                  <button type="button" class="btn btn-outline btn-sm" data-edit-show="${escapeHtml(sh.id)}">Edit</button>
                  <button type="button" class="btn btn-danger-outline btn-sm" data-delete-show="${escapeHtml(sh.id)}">Delete</button>
                </td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderCouponsTab(coupons) {
  return `
    <div class="card">
      <div class="card-header">
        <h3 class="card-title">Manage Discount Coupons</h3>
        <button type="button" class="btn btn-primary btn-sm" id="add-coupon-btn">+ Add Coupon</button>
      </div>
      <div class="table-responsive">
        <table class="data-table">
          <thead>
            <tr><th>Code</th><th>Discount</th><th>Min Order</th><th>Valid Until</th><th>Status</th><th>Actions</th></tr>
          </thead>
          <tbody>
            ${coupons
              .map(
                (c) => `
              <tr>
                <td><strong>${escapeHtml(c.code)}</strong><div style="font-size:0.76rem;color:var(--text-muted);">${escapeHtml(c.description || '')}</div></td>
                <td>${c.discount_type === 'PERCENT' ? `${c.discount_value}%` : formatINR(c.discount_value)}</td>
                <td>${formatINR(c.min_amount || 0)}</td>
                <td>${escapeHtml(c.valid_until)}</td>
                <td><span class="badge ${c.is_active ? 'badge-success' : 'badge-neutral'}">${c.is_active ? 'Active' : 'Inactive'}</span></td>
                <td style="white-space:nowrap;">
                  <button type="button" class="btn btn-outline btn-sm" data-edit-coupon="${escapeHtml(c.id)}">Edit</button>
                  <button type="button" class="btn btn-danger-outline btn-sm" data-delete-coupon="${escapeHtml(c.id)}">Delete</button>
                </td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderLogsTab(logs) {
  return `
    <div class="card" style="margin-bottom:16px;">
      <div class="card-header">
        <div>
          <h3 class="card-title">System Activity &amp; Error Logs (SRS 3.3.7)</h3>
          <div style="font-size:0.84rem;color:var(--text-muted);">Audit trail of bookings, payments, cancellations, and errors.</div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn btn-outline btn-sm" id="download-logs-btn">Download Logs (.json)</button>
          <button type="button" class="btn btn-danger-outline btn-sm" id="reset-demo-db-btn">Reset Demo Database</button>
        </div>
      </div>
      <div class="table-responsive">
        <table class="data-table">
          <thead><tr><th>Timestamp</th><th>Level</th><th>Module</th><th>Message</th></tr></thead>
          <tbody>
            ${
              logs.length === 0
                ? '<tr><td colspan="4">No log entries recorded yet.</td></tr>'
                : logs
                    .slice(0, 60)
                    .map(
                      (l) => `
                  <tr>
                    <td style="white-space:nowrap;font-size:0.78rem;">${escapeHtml(formatTimestampIST(Date.parse(l.timestamp)))}</td>
                    <td><span class="badge ${l.level === 'ERROR' ? 'badge-danger' : l.level === 'WARN' ? 'badge-warning' : 'badge-info'}">${escapeHtml(l.level)}</span></td>
                    <td><strong>${escapeHtml(l.module)}</strong></td>
                    <td>${escapeHtml(l.message)}</td>
                  </tr>
                `
                    )
                    .join('')
            }
          </tbody>
        </table>
      </div>
    </div>
  `;
}

export function renderMovieFormModal(movie = null) {
  return `
    <div class="card-header">
      <h3 class="card-title">${movie ? 'Edit Movie' : 'Add New Movie'}</h3>
      <button type="button" class="btn btn-outline btn-sm" data-close-modal>✕</button>
    </div>
    <div id="modal-form-error" class="alert alert-error hidden"></div>
    <form id="admin-movie-form" data-id="${escapeHtml(movie?.id || '')}">
      <div class="form-group">
        <label>Movie Title *</label>
        <input name="title" class="form-control" value="${escapeHtml(movie?.title || '')}" required />
      </div>
      <div class="form-grid">
        <div class="form-group">
          <label>Language *</label>
          <input name="language" class="form-control" placeholder="Hindi, Bengali, English..." value="${escapeHtml(movie?.language || '')}" required />
        </div>
        <div class="form-group">
          <label>Genre *</label>
          <input name="genre" class="form-control" placeholder="Action Thriller, Drama..." value="${escapeHtml(movie?.genre || '')}" required />
        </div>
      </div>
      <div class="form-grid">
        <div class="form-group">
          <label>Duration (minutes) *</label>
          <input name="duration_minutes" type="number" min="30" max="360" class="form-control" value="${movie?.duration_minutes || 135}" required />
        </div>
        <div class="form-group">
          <label>Status</label>
          <select name="status" class="form-control">
            <option value="Active" ${movie?.status !== 'Inactive' ? 'selected' : ''}>Active</option>
            <option value="Inactive" ${movie?.status === 'Inactive' ? 'selected' : ''}>Inactive</option>
          </select>
        </div>
      </div>
      <div class="form-group">
        <label>Description *</label>
        <textarea name="description" rows="3" class="form-control" required>${escapeHtml(movie?.description || '')}</textarea>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button type="button" class="btn btn-outline" data-close-modal>Cancel</button>
        <button type="submit" class="btn btn-primary">Save Movie</button>
      </div>
    </form>
  `;
}

export function renderTheatreFormModal(theatre = null) {
  return `
    <div class="card-header">
      <h3 class="card-title">${theatre ? 'Edit Theatre' : 'Add New Theatre'}</h3>
      <button type="button" class="btn btn-outline btn-sm" data-close-modal>✕</button>
    </div>
    <div id="modal-form-error" class="alert alert-error hidden"></div>
    <form id="admin-theatre-form" data-id="${escapeHtml(theatre?.id || '')}">
      <div class="form-group">
        <label>Theatre Name *</label>
        <input name="name" class="form-control" value="${escapeHtml(theatre?.name || '')}" required />
      </div>
      <div class="form-group">
        <label>City *</label>
        <input name="city" class="form-control" value="${escapeHtml(theatre?.city || 'Kolkata')}" required />
      </div>
      <div class="form-group">
        <label>Address *</label>
        <input name="address" class="form-control" value="${escapeHtml(theatre?.address || '')}" required />
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button type="button" class="btn btn-outline" data-close-modal>Cancel</button>
        <button type="submit" class="btn btn-primary">Save Theatre</button>
      </div>
    </form>
  `;
}

export function renderScreenFormModal({ screen = null, theatres = [] }) {
  return `
    <div class="card-header">
      <h3 class="card-title">${screen ? 'Edit Screen' : 'Add Screen & Seat Layout'}</h3>
      <button type="button" class="btn btn-outline btn-sm" data-close-modal>✕</button>
    </div>
    <div id="modal-form-error" class="alert alert-error hidden"></div>
    <form id="admin-screen-form" data-id="${escapeHtml(screen?.id || '')}">
      <div class="form-group">
        <label>Theatre *</label>
        <select name="theatre_id" class="form-control" required>
          ${theatres
            .map(
              (t) =>
                `<option value="${escapeHtml(t.id)}" ${screen?.theatre_id === t.id ? 'selected' : ''}>${escapeHtml(t.name)}</option>`
            )
            .join('')}
        </select>
      </div>
      <div class="form-group">
        <label>Screen Name *</label>
        <input name="name" class="form-control" placeholder="e.g. Audi 3" value="${escapeHtml(screen?.name || '')}" required />
      </div>
      <div class="form-grid">
        <div class="form-group">
          <label>Rows (1–15) *</label>
          <input name="rows" type="number" min="1" max="15" class="form-control" value="${screen?.rows || 6}" required />
        </div>
        <div class="form-group">
          <label>Seats per Row (2–16) *</label>
          <input name="cols" type="number" min="2" max="16" class="form-control" value="${screen?.cols || 10}" required />
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button type="button" class="btn btn-outline" data-close-modal>Cancel</button>
        <button type="submit" class="btn btn-primary">Save Screen &amp; Generate Seats</button>
      </div>
    </form>
  `;
}

export function renderShowFormModal({ show = null, movies = [], theatres = [] }) {
  const defaultDate = show?.show_date || toISTDateString();
  return `
    <div class="card-header">
      <h3 class="card-title">${show ? 'Edit Show' : 'Schedule New Show'}</h3>
      <button type="button" class="btn btn-outline btn-sm" data-close-modal>✕</button>
    </div>
    <div id="modal-form-error" class="alert alert-error hidden"></div>
    <form id="admin-show-form" data-id="${escapeHtml(show?.id || '')}">
      <div class="form-group">
        <label>Movie *</label>
        <select name="movie_id" class="form-control" required>
          ${movies
            .filter((m) => m.status === 'Active' || m.id === show?.movie_id)
            .map(
              (m) =>
                `<option value="${escapeHtml(m.id)}" ${show?.movie_id === m.id ? 'selected' : ''}>${escapeHtml(m.title)} (${m.duration_minutes}m)</option>`
            )
            .join('')}
        </select>
      </div>
      <div class="form-group">
        <label>Theatre &amp; Screen *</label>
        <select name="screen_id" class="form-control" required>
          ${theatres
            .flatMap((t) =>
              t.screens.map(
                (sc) =>
                  `<option value="${escapeHtml(sc.id)}" ${show?.screen_id === sc.id ? 'selected' : ''}>${escapeHtml(t.name)} — ${escapeHtml(sc.name)}</option>`
              )
            )
            .join('')}
        </select>
      </div>
      <div class="form-grid">
        <div class="form-group">
          <label>Show Date *</label>
          <input name="show_date" type="date" class="form-control" value="${escapeHtml(defaultDate)}" required />
        </div>
        <div class="form-group">
          <label>Start Time (IST 24h) *</label>
          <input name="show_time" type="time" class="form-control" value="${escapeHtml(show?.show_time || '18:30')}" required />
        </div>
      </div>
      <div class="form-group">
        <label>Base Ticket Price (INR) *</label>
        <input name="ticket_price" type="number" min="50" max="2500" class="form-control" value="${show?.ticket_price || 240}" required />
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button type="button" class="btn btn-outline" data-close-modal>Cancel</button>
        <button type="submit" class="btn btn-primary">Save Show</button>
      </div>
    </form>
  `;
}

export function renderCouponFormModal(coupon = null) {
  return `
    <div class="card-header">
      <h3 class="card-title">${coupon ? 'Edit Coupon' : 'Add Discount Coupon'}</h3>
      <button type="button" class="btn btn-outline btn-sm" data-close-modal>✕</button>
    </div>
    <div id="modal-form-error" class="alert alert-error hidden"></div>
    <form id="admin-coupon-form" data-id="${escapeHtml(coupon?.id || '')}">
      <div class="form-grid">
        <div class="form-group">
          <label>Coupon Code *</label>
          <input name="code" class="form-control" placeholder="e.g. WEEKEND25" value="${escapeHtml(coupon?.code || '')}" required />
        </div>
        <div class="form-group">
          <label>Discount Type *</label>
          <select name="discount_type" class="form-control">
            <option value="FLAT" ${coupon?.discount_type === 'FLAT' ? 'selected' : ''}>Flat INR (₹)</option>
            <option value="PERCENT" ${coupon?.discount_type === 'PERCENT' ? 'selected' : ''}>Percentage (%)</option>
          </select>
        </div>
      </div>
      <div class="form-grid">
        <div class="form-group">
          <label>Discount Value *</label>
          <input name="discount_value" type="number" min="1" class="form-control" value="${coupon?.discount_value || 50}" required />
        </div>
        <div class="form-group">
          <label>Minimum Booking Amount (₹)</label>
          <input name="min_amount" type="number" min="0" class="form-control" value="${coupon?.min_amount ?? 150}" />
        </div>
      </div>
      <div class="form-grid">
        <div class="form-group">
          <label>Valid Until *</label>
          <input name="valid_until" type="date" class="form-control" value="${escapeHtml(coupon?.valid_until || toISTDateString())}" required />
        </div>
        <div class="form-group">
          <label>Status</label>
          <select name="is_active" class="form-control">
            <option value="true" ${coupon?.is_active !== false ? 'selected' : ''}>Active</option>
            <option value="false" ${coupon?.is_active === false ? 'selected' : ''}>Inactive</option>
          </select>
        </div>
      </div>
      <div class="form-group">
        <label>Description</label>
        <input name="description" class="form-control" value="${escapeHtml(coupon?.description || '')}" placeholder="Short promo note" />
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button type="button" class="btn btn-outline" data-close-modal>Cancel</button>
        <button type="submit" class="btn btn-primary">Save Coupon</button>
      </div>
    </form>
  `;
}
