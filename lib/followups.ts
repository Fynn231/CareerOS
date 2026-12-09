// COS-FOLLOWUPS-001 domain helpers.

export type FollowUpValues = {
  date: string | null;
  completed: boolean;
};

export type FollowUpItem = {
  follow_up_date?: string | null;
  follow_up_completed?: boolean | null;
};

export type FollowUpBucket = "overdue" | "today" | "upcoming" | "done" | "unscheduled";

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const NEW_YORK_TIME_ZONE = "America/New_York";

const isLeapYear = (year: number): boolean =>
  year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);

const daysInMonth = (year: number, month: number): number => {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
};

export const isValidFollowUpDate = (value: unknown): boolean => {
  if (typeof value !== "string") return false;
  const match = DATE_PATTERN.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12 || day < 1) return false;
  return day <= daysInMonth(year, month);
};

export const newYorkDate = (now: Date): string => {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: NEW_YORK_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((candidate) => candidate.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
};

export const followUpBucket = (item: FollowUpItem, today: string): FollowUpBucket => {
  const date = item.follow_up_date;
  if (typeof date !== "string" || !isValidFollowUpDate(date)) return "unscheduled";
  if (item.follow_up_completed === true) return "done";
  if (date < today) return "overdue";
  if (date === today) return "today";
  return "upcoming";
};

const bucketRank: Record<FollowUpBucket, number> = {
  overdue: 0,
  today: 1,
  upcoming: 2,
  done: 3,
  unscheduled: 4,
};

export const buildFollowUpQueue = <T extends FollowUpItem>(items: T[], today: string): T[] =>
  items
    .map((item, index) => ({ item, index, bucket: followUpBucket(item, today) }))
    .sort((left, right) => {
      const rank = bucketRank[left.bucket] - bucketRank[right.bucket];
      if (rank !== 0) return rank;
      if (left.bucket === "overdue" || left.bucket === "upcoming") {
        const leftDate = left.item.follow_up_date ?? "";
        const rightDate = right.item.follow_up_date ?? "";
        if (leftDate !== rightDate) return leftDate < rightDate ? -1 : 1;
      }
      return left.index - right.index;
    })
    .map(({ item }) => item);

export const isMissingFollowUpColumnsError = (error: unknown): boolean => {
  if (!error || typeof error !== "object") return false;
  const { code, message } = error as { code?: unknown; message?: unknown };
  if (code !== "42703" && code !== "PGRST204") return false;
  if (typeof message !== "string") return false;
  // Match the missing column itself, not an incidental mention in another error.
  if (code === "42703") {
    return /\bcolumn\s+(?:"?applications"?\.)?"?(follow_up_date|follow_up_completed)"?\s+does not exist\b/i.test(message);
  }
  return /could not find the ['"](follow_up_date|follow_up_completed)['"] column\b.*\bschema cache\b/i.test(message);
};

export const validateFollowUpValues = ({ date, completed }: FollowUpValues): string | null => {
  if (date !== null && !isValidFollowUpDate(date)) {
    return "Follow-up date must be a real YYYY-MM-DD date.";
  }
  if (completed && date === null) {
    return "A completed follow-up requires a date.";
  }
  return null;
};
