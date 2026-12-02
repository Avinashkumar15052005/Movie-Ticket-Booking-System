/**
 * Application activity & error logger (SRS 3.3.7 Maintainability Requirement).
 * Persists structured log entries so administrators can inspect or export them.
 */

const LOG_STORAGE_KEY = 'mtbs_system_logs';
const MAX_LOGS = 200;

export class Logger {
  constructor(storage = null) {
    this.storage = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
  }

  /**
   * Reads all stored logs (newest first).
   * @returns {Array<{id: string, level: string, module: string, message: string, timestamp: string}>}
   */
  getAll() {
    if (!this.storage) return [];
    try {
      const raw = this.storage.getItem(LOG_STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  /**
   * Appends a log entry.
   * @param {'INFO'|'WARN'|'ERROR'} level
   * @param {string} module
   * @param {string} message
   * @param {unknown} [meta]
   */
  log(level, module, message, meta = null) {
    const entry = {
      id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      level,
      module,
      message,
      meta: meta ? String(meta) : null,
      timestamp: new Date().toISOString(),
    };
    if (!this.storage) return entry;
    try {
      const existing = this.getAll();
      const updated = [entry, ...existing].slice(0, MAX_LOGS);
      this.storage.setItem(LOG_STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // Ignore storage quota errors in logger
    }
    return entry;
  }

  info(module, message, meta = null) {
    return this.log('INFO', module, message, meta);
  }

  warn(module, message, meta = null) {
    return this.log('WARN', module, message, meta);
  }

  error(module, message, meta = null) {
    return this.log('ERROR', module, message, meta);
  }

  clear() {
    if (this.storage) {
      this.storage.removeItem(LOG_STORAGE_KEY);
    }
  }
}
