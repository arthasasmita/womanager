/**
 * WIB (Waktu Indonesia Barat - UTC+7 / Asia/Jakarta) Date & Time Utilities
 */

/**
 * Returns today's date string formatted as YYYY-MM-DD in WIB (Asia/Jakarta, UTC+7)
 */
export function getTodayWIB(): string {
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    });
    return formatter.format(new Date());
  } catch {
    // Fallback if Intl fails
    const now = new Date();
    const utc = now.getTime() + (now.getTimezoneOffset() * 60000);
    const wibDate = new Date(utc + (3600000 * 7));
    return wibDate.toISOString().split('T')[0];
  }
}

/**
 * Returns current Date object shifted to WIB
 */
export function getNowWIB(): Date {
  const now = new Date();
  const utc = now.getTime() + (now.getTimezoneOffset() * 60000);
  return new Date(utc + (3600000 * 7));
}

/**
 * Returns current ISO string in WIB representation
 */
export function getNowIsoWIB(): string {
  return getNowWIB().toISOString();
}

/**
 * Formats a date string (YYYY-MM-DD or ISO timestamp) to Indonesian full date in WIB
 * Example: "Rabu, 19 Agustus 2026"
 */
export function formatIndonesianDateWIB(
  dateInput: string | Date | number | undefined | null,
  options?: { includeTime?: boolean; includeDay?: boolean }
): string {
  if (!dateInput) return '-';

  try {
    let d: Date;
    if (typeof dateInput === 'string' && dateInput.length === 10 && dateInput.includes('-')) {
      // YYYY-MM-DD format, anchor at noon UTC to prevent timezone boundary jumping
      d = new Date(`${dateInput}T12:00:00+07:00`);
    } else {
      d = new Date(dateInput);
    }

    if (isNaN(d.getTime())) return String(dateInput);

    const intlOptions: Intl.DateTimeFormatOptions = {
      timeZone: 'Asia/Jakarta',
      weekday: options?.includeDay !== false ? 'long' : undefined,
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    };

    if (options?.includeTime) {
      intlOptions.hour = '2-digit';
      intlOptions.minute = '2-digit';
      intlOptions.hour12 = false;
    }

    const formatted = new Intl.DateTimeFormat('id-ID', intlOptions).format(d);
    return options?.includeTime ? `${formatted} WIB` : formatted;
  } catch (err) {
    console.warn('Error formatting Indonesian date WIB:', err);
    return String(dateInput);
  }
}

/**
 * Formats time in WIB (e.g. "14:30 WIB")
 */
export function formatTimeWIB(dateInput?: string | Date | number): string {
  try {
    const d = dateInput ? new Date(dateInput) : new Date();
    if (isNaN(d.getTime())) return '-';
    
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).format(d) + ' WIB';
  } catch {
    return '-';
  }
}

/**
 * Safely adds or subtracts days from a YYYY-MM-DD string without timezone drift
 */
export function shiftDateString(dateStr: string, days: number): string {
  try {
    const parts = dateStr.split('-').map(Number);
    if (parts.length !== 3 || parts.some(isNaN)) return dateStr;
    const [y, m, d] = parts;
    const dateObj = new Date(Date.UTC(y, m - 1, d));
    dateObj.setUTCDate(dateObj.getUTCDate() + days);
    const newYear = dateObj.getUTCFullYear();
    const newMonth = String(dateObj.getUTCMonth() + 1).padStart(2, '0');
    const newDay = String(dateObj.getUTCDate()).padStart(2, '0');
    return `${newYear}-${newMonth}-${newDay}`;
  } catch {
    return dateStr;
  }
}

/**
 * Returns the start (Monday) and end (Sunday) of the week for a given YYYY-MM-DD in WIB
 */
export function getWeekRangeWIB(dateStr: string): { start: string; end: string; label: string; weekKey: string } {
  try {
    const parts = dateStr.split('-').map(Number);
    const [y, m, d] = parts;
    const dateObj = new Date(Date.UTC(y, m - 1, d));
    const day = dateObj.getUTCDay(); // 0 is Sunday, 1 is Monday
    const diffToMonday = day === 0 ? -6 : 1 - day;
    
    const mondayObj = new Date(dateObj);
    mondayObj.setUTCDate(dateObj.getUTCDate() + diffToMonday);
    
    const sundayObj = new Date(mondayObj);
    sundayObj.setUTCDate(mondayObj.getUTCDate() + 6);

    const startStr = `${mondayObj.getUTCFullYear()}-${String(mondayObj.getUTCMonth() + 1).padStart(2, '0')}-${String(mondayObj.getUTCDate()).padStart(2, '0')}`;
    const endStr = `${sundayObj.getUTCFullYear()}-${String(sundayObj.getUTCMonth() + 1).padStart(2, '0')}-${String(sundayObj.getUTCDate()).padStart(2, '0')}`;
    
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agt', 'Sep', 'Okt', 'Nov', 'Des'];
    const startFormatted = `${mondayObj.getUTCDate()} ${months[mondayObj.getUTCMonth()]}`;
    const endFormatted = `${sundayObj.getUTCDate()} ${months[sundayObj.getUTCMonth()]} ${sundayObj.getUTCFullYear()}`;
    const label = `${startFormatted} - ${endFormatted}`;

    return {
      start: startStr,
      end: endStr,
      label,
      weekKey: `week_${startStr}`
    };
  } catch {
    return { start: dateStr, end: dateStr, label: dateStr, weekKey: `week_${dateStr}` };
  }
}

/**
 * Returns formatted month and year in Indonesian (e.g., "Agustus 2026")
 */
export function formatIndonesianMonthWIB(dateStr: string): string {
  try {
    const parts = dateStr.split('-').map(Number);
    const [y, m] = parts;
    const months = [
      'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
      'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
    ];
    return `${months[m - 1]} ${y}`;
  } catch {
    return dateStr;
  }
}

/**
 * Safely adds or subtracts months from a YYYY-MM-DD string
 */
export function shiftMonthString(dateStr: string, monthsToAdd: number): string {
  try {
    const parts = dateStr.split('-').map(Number);
    const [y, m, d] = parts;
    const dateObj = new Date(Date.UTC(y, m - 1 + monthsToAdd, Math.min(d, 28)));
    const newYear = dateObj.getUTCFullYear();
    const newMonth = String(dateObj.getUTCMonth() + 1).padStart(2, '0');
    return `${newYear}-${newMonth}-01`;
  } catch {
    return dateStr;
  }
}

