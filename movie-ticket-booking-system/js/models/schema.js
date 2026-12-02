/**
 * Initial database schema and seed data mirroring the 11 SRS tables:
 * users, movies, theatres, screens, shows, seats, bookings,
 * booking_seats, payments, coupons, admins (+ seat_holds & emails).
 */

import { hashPassword } from '../utils/crypto.js';
import { addDays, toISTDateString } from '../utils/validators.js';

export const SCHEMA_VERSION = 1;

/**
 * Generates seat records for a screen from row/col dimensions.
 * @param {string} screenId
 * @param {number} rows
 * @param {number} cols
 * @returns {Array<object>}
 */
export function buildScreenSeats(screenId, rows, cols) {
  const seats = [];
  for (let r = 0; r < rows; r++) {
    const rowLabel = String.fromCharCode(65 + r);
    const isReclinerRow = r >= rows - 1 && rows >= 5;
    for (let c = 1; c <= cols; c++) {
      seats.push({
        id: `${screenId}_${rowLabel}${c}`,
        screen_id: screenId,
        row_label: rowLabel,
        seat_number: c,
        seat_code: `${rowLabel}${c}`,
        category: isReclinerRow ? 'Executive' : 'Classic',
        price_offset: isReclinerRow ? 40 : 0,
      });
    }
  }
  return seats;
}

/**
 * Creates the initial seeded database state with realistic Indian cinema data.
 * @param {number} [nowMs]
 * @returns {Promise<object>}
 */
export async function createSeedDatabase(nowMs = Date.now()) {
  const today = toISTDateString(nowMs);
  const tomorrow = addDays(today, 1);
  const dayAfter = addDays(today, 2);

  const demoUserHash = await hashPassword('demo123');
  const secondUserHash = await hashPassword('movie123');
  const adminHash = await hashPassword('admin123');

  const users = [
    {
      id: 'usr_demo_1',
      full_name: 'Avinash Kumar',
      email: 'customer@mtbs.in',
      mobile: '9876543210',
      password_hash: demoUserHash,
      created_at: nowMs - 86400000 * 5,
    },
    {
      id: 'usr_demo_2',
      full_name: 'Riya Chatterjee',
      email: 'riya@mtbs.in',
      mobile: '9830011223',
      password_hash: secondUserHash,
      created_at: nowMs - 86400000 * 3,
    },
  ];

  const admins = [
    {
      id: 'adm_1',
      username: 'admin',
      full_name: 'Theatre Administrator',
      role: 'Administrator',
      password_hash: adminHash,
      created_at: nowMs - 86400000 * 10,
    },
    {
      id: 'adm_2',
      username: 'counter',
      full_name: 'Counter Staff — Salt Lake',
      role: 'Counter Staff',
      password_hash: adminHash,
      created_at: nowMs - 86400000 * 10,
    },
  ];

  const movies = [
    {
      id: 'mov_1',
      title: 'Dhurandhar: The Salt Lake Files',
      language: 'Hindi',
      genre: 'Action Thriller',
      duration_minutes: 148,
      certificate: 'UA',
      rating: '8.7',
      description:
        'An undercover intelligence officer uncovers a high-stakes financial syndicate operating across eastern India, racing against time to stop a nationwide cyber-heist.',
      poster_gradient: 'linear-gradient(135deg, #1e293b 0%, #991b1b 55%, #f59e0b 100%)',
      status: 'Active',
      created_at: nowMs - 86400000 * 7,
    },
    {
      id: 'mov_2',
      title: 'Sonar Kella Returns',
      language: 'Bengali',
      genre: 'Mystery Adventure',
      duration_minutes: 132,
      certificate: 'U',
      rating: '8.9',
      description:
        'A young prodigy in Kolkata starts sketching ancient desert fortresses from memory, prompting a veteran detective and his team on a thrilling trail across Rajasthan.',
      poster_gradient: 'linear-gradient(135deg, #0f172a 0%, #b45309 60%, #fde68a 100%)',
      status: 'Active',
      created_at: nowMs - 86400000 * 6,
    },
    {
      id: 'mov_3',
      title: 'Orbital Horizon',
      language: 'English',
      genre: 'Sci-Fi Drama',
      duration_minutes: 156,
      certificate: 'UA',
      rating: '8.5',
      description:
        'When a deep-space relay station loses contact with Earth during a solar storm, a small crew of engineers must improvise a daring orbital slingshot maneuver to survive.',
      poster_gradient: 'linear-gradient(135deg, #090d16 0%, #1d4ed8 55%, #06b6d4 100%)',
      status: 'Active',
      created_at: nowMs - 86400000 * 5,
    },
    {
      id: 'mov_4',
      title: 'Monsoon Melodies',
      language: 'Hindi',
      genre: 'Romantic Drama',
      duration_minutes: 126,
      certificate: 'U',
      rating: '8.2',
      description:
        'Two classical and indie musicians cross paths in a rain-soaked heritage bookstore in College Street and collaborate on an album that reshapes their lives.',
      poster_gradient: 'linear-gradient(135deg, #31102f 0%, #be185d 55%, #fb7185 100%)',
      status: 'Active',
      created_at: nowMs - 86400000 * 4,
    },
    {
      id: 'mov_5',
      title: 'Vikramaditya: Echoes of Empire',
      language: 'Tamil',
      genre: 'Historical Action',
      duration_minutes: 162,
      certificate: 'UA',
      rating: '8.8',
      description:
        'A grand historical epic chronicling naval expeditions, royal diplomacy, and an unforgettable battle for maritime sovereignty.',
      poster_gradient: 'linear-gradient(135deg, #14532d 0%, #0f766e 55%, #eab308 100%)',
      status: 'Active',
      created_at: nowMs - 86400000 * 3,
    },
    {
      id: 'mov_6',
      title: 'Campus Express 2026',
      language: 'English',
      genre: 'Comedy',
      duration_minutes: 118,
      certificate: 'U',
      rating: '7.9',
      description:
        'Four engineering students accidentally book tickets on the wrong cross-country express 24 hours before their final project viva, sparking chaotic road-trip detours.',
      poster_gradient: 'linear-gradient(135deg, #3b0764 0%, #7e22ce 55%, #ec4899 100%)',
      status: 'Active',
      created_at: nowMs - 86400000 * 2,
    },
  ];

  const theatres = [
    {
      id: 'tht_1',
      name: 'INOX City Centre Salt Lake',
      city: 'Kolkata',
      address: 'Sector I, Salt Lake City, Kolkata 700064',
      created_at: nowMs - 86400000 * 10,
    },
    {
      id: 'tht_2',
      name: 'PVR Mani Square',
      city: 'Kolkata',
      address: 'EM Bypass, Maniktala, Kolkata 700054',
      created_at: nowMs - 86400000 * 10,
    },
    {
      id: 'tht_3',
      name: 'Nandan Cinema Complex',
      city: 'Kolkata',
      address: 'AJC Bose Road, Maidan, Kolkata 700020',
      created_at: nowMs - 86400000 * 10,
    },
  ];

  const screens = [
    { id: 'scr_1', theatre_id: 'tht_1', name: 'Audi 1 (Laser Dolby)', rows: 6, cols: 10, aisle_after_col: 5, created_at: nowMs },
    { id: 'scr_2', theatre_id: 'tht_1', name: 'Audi 2 (Standard)', rows: 5, cols: 8, aisle_after_col: 4, created_at: nowMs },
    { id: 'scr_3', theatre_id: 'tht_2', name: 'IMAX Screen 1', rows: 7, cols: 10, aisle_after_col: 5, created_at: nowMs },
    { id: 'scr_4', theatre_id: 'tht_2', name: 'Screen 2 (Gold)', rows: 5, cols: 8, aisle_after_col: 4, created_at: nowMs },
    { id: 'scr_5', theatre_id: 'tht_3', name: 'Main Auditorium', rows: 6, cols: 10, aisle_after_col: 5, created_at: nowMs },
  ];

  const seats = screens.flatMap((scr) => buildScreenSeats(scr.id, scr.rows, scr.cols));

  const shows = [
    // Today's shows (spread across morning to late night so upcoming shows appear)
    { id: 'shw_1', movie_id: 'mov_1', screen_id: 'scr_1', show_date: today, show_time: '11:00', ticket_price: 220, status: 'Active', created_at: nowMs },
    { id: 'shw_2', movie_id: 'mov_1', screen_id: 'scr_1', show_date: today, show_time: '18:30', ticket_price: 260, status: 'Active', created_at: nowMs },
    { id: 'shw_3', movie_id: 'mov_1', screen_id: 'scr_1', show_date: today, show_time: '23:15', ticket_price: 240, status: 'Active', created_at: nowMs },
    { id: 'shw_4', movie_id: 'mov_1', screen_id: 'scr_3', show_date: today, show_time: '21:30', ticket_price: 320, status: 'Active', created_at: nowMs },

    { id: 'shw_5', movie_id: 'mov_2', screen_id: 'scr_5', show_date: today, show_time: '15:00', ticket_price: 160, status: 'Active', created_at: nowMs },
    { id: 'shw_6', movie_id: 'mov_2', screen_id: 'scr_5', show_date: today, show_time: '19:15', ticket_price: 180, status: 'Active', created_at: nowMs },
    { id: 'shw_7', movie_id: 'mov_2', screen_id: 'scr_2', show_date: today, show_time: '22:30', ticket_price: 200, status: 'Active', created_at: nowMs },

    { id: 'shw_8', movie_id: 'mov_3', screen_id: 'scr_3', show_date: today, show_time: '13:30', ticket_price: 340, status: 'Active', created_at: nowMs },
    { id: 'shw_9', movie_id: 'mov_3', screen_id: 'scr_3', show_date: today, show_time: '17:30', ticket_price: 360, status: 'Active', created_at: nowMs },
    { id: 'shw_10', movie_id: 'mov_3', screen_id: 'scr_1', show_date: today, show_time: '20:45', ticket_price: 280, status: 'Active', created_at: nowMs },

    { id: 'shw_11', movie_id: 'mov_4', screen_id: 'scr_4', show_date: today, show_time: '19:45', ticket_price: 250, status: 'Active', created_at: nowMs },
    { id: 'shw_12', movie_id: 'mov_5', screen_id: 'scr_2', show_date: today, show_time: '19:00', ticket_price: 220, status: 'Active', created_at: nowMs },
    { id: 'shw_13', movie_id: 'mov_6', screen_id: 'scr_4', show_date: today, show_time: '22:45', ticket_price: 210, status: 'Active', created_at: nowMs },

    // Tomorrow's shows (always available & eligible for 2h cancellation + 60m counter confirm)
    { id: 'shw_14', movie_id: 'mov_1', screen_id: 'scr_1', show_date: tomorrow, show_time: '10:30', ticket_price: 220, status: 'Active', created_at: nowMs },
    { id: 'shw_15', movie_id: 'mov_1', screen_id: 'scr_1', show_date: tomorrow, show_time: '18:00', ticket_price: 260, status: 'Active', created_at: nowMs },
    { id: 'shw_16', movie_id: 'mov_1', screen_id: 'scr_3', show_date: tomorrow, show_time: '21:00', ticket_price: 320, status: 'Active', created_at: nowMs },
    { id: 'shw_17', movie_id: 'mov_2', screen_id: 'scr_5', show_date: tomorrow, show_time: '14:30', ticket_price: 160, status: 'Active', created_at: nowMs },
    { id: 'shw_18', movie_id: 'mov_2', screen_id: 'scr_2', show_date: tomorrow, show_time: '19:00', ticket_price: 200, status: 'Active', created_at: nowMs },
    { id: 'shw_19', movie_id: 'mov_3', screen_id: 'scr_3', show_date: tomorrow, show_time: '13:00', ticket_price: 340, status: 'Active', created_at: nowMs },
    { id: 'shw_20', movie_id: 'mov_3', screen_id: 'scr_3', show_date: tomorrow, show_time: '17:00', ticket_price: 360, status: 'Active', created_at: nowMs },
    { id: 'shw_21', movie_id: 'mov_4', screen_id: 'scr_4', show_date: tomorrow, show_time: '16:15', ticket_price: 250, status: 'Active', created_at: nowMs },
    { id: 'shw_22', movie_id: 'mov_5', screen_id: 'scr_2', show_date: tomorrow, show_time: '12:00', ticket_price: 220, status: 'Active', created_at: nowMs },
    { id: 'shw_23', movie_id: 'mov_6', screen_id: 'scr_4', show_date: tomorrow, show_time: '20:15', ticket_price: 210, status: 'Active', created_at: nowMs },

    // Day after tomorrow
    { id: 'shw_24', movie_id: 'mov_1', screen_id: 'scr_1', show_date: dayAfter, show_time: '18:00', ticket_price: 260, status: 'Active', created_at: nowMs },
    { id: 'shw_25', movie_id: 'mov_2', screen_id: 'scr_5', show_date: dayAfter, show_time: '16:00', ticket_price: 180, status: 'Active', created_at: nowMs },
    { id: 'shw_26', movie_id: 'mov_3', screen_id: 'scr_3', show_date: dayAfter, show_time: '19:30', ticket_price: 360, status: 'Active', created_at: nowMs },
    { id: 'shw_27', movie_id: 'mov_4', screen_id: 'scr_4', show_date: dayAfter, show_time: '18:30', ticket_price: 250, status: 'Active', created_at: nowMs },
    { id: 'shw_28', movie_id: 'mov_5', screen_id: 'scr_2', show_date: dayAfter, show_time: '17:15', ticket_price: 220, status: 'Active', created_at: nowMs },
    { id: 'shw_29', movie_id: 'mov_6', screen_id: 'scr_4', show_date: dayAfter, show_time: '21:15', ticket_price: 210, status: 'Active', created_at: nowMs },
  ];

  const coupons = [
    {
      id: 'cpn_1',
      code: 'WELCOME50',
      discount_type: 'FLAT',
      discount_value: 50,
      min_amount: 150,
      valid_until: addDays(today, 30),
      is_active: true,
      description: 'Flat ₹50 off on bookings above ₹150',
    },
    {
      id: 'cpn_2',
      code: 'MOVIE20',
      discount_type: 'PERCENT',
      discount_value: 20,
      min_amount: 300,
      valid_until: addDays(today, 15),
      is_active: true,
      description: '20% off on bookings of ₹300 or more',
    },
    {
      id: 'cpn_3',
      code: 'STUDENT100',
      discount_type: 'FLAT',
      discount_value: 100,
      min_amount: 400,
      valid_until: addDays(today, 20),
      is_active: true,
      description: 'Flat ₹100 student discount on ₹400+',
    },
    {
      id: 'cpn_4',
      code: 'EXPIRED10',
      discount_type: 'PERCENT',
      discount_value: 10,
      min_amount: 0,
      valid_until: addDays(today, -2),
      is_active: true,
      description: 'Sample expired coupon for testing validation',
    },
  ];

  // Seed 2 realistic bookings on tomorrow's shows:
  // 1 confirmed online booking for demo customer + 1 pending counter booking for demo testing
  const bookings = [
    {
      id: 'bkg_seed_1',
      booking_ref: 'MTBS-2026-104281',
      user_id: 'usr_demo_1',
      show_id: 'shw_15',
      coupon_code: 'WELCOME50',
      subtotal_amount: 520,
      discount_amount: 50,
      final_amount: 470,
      status: 'Confirmed',
      payment_method: 'UPI',
      hold_expires_at: null,
      counter_deadline_at: null,
      created_at: nowMs - 3600000 * 3,
      updated_at: nowMs - 3600000 * 3,
    },
    {
      id: 'bkg_seed_2',
      booking_ref: 'MTBS-2026-209514',
      user_id: 'usr_demo_2',
      show_id: 'shw_15',
      coupon_code: null,
      subtotal_amount: 520,
      discount_amount: 0,
      final_amount: 520,
      status: 'Pending',
      payment_method: 'CASH_COUNTER',
      hold_expires_at: null,
      counter_deadline_at: Date.parse(`${tomorrow}T17:00:00+05:30`),
      created_at: nowMs - 3600000 * 1,
      updated_at: nowMs - 3600000 * 1,
    },
  ];

  const booking_seats = [
    { id: 'bs_seed_1', booking_id: 'bkg_seed_1', show_id: 'shw_15', seat_id: 'scr_1_C4', seat_code: 'C4', seat_price: 260 },
    { id: 'bs_seed_2', booking_id: 'bkg_seed_1', show_id: 'shw_15', seat_id: 'scr_1_C5', seat_code: 'C5', seat_price: 260 },
    { id: 'bs_seed_3', booking_id: 'bkg_seed_2', show_id: 'shw_15', seat_id: 'scr_1_D5', seat_code: 'D5', seat_price: 260 },
    { id: 'bs_seed_4', booking_id: 'bkg_seed_2', show_id: 'shw_15', seat_id: 'scr_1_D6', seat_code: 'D6', seat_price: 260 },
  ];

  const payments = [
    {
      id: 'pay_seed_1',
      booking_id: 'bkg_seed_1',
      transaction_ref: 'TXN-UPI-981142',
      method: 'UPI',
      amount: 470,
      status: 'Success',
      refund_amount: 0,
      details_summary: 'UPI ID: avinash@okaxis',
      created_at: nowMs - 3600000 * 3,
      updated_at: nowMs - 3600000 * 3,
    },
    {
      id: 'pay_seed_2',
      booking_id: 'bkg_seed_2',
      transaction_ref: 'CTR-209514',
      method: 'CASH_COUNTER',
      amount: 520,
      status: 'Pending',
      refund_amount: 0,
      details_summary: 'Cash at Theatre Counter',
      created_at: nowMs - 3600000 * 1,
      updated_at: nowMs - 3600000 * 1,
    },
  ];

  return {
    version: SCHEMA_VERSION,
    users,
    admins,
    movies,
    theatres,
    screens,
    seats,
    shows,
    bookings,
    booking_seats,
    payments,
    coupons,
    seat_holds: [],
    emails: [],
  };
}
