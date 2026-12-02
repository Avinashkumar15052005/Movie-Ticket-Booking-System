/**
 * Movie Search, Browse, and Theatre/Show Timings Service (SRS 3.2.2, 3.2.3).
 */

import { parseShowTimestamp, toISTDateString } from '../utils/validators.js';

export class MovieService {
  /**
   * @param {import('../models/storage.js').Database} db
   */
  constructor(db) {
    this.db = db;
  }

  /**
   * Lists distinct active languages and genres for filter dropdowns.
   * @returns {{languages: string[], genres: string[]}}
   */
  getFilterOptions() {
    const data = this.db.read();
    const activeMovies = data.movies.filter((m) => m.status === 'Active');
    const languages = [...new Set(activeMovies.map((m) => m.language))].sort();
    const genres = [...new Set(activeMovies.map((m) => m.genre))].sort();
    return { languages, genres };
  }

  /**
   * Searches and filters active movies by name, language, and genre (SRS 3.2.2).
   * Accessible without login.
   * @param {{query?: string, language?: string, genre?: string}} [filters]
   * @returns {Array<object>}
   */
  searchMovies({ query = '', language = '', genre = '' } = {}) {
    const data = this.db.read();
    const q = String(query || '').trim().toLowerCase();
    const lang = String(language || '').trim().toLowerCase();
    const gen = String(genre || '').trim().toLowerCase();

    return data.movies.filter((m) => {
      if (m.status !== 'Active') return false;
      if (q && !m.title.toLowerCase().includes(q) && !m.description.toLowerCase().includes(q)) {
        return false;
      }
      if (lang && m.language.toLowerCase() !== lang) return false;
      if (gen && m.genre.toLowerCase() !== gen) return false;
      return true;
    });
  }

  /**
   * Fetches a single movie by ID.
   * @param {string} movieId
   * @returns {object|null}
   */
  getMovieById(movieId) {
    const data = this.db.read();
    return data.movies.find((m) => m.id === movieId) || null;
  }

  /**
   * Lists all theatres.
   * @returns {Array<object>}
   */
  getTheatres() {
    return this.db.read().theatres;
  }

  /**
   * Computes remaining available seats for a specific show.
   * Excludes Confirmed, active Pending bookings, and active seat holds.
   * @param {object} data
   * @param {string} showId
   * @param {string} screenId
   * @returns {{totalSeats: number, unavailableCount: number, availableSeats: number}}
   */
  getSeatAvailability(data, showId, screenId) {
    const totalSeats = data.seats.filter((s) => s.screen_id === screenId).length;
    const activeBookingIds = new Set(
      data.bookings
        .filter((b) => b.show_id === showId && (b.status === 'Confirmed' || b.status === 'Pending'))
        .map((b) => b.id)
    );
    const bookedSeatIds = new Set(
      data.booking_seats.filter((bs) => activeBookingIds.has(bs.booking_id)).map((bs) => bs.seat_id)
    );
    const now = this.db.now();
    const heldSeatIds = new Set(
      data.seat_holds
        .filter((h) => h.show_id === showId && h.expires_at > now)
        .map((h) => h.seat_id)
    );
    const unavailable = new Set([...bookedSeatIds, ...heldSeatIds]);
    return {
      totalSeats,
      unavailableCount: unavailable.size,
      availableSeats: Math.max(0, totalSeats - unavailable.size),
    };
  }

  /**
   * Retrieves theatre-wise show timings for a movie on a date (SRS 3.2.3).
   * Hides shows that have already started.
   * @param {{movieId: string, showDate?: string, theatreId?: string}} params
   * @returns {{movie: object|null, showDate: string, theatreGroups: Array<object>}}
   */
  getMovieShows({ movieId, showDate, theatreId = '' }) {
    const data = this.db.read();
    const movie = data.movies.find((m) => m.id === movieId) || null;
    const targetDate = showDate || toISTDateString(this.db.now());
    const now = this.db.now();

    if (!movie) {
      return { movie: null, showDate: targetDate, theatreGroups: [] };
    }

    const screenMap = new Map(data.screens.map((s) => [s.id, s]));
    const theatreMap = new Map(data.theatres.map((t) => [t.id, t]));

    const matchingShows = data.shows
      .filter((sh) => {
        if (sh.movie_id !== movieId || sh.status !== 'Active') return false;
        if (sh.show_date !== targetDate) return false;
        const startTs = parseShowTimestamp(sh.show_date, sh.show_time);
        // Hide shows that have already started (SRS 3.2.3)
        if (startTs <= now) return false;
        const screen = screenMap.get(sh.screen_id);
        if (!screen) return false;
        if (theatreId && screen.theatre_id !== theatreId) return false;
        return true;
      })
      .sort((a, b) => a.show_time.localeCompare(b.show_time));

    const groupsMap = new Map();
    for (const sh of matchingShows) {
      const screen = screenMap.get(sh.screen_id);
      const theatre = theatreMap.get(screen.theatre_id);
      if (!theatre) continue;

      const availability = this.getSeatAvailability(data, sh.id, screen.id);
      if (!groupsMap.has(theatre.id)) {
        groupsMap.set(theatre.id, {
          theatre,
          shows: [],
        });
      }
      groupsMap.get(theatre.id).shows.push({
        ...sh,
        screenName: screen.name,
        totalSeats: availability.totalSeats,
        availableSeats: availability.availableSeats,
        soldOut: availability.availableSeats === 0,
      });
    }

    return {
      movie,
      showDate: targetDate,
      theatreGroups: Array.from(groupsMap.values()),
    };
  }
}
