// Utility for calculating Indonesian working days (excluding Saturdays, Sundays, and Indonesian National Holidays)

export const INDONESIAN_HOLIDAYS_SET = new Set([
  // 2024
  '2024-01-01', '2024-02-08', '2024-02-09', '2024-02-10', '2024-03-11', '2024-03-29', '2024-03-31',
  '2024-04-10', '2024-04-11', '2024-05-01', '2024-05-09', '2024-05-23', '2024-06-01', '2024-06-17',
  '2024-07-07', '2024-08-17', '2024-09-16', '2024-12-25',
  // 2025
  '2025-01-01', '2025-01-27', '2025-01-29', '2025-03-29', '2025-03-31', '2025-04-01', '2025-04-18',
  '2025-04-20', '2025-05-01', '2025-05-12', '2025-05-29', '2025-06-01', '2025-06-07', '2025-06-27',
  '2025-08-17', '2025-09-05', '2025-12-25',
  // 2026
  '2026-01-01', '2026-01-16', '2026-02-17', '2026-03-19', '2026-03-20', '2026-03-21', '2026-04-03',
  '2026-04-05', '2026-05-01', '2026-05-14', '2026-05-31', '2026-06-01', '2026-05-27', '2026-06-16',
  '2026-08-17', '2026-08-25', '2026-12-25',
  // 2027
  '2027-01-01', '2027-02-06', '2027-03-09', '2027-03-10', '2027-03-26', '2027-05-01', '2027-05-06',
  '2027-05-20', '2027-06-01', '2027-06-06', '2027-08-17', '2027-09-14', '2027-12-25'
]);

/**
 * Checks if a specific date is a weekend (Saturday / Sunday) or a national holiday.
 */
export function isOffDay(date: Date): { isOff: boolean; reason?: 'WEEKEND' | 'HOLIDAY' } {
  const dayOfWeek = date.getDay(); // 0 = Sunday, 6 = Saturday
  if (dayOfWeek === 0 || dayOfWeek === 6) {
    return { isOff: true, reason: 'WEEKEND' };
  }

  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const dateKey = `${yyyy}-${mm}-${dd}`;

  if (INDONESIAN_HOLIDAYS_SET.has(dateKey)) {
    return { isOff: true, reason: 'HOLIDAY' };
  }

  return { isOff: false };
}

/**
 * Calculates the number of working days between startDate (or created date) and target deadline.
 * Off days (Saturdays, Sundays, and Indonesian public holidays) are not counted.
 */
export function calculateWorkingDaysEstimate(
  startDateInput?: string | Date | null,
  deadlineDateInput?: string | Date | null
): {
  workingDays: number;
  weekendDaysOff: number;
  holidaysOff: number;
  totalCalendarDays: number;
  formattedEstimate: string;
} {
  try {
    const start = startDateInput ? new Date(startDateInput) : new Date();
    const end = deadlineDateInput ? new Date(deadlineDateInput) : new Date(Date.now() + 3 * 24 * 3600 * 1000);

    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      return {
        workingDays: 1,
        weekendDaysOff: 0,
        holidaysOff: 0,
        totalCalendarDays: 1,
        formattedEstimate: '1 Hari Kerja'
      };
    }

    // Set to beginning of day to count full days
    const cursor = new Date(start.getFullYear(), start.getMonth(), start.getDate());
    const targetEnd = new Date(end.getFullYear(), end.getMonth(), end.getDate());

    if (targetEnd < cursor) {
      return {
        workingDays: 1,
        weekendDaysOff: 0,
        holidaysOff: 0,
        totalCalendarDays: 0,
        formattedEstimate: '1 Hari Kerja (Deadline Hari Ini / Mendesak)'
      };
    }

    let workingDays = 0;
    let weekendDaysOff = 0;
    let holidaysOff = 0;
    let totalCalendarDays = 0;

    // Iterate through dates from start to targetEnd
    const current = new Date(cursor);
    while (current <= targetEnd) {
      totalCalendarDays++;
      const offCheck = isOffDay(current);
      if (offCheck.isOff) {
        if (offCheck.reason === 'WEEKEND') {
          weekendDaysOff++;
        } else if (offCheck.reason === 'HOLIDAY') {
          holidaysOff++;
        }
      } else {
        workingDays++;
      }
      current.setDate(current.getDate() + 1);
    }

    // If working days ended up 0 (e.g. deadline falls on weekend/holiday), ensure at least 1 day
    if (workingDays <= 0) {
      workingDays = 1;
    }

    const estimateText = `${workingDays} Hari Kerja`;

    return {
      workingDays,
      weekendDaysOff,
      holidaysOff,
      totalCalendarDays,
      formattedEstimate: estimateText
    };
  } catch (err) {
    return {
      workingDays: 1,
      weekendDaysOff: 0,
      holidaysOff: 0,
      totalCalendarDays: 1,
      formattedEstimate: '1 Hari Kerja'
    };
  }
}
