/**
 * Authentication Views: Customer Login, Registration, and Admin Login (SRS 3.2.1, 3.2.11).
 */

import { escapeHtml } from '../utils/validators.js';

export function renderLoginView({ nextRoute = '/movies', flashMessage = null, flashType = 'info' }) {
  return `
    <div style="max-width:460px;margin:20px auto;">
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Customer Login</h2>
          <span class="badge badge-info">MTBS Account</span>
        </div>
        ${flashMessage ? `<div class="alert alert-${flashType === 'error' ? 'error' : flashType === 'success' ? 'success' : 'info'}">${escapeHtml(flashMessage)}</div>` : ''}
        <div id="auth-error" class="alert alert-error hidden"></div>
        <form id="customer-login-form" data-next="${escapeHtml(nextRoute)}">
          <div class="form-group">
            <label for="login-email">E-mail Address</label>
            <input id="login-email" name="email" type="email" class="form-control" placeholder="you@example.com" required />
          </div>
          <div class="form-group">
            <label for="login-password">Password</label>
            <input id="login-password" name="password" type="password" class="form-control" placeholder="Enter your password" required />
          </div>
          <button type="submit" class="btn btn-primary" style="width:100%;">Log In</button>
        </form>

        <div class="demo-helper">
          <strong>Quick Demo Customer Accounts:</strong>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;">
            <button type="button" class="btn btn-outline btn-sm" data-demo-login="customer@mtbs.in" data-demo-pass="demo123">
              Fill Avinash (customer@mtbs.in)
            </button>
            <button type="button" class="btn btn-outline btn-sm" data-demo-login="riya@mtbs.in" data-demo-pass="movie123">
              Fill Riya (riya@mtbs.in)
            </button>
          </div>
        </div>

        <p style="margin:16px 0 0;font-size:0.9rem;color:var(--text-muted);text-align:center;">
          New to MTBS? <a href="#/register" style="color:var(--primary);font-weight:700;">Create an account</a>
        </p>
      </div>
    </div>
  `;
}

export function renderRegisterView() {
  return `
    <div style="max-width:500px;margin:20px auto;">
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Customer Registration</h2>
          <span class="badge badge-success">Free Account</span>
        </div>
        <div id="register-error" class="alert alert-error hidden"></div>
        <form id="customer-register-form">
          <div class="form-group">
            <label for="reg-name">Full Name *</label>
            <input id="reg-name" name="fullName" type="text" class="form-control" placeholder="e.g. Avinash Kumar" required />
          </div>
          <div class="form-group">
            <label for="reg-email">E-mail Address *</label>
            <input id="reg-email" name="email" type="email" class="form-control" placeholder="e.g. name@example.com" required />
          </div>
          <div class="form-group">
            <label for="reg-mobile">Mobile Number (10 digits) *</label>
            <input id="reg-mobile" name="mobile" type="tel" class="form-control" placeholder="e.g. 9876543210" required />
          </div>
          <div class="form-grid">
            <div class="form-group">
              <label for="reg-password">Password (min 6 chars) *</label>
              <input id="reg-password" name="password" type="password" class="form-control" required minlength="6" />
            </div>
            <div class="form-group">
              <label for="reg-confirm">Confirm Password *</label>
              <input id="reg-confirm" name="confirmPassword" type="password" class="form-control" required minlength="6" />
            </div>
          </div>
          <button type="submit" class="btn btn-primary" style="width:100%;">Create Account</button>
        </form>
        <p style="margin:16px 0 0;font-size:0.9rem;color:var(--text-muted);text-align:center;">
          Already have an account? <a href="#/login" style="color:var(--primary);font-weight:700;">Log in here</a>
        </p>
      </div>
    </div>
  `;
}

export function renderAdminLoginView({ flashMessage = null } = {}) {
  return `
    <div style="max-width:460px;margin:20px auto;">
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Administrator &amp; Counter Staff Login</h2>
          <span class="badge badge-warning">Restricted</span>
        </div>
        ${flashMessage ? `<div class="alert alert-warning">${escapeHtml(flashMessage)}</div>` : ''}
        <div id="admin-auth-error" class="alert alert-error hidden"></div>
        <form id="admin-login-form">
          <div class="form-group">
            <label for="admin-username">Username</label>
            <input id="admin-username" name="username" type="text" class="form-control" placeholder="admin or counter" required />
          </div>
          <div class="form-group">
            <label for="admin-password">Password</label>
            <input id="admin-password" name="password" type="password" class="form-control" placeholder="Enter admin password" required />
          </div>
          <button type="submit" class="btn btn-secondary" style="width:100%;">Sign In to Admin Portal</button>
        </form>

        <div class="demo-helper">
          <strong>Demo Staff Credentials:</strong>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;">
            <button type="button" class="btn btn-outline btn-sm" data-demo-admin="admin" data-demo-pass="admin123">
              Fill Admin (admin / admin123)
            </button>
            <button type="button" class="btn btn-outline btn-sm" data-demo-admin="counter" data-demo-pass="admin123">
              Fill Counter Staff (counter / admin123)
            </button>
          </div>
        </div>
      </div>
    </div>
  `;
}
