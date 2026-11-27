const ukDateFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

const utcShortDateFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

const londonDateTimeFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/London",
});

export const formatUkDate = (date: Date): string => ukDateFormatter.format(date);

export const isoDate = (date: Date): string => date.toISOString().slice(0, 10);

export const parseUtcTimestamp = (value: string): Date | null => {
  const isoValue = value.includes("T") ? value : `${value.replace(" ", "T")}Z`;
  const date = new Date(isoValue);
  return Number.isNaN(date.getTime()) ? null : date;
};

export const formatWallDay = (value: string): string => {
  const date = parseUtcTimestamp(value);
  return date ? utcShortDateFormatter.format(date) : value;
};

export const formatWallTimestamp = (
  value: string,
): { dateTime: string | undefined; label: string } => {
  const date = parseUtcTimestamp(value);
  if (!date) return { dateTime: undefined, label: value };
  return {
    dateTime: date.toISOString(),
    label: londonDateTimeFormatter.format(date),
  };
};
