/**
 * Database persistence & transaction layer backed by localStorage (or memory in tests).
 * Automatically cleans up expired 10-minute seat holds and expired 60-min counter bookings.
 */

import { createSeedDatabase, SCHEMA_VERSION } from './schema.js';
import { parseShowTimestamp } from '../utils/validators.js';
import { Logger } from '../utils/logger.js';

export const DB_STORAGE_KEY = 'mtbs_database_v1';
export const COUNTER_CUTOFF_MS = 60 * 60 * 1000; // 60 minutes before show (SRS 3.2.7)
export const SEAT_HOLD_DURATION_MS = 10 * 60 * 1000; // 10 minutes (SRS 3.2.4)

export class MemoryStorage {
  constructor() {
    this.map = new Map();
  }
  getItem(key) {
    return this.map.has(key) ? this.map.get(key) : null;
  }
  setItem(key, value) {
    this.map.set(key, String(value));
  }
  removeItem(key) {
    this.map.delete(key);
  }
}

export class Database {
  /**
   * @param {Storage|MemoryStorage} [storage]
   * @param {() => number} [nowFn]
   */
  constructor(storage = null, nowFn = () => Date.now()) {
    this.storage = storage || (typeof localStorage !== 'undefined' ? localStorage : new MemoryStorage());
    this.now = nowFn;
    this.logger = new Logger(this.storage);
    this._cache = null;
  }

  /**
   * Initializes the DB with seed data if empty or outdated.
   * @returns {Promise<object>}
   */
  async init() {
    const raw = this.storage.getItem(DB_STORAGE_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.version === SCHEMA_VERSION) {
          this._cache = parsed;
          this.sweepExpirations();
          return this._cache;
        }
      } catch (err) {
        this.logger.error('Database', 'Corrupt database JSON; re-seeding.', err);
      }
    }
    this._cache = await createSeedDatabase(this.now());
    this.save(this._cache);
    this.logger.info('Database', 'Initialized movie_ticket_booking seed database.');
    return this._cache;
  }

  /**
   * Resets all tables to initial demo data.
   * @returns {Promise<object>}
   */
  async resetDemoData() {
    this._cache = await createSeedDatabase(this.now());
    this.save(this._cache);
    this.logger.info('Database', 'Database reset to default demo state.');
    return this._cache;
  }

  /**
   * Returns a live reference after sweeping expired holds & expired counter bookings.
   * @returns {object}
   */
  read() {
    if (!this._cache) {
      const raw = this.storage.getItem(DB_STORAGE_KEY);
      if (!raw) {
        throw new Error('Database not initialized. Call db.init() first.');
      }
      this._cache = JSON.parse(raw);
    }
    this.sweepExpirations();
    return this._cache;
  }

  /**
   * Persists the database state to storage.
   * @param {object} data
   */
  save(data) {
    this._cache = data;
    this.storage.setItem(DB_STORAGE_KEY, JSON.stringify(data));
  }

  /**
   * Executes a transactional mutation; rolls back in-memory state if callback throws.
   * Mirrors database transaction guarantees in SRS 3.2.5 & 3.3.6.
   * @template T
   * @param {(db: object) => T} fn
   * @returns {T}
   */
  transaction(fn) {
    const current = this.read();
    const snapshot = JSON.parse(JSON.stringify(current));
    try {
      const result = fn(snapshot);
      this.save(snapshot);
      return result;
    } catch (err) {
      this.logger.error('Transaction', err.message || 'Transaction rolled back');
      throw err;
    }
  }

  /**
   * Releases expired 10-min seat holds and auto-cancels unpaid counter bookings
   * past 60 minutes before show start (SRS 3.2.4, 3.2.5, 3.2.7).
   */
  sweepExpirations() {
    if (!this._cache) return;
    const now = this.now();
    let changed = false;

    const validHolds = (this._cache.seat_holds || []).filter((h) => h.expires_at > now);
    if (validHolds.length !== (this._cache.seat_holds || []).length) {
      this._cache.seat_holds = validHolds;
      changed = true;
    }

    const showMap = new Map((this._cache.shows || []).map((s) => [s.id, s]));
    for (const booking of this._cache.bookings || []) {
      if (booking.status !== 'Pending') continue;

      if (booking.payment_method === 'CASH_COUNTER') {
        const show = showMap.get(booking.show_id);
        const deadline =
          booking.counter_deadline_at ||
          (show ? parseShowTimestamp(show.show_date, show.show_time) - COUNTER_CUTOFF_MS : 0);
        if (deadline && now >= deadline) {
          booking.status = 'Cancelled';
          booking.updated_at = now;
          for (const p of this._cache.payments || []) {
            if (p.booking_id === booking.id && p.status === 'Pending') {
              p.status = 'Failed';
              p.details_summary = 'Counter payment deadline (60 mins before show) expired';
              p.updated_at = now;
            }
          }
          this.logger.warn('ExpirySweep', `Counter booking ${booking.booking_ref} auto-cancelled (past 60-min cutoff).`);
          changed = true;
        }
      } else if (booking.hold_expires_at && now >= booking.hold_expires_at) {
        booking.status = 'Cancelled';
        booking.updated_at = now;
        for (const p of this._cache.payments || []) {
          if (p.booking_id === booking.id && p.status === 'Pending') {
            p.status = 'Failed';
            p.details_summary = 'Booking seat hold expired';
            p.updated_at = now;
          }
        }
        this.logger.warn('ExpirySweep', `Pending online booking ${booking.booking_ref} cancelled after seat hold expiry.`);
        changed = true;
      }
    }

    if (changed) {
      this.save(this._cache);
    }
  }
}
