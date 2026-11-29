function utcDate(year, month = 1, day = 1, hour = 0, minute = 0, second = 0) {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  date.setUTCHours(hour, minute, second, 0);
  return date;
}

function dateParts(value) {
  if (typeof value !== 'string') return null;
  const yearOnly = /^(?:(\d{1,5})\s*(BCE|BC|CE|AD)|(BCE|BC|CE|AD)\s*(\d{1,5}))$/i.exec(value.trim());
  if (yearOnly) {
    const year = Number(yearOnly[1] || yearOnly[4]);
    if (!year) return null;
    const era = (yearOnly[2] || yearOnly[3]).toUpperCase();
    const astronomicalYear = era === 'BC' || era === 'BCE' ? 1 - year : year;
    return { year: astronomicalYear, month: 1, day: 1, hour: 0, minute: 0, second: 0,
      fraction: '', zone: null, yearOnly: true, timestamp: utcDate(astronomicalYear).getTime() };
  }
  const match = /^(-?\d{4,6})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?(Z|[+-]\d{2}:\d{2})$/.exec(value);
  if (!match) return null;
  const [, yearText, monthText, dayText, hourText, minuteText, secondText, fraction = '', zone] = match;
  const year = Number(yearText), month = Number(monthText), day = Number(dayText);
  const hour = Number(hourText), minute = Number(minuteText), second = Number(secondText);
  if (Math.abs(year) > 99999 || (yearText.startsWith('-') && year === 0)) return null;
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (month < 1 || month > 12 || day < 1 || day > days[month - 1] ||
      hour > 23 || minute > 59 || second > 59) return null;
  const zoneHour = zone === 'Z' ? 0 : Number(zone.slice(1, 3));
  const zoneMinute = zone === 'Z' ? 0 : Number(zone.slice(4, 6));
  if (zoneHour > 14 || zoneMinute > 59 || (zoneHour === 14 && zoneMinute !== 0)) return null;
  const offset = (zoneHour * 60 + zoneMinute) * (zone.startsWith('-') ? -1 : 1);
  const milliseconds = Number((fraction + '000').slice(0, 3));
  const timestamp = utcDate(year, month, day, hour, minute, second).getTime() - offset * 60000 + milliseconds;
  return { year, month, day, hour, minute, second, fraction, zone, yearOnly: false, timestamp };
}

export function parseNavDate(value) {
  return dateParts(value)?.timestamp ?? null;
}

export function formatNavDate(value, language = 'en') {
  const parts = dateParts(value);
  if (!parts) return value;
  const date = utcDate(parts.year, parts.month, parts.day, parts.hour, parts.minute, parts.second);
  const hasFraction = /[1-9]/.test(parts.fraction);
  const options = { timeZone: 'UTC', calendar: 'gregory', year: 'numeric' };
  if (parts.year <= 0 || parts.yearOnly) options.era = 'short';
  if (!parts.yearOnly) Object.assign(options, { month: 'short', day: 'numeric' });
  let dateFormat;
  let timeFormat;
  try {
    dateFormat = new Intl.DateTimeFormat(language, options);
    timeFormat = new Intl.DateTimeFormat(language, {
      timeZone: 'UTC', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
      ...(parts.second || hasFraction ? { second: '2-digit' } : {}),
    });
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    return formatNavDate(value, 'en');
  }
  if (parts.yearOnly) return dateFormat.format(date);
  const time = timeFormat.formatToParts(date).map((part) =>
    part.type === 'second' && hasFraction ? `${part.value}.${parts.fraction}` : part.value).join('');
  return `${dateFormat.format(date)}, ${time} ${parts.zone === 'Z' ? 'UTC' : `UTC${parts.zone}`}`;
}

export function parseTimelineItems(items) {
  return items.map((item, index) => ({ index, label: item.label, navDate: item.navDate,
    timestamp: parseNavDate(item.navDate) }))
    .filter((entry) => entry.timestamp !== null)
    .sort((a, b) => {
      const timeDifference = a.timestamp - b.timestamp;
      if (timeDifference) return timeDifference;
      const fractionA = /\.(\d+)/.exec(a.navDate)?.[1] || '';
      const fractionB = /\.(\d+)/.exec(b.navDate)?.[1] || '';
      const length = Math.max(fractionA.length, fractionB.length);
      const aPadded = fractionA.padEnd(length, '0');
      const bPadded = fractionB.padEnd(length, '0');
      return (aPadded < bPadded ? -1 : aPadded > bPadded ? 1 : 0) || a.index - b.index;
    });
}
