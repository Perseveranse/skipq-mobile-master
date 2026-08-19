/**
 * SkipQ SMS Utility — Arkesel API v2
 * Docs: https://developers.arkesel.com
 * Falls back to console.log when ARKESEL_API_KEY is not set (dev mode).
 */

const ARKESEL_API_KEY = process.env.ARKESEL_API_KEY ?? '';
const ARKESEL_BASE    = 'https://sms.arkesel.com/api/v2/sms/send';
const SENDER_ID       = 'SkipQ';

/** Normalise a Ghanaian phone number to international format (233XXXXXXXXX). */
function toIntlPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('233')) return digits;
  if (digits.startsWith('0'))   return '233' + digits.slice(1);
  return '233' + digits;
}

/**
 * Send an SMS to one recipient.
 * In dev (no API key), the message is printed to the console instead.
 */
export async function sendSms(phone: string, message: string): Promise<void> {
  const recipient = toIntlPhone(phone);

  if (!ARKESEL_API_KEY) {
    console.log(`[SMS → ${recipient}]: ${message}`);
    return;
  }

  try {
    const res = await fetch(ARKESEL_BASE, {
      method: 'POST',
      headers: {
        'api-key': ARKESEL_API_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        sender: SENDER_ID,
        message,
        recipients: [recipient],
      }),
    });

    const data = await res.json() as { status?: string; message?: string; sms_balance?: number };

    if (data.status === 'success') {
      console.log(`[SMS ✓] Sent to ${recipient} | Balance: ${data.sms_balance} SMS`);
    } else {
      console.warn(`[SMS ⚠] Arkesel error for ${recipient}:`, data.message);
    }
  } catch (err) {
    console.error(`[SMS ✗] Failed to send to ${recipient}:`, err);
  }
}

/** Build the booking confirmation SMS text. */
export function bookingConfirmationSms(opts: {
  passengerName: string;
  origin: string;
  destination: string;
  seatNumber: number;
  departureTime: string;
  bookingId: string;
  isGuest?: boolean;
  guestName?: string;
}): string {
  const who = opts.isGuest && opts.guestName ? `for ${opts.guestName}` : '';
  return (
    `SkipQ Booking Confirmed ${who}!\n` +
    `Route: ${opts.origin} -> ${opts.destination}\n` +
    `Seat: #${opts.seatNumber}\n` +
    `Departure: ${opts.departureTime}\n` +
    `Ref: ${opts.bookingId.slice(-8).toUpperCase()}\n` +
    `Show this ref at boarding. Safe travels!`
  );
}

/** Build the 2-hour departure reminder SMS text. */
export function departureReminderSms(opts: {
  origin: string;
  destination: string;
  seatNumber: number;
  departureTime: string;
}): string {
  return (
    `SkipQ Reminder!\n` +
    `Your bus departs in ~2 hours!\n` +
    `${opts.origin} -> ${opts.destination}\n` +
    `Time: ${opts.departureTime}\n` +
    `Seat: #${opts.seatNumber}\n` +
    `Please arrive at the station early.`
  );
}
