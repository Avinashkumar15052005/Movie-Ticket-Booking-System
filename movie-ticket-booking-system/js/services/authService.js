/**
 * Authentication & Session Management Service (SRS 3.2.1, 3.2.11, 3.3.6).
 * Enforces hashed passwords and 30-minute inactivity timeout.
 */

import { generateId, hashPassword, verifyPassword } from '../utils/crypto.js';
import { isValidEmail, isValidMobile, normalizeMobile } from '../utils/validators.js';

export const SESSION_STORAGE_KEY = 'mtbs_session_v1';
export const SESSION_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes (SRS 3.2.1)

export class AuthService {
  /**
   * @param {import('../models/storage.js').Database} db
   */
  constructor(db) {
    this.db = db;
  }

  _readSession() {
    const raw = this.db.storage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  _writeSession(session) {
    if (!session) {
      this.db.storage.removeItem(SESSION_STORAGE_KEY);
    } else {
      this.db.storage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    }
  }

  /**
   * Registers a new customer (SRS 3.2.1).
   * @param {{fullName: string, email: string, mobile: string, password: string, confirmPassword: string}} input
   * @returns {Promise<{ok: boolean, message?: string, error?: string, user?: object}>}
   */
  async registerCustomer({ fullName, email, mobile, password, confirmPassword }) {
    const cleanName = String(fullName || '').trim();
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanMobile = normalizeMobile(mobile);
    const pwd = String(password || '');
    const confirmPwd = String(confirmPassword || '');

    if (!cleanName || !cleanEmail || !cleanMobile || !pwd || !confirmPwd) {
      return { ok: false, error: 'All mandatory fields are required.' };
    }
    if (!isValidEmail(cleanEmail)) {
      return { ok: false, error: 'Please enter a valid e-mail address.' };
    }
    if (!isValidMobile(cleanMobile)) {
      return { ok: false, error: 'Please enter a valid 10-digit mobile number.' };
    }
    if (pwd.length < 6) {
      return { ok: false, error: 'Password must be at least 6 characters long.' };
    }
    if (pwd !== confirmPwd) {
      return { ok: false, error: 'Password and confirm password do not match.' };
    }

    const data = this.db.read();
    const exists = data.users.some((u) => u.email.toLowerCase() === cleanEmail);
    if (exists) {
      return { ok: false, error: 'E-mail already registered.' };
    }

    const passwordHash = await hashPassword(pwd);
    const newUser = {
      id: generateId('usr'),
      full_name: cleanName,
      email: cleanEmail,
      mobile: cleanMobile,
      password_hash: passwordHash,
      created_at: this.db.now(),
    };

    this.db.transaction((draft) => {
      draft.users.push(newUser);
    });
    this.db.logger.info('Auth', `Customer registered: ${cleanEmail}`);

    const { password_hash: _, ...safeUser } = newUser;
    return { ok: true, message: 'Registration successful', user: safeUser };
  }

  /**
   * Logs in a customer using email and password (SRS 3.2.1).
   * @param {{email: string, password: string}} input
   * @returns {Promise<{ok: boolean, error?: string, user?: object}>}
   */
  async loginCustomer({ email, password }) {
    const cleanEmail = String(email || '').trim().toLowerCase();
    const pwd = String(password || '');
    if (!cleanEmail || !pwd) {
      return { ok: false, error: 'Invalid e-mail or password.' };
    }

    const data = this.db.read();
    const user = data.users.find((u) => u.email.toLowerCase() === cleanEmail);
    if (!user) {
      return { ok: false, error: 'Invalid e-mail or password.' };
    }

    const valid = await verifyPassword(pwd, user.password_hash);
    if (!valid) {
      return { ok: false, error: 'Invalid e-mail or password.' };
    }

    const now = this.db.now();
    const existing = this._readSession() || {};
    const { password_hash: _, ...safeUser } = user;

    this._writeSession({
      ...existing,
      customer: {
        userId: user.id,
        full_name: user.full_name,
        email: user.email,
        mobile: user.mobile,
        lastActivityAt: now,
      },
    });
    this.db.logger.info('Auth', `Customer logged in: ${user.email}`);
    return { ok: true, user: safeUser };
  }

  /**
   * Logs in an administrator / counter staff member (SRS 3.2.11).
   * @param {{username: string, password: string}} input
   * @returns {Promise<{ok: boolean, error?: string, admin?: object}>}
   */
  async loginAdmin({ username, password }) {
    const cleanUsername = String(username || '').trim().toLowerCase();
    const pwd = String(password || '');
    if (!cleanUsername || !pwd) {
      return { ok: false, error: 'Invalid user name or password.' };
    }

    const data = this.db.read();
    const admin = data.admins.find((a) => a.username.toLowerCase() === cleanUsername);
    if (!admin) {
      return { ok: false, error: 'Invalid user name or password.' };
    }

    const valid = await verifyPassword(pwd, admin.password_hash);
    if (!valid) {
      return { ok: false, error: 'Invalid user name or password.' };
    }

    const now = this.db.now();
    const existing = this._readSession() || {};
    const { password_hash: _, ...safeAdmin } = admin;

    this._writeSession({
      ...existing,
      admin: {
        adminId: admin.id,
        username: admin.username,
        full_name: admin.full_name,
        role: admin.role,
        lastActivityAt: now,
      },
    });
    this.db.logger.info('AdminAuth', `Administrator logged in: ${admin.username}`);
    return { ok: true, admin: safeAdmin };
  }

  /**
   * Checks current customer session and enforces 30-min inactivity expiry.
   * @param {boolean} [touch] Whether to refresh lastActivityAt on active request
   * @returns {{user: object|null, expired: boolean, message?: string}}
   */
  getCustomerSession(touch = true) {
    const session = this._readSession();
    if (!session || !session.customer) {
      return { user: null, expired: false };
    }
    const now = this.db.now();
    if (now - session.customer.lastActivityAt > SESSION_TIMEOUT_MS) {
      const next = { ...session };
      delete next.customer;
      this._writeSession(Object.keys(next).length ? next : null);
      this.db.logger.warn('Auth', 'Customer session expired after 30 minutes of inactivity.');
      return { user: null, expired: true, message: 'Session expired, please log in again.' };
    }
    if (touch) {
      session.customer.lastActivityAt = now;
      this._writeSession(session);
    }
    return { user: session.customer, expired: false };
  }

  /**
   * Checks current admin session and enforces 30-min inactivity expiry.
   * @param {boolean} [touch]
   * @returns {{admin: object|null, expired: boolean, message?: string}}
   */
  getAdminSession(touch = true) {
    const session = this._readSession();
    if (!session || !session.admin) {
      return { admin: null, expired: false };
    }
    const now = this.db.now();
    if (now - session.admin.lastActivityAt > SESSION_TIMEOUT_MS) {
      const next = { ...session };
      delete next.admin;
      this._writeSession(Object.keys(next).length ? next : null);
      this.db.logger.warn('AdminAuth', 'Administrator session expired after inactivity.');
      return { admin: null, expired: true, message: 'Session expired, please log in again.' };
    }
    if (touch) {
      session.admin.lastActivityAt = now;
      this._writeSession(session);
    }
    return { admin: session.admin, expired: false };
  }

  logoutCustomer() {
    const session = this._readSession();
    if (!session) return;
    delete session.customer;
    this._writeSession(Object.keys(session).length ? session : null);
  }

  logoutAdmin() {
    const session = this._readSession();
    if (!session) return;
    delete session.admin;
    this._writeSession(Object.keys(session).length ? session : null);
  }

  /**
   * Updates last activity timestamps for active sessions (called on UI interaction).
   */
  touchActivity() {
    const session = this._readSession();
    if (!session) return;
    const now = this.db.now();
    let changed = false;
    if (session.customer && now - session.customer.lastActivityAt <= SESSION_TIMEOUT_MS) {
      session.customer.lastActivityAt = now;
      changed = true;
    }
    if (session.admin && now - session.admin.lastActivityAt <= SESSION_TIMEOUT_MS) {
      session.admin.lastActivityAt = now;
      changed = true;
    }
    if (changed) {
      this._writeSession(session);
    }
  }
}
