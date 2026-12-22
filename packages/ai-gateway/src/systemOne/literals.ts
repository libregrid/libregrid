import { refuse } from './helpers';

export interface Literal {
  kind: 'number' | 'text' | 'date';
  value: string | number;
  start: number;
  end: number;
  to?: string | number;
  equalityColumn?: string;
}

const months = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
];
const month = months.join('|');
const dates = new RegExp(
  `\\b(?:\\d{4}-\\d{2}-\\d{2}|(?:${month})\\s+\\d{1,2},?\\s+\\d{4}|today|yesterday|tomorrow)\\b`,
  'gi',
);

function dateValue(input: string, today?: string): string {
  const relative = ['yesterday', 'today', 'tomorrow'].indexOf(input.toLowerCase());
  if (relative >= 0) {
    if (!today) refuse('Use an explicit date such as 2026-04-12.');
    const date = new Date(today + 'T00:00:00Z');
    date.setUTCDate(date.getUTCDate() + relative - 1);
    return date.toISOString().slice(0, 10);
  }
  const [name, day, year] = input.toLowerCase().replace(',', '').split(/\s+/);
  const iso = day
    ? [year, String(months.indexOf(name!) + 1).padStart(2, '0'), day.padStart(2, '0')].join('-')
    : input;
  const date = new Date(iso + 'T00:00:00Z');
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== iso)
    refuse('Use a valid calendar date.');
  return iso;
}

/** Calendar arithmetic uses date-only UTC values after resolving the configured local day. */
export function calendar(timeZone: string): () => string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return () => {
    const values = Object.fromEntries(
      formatter.formatToParts().map((part) => [part.type, part.value]),
    );
    return `${values.year}-${values.month}-${values.day}`;
  };
}

/** Mask each recognized operand before looking for the next kind. Offsets stay
 * aligned with the original command, including digits inside quoted text. */
export function scan(command: string, today?: string, textColumns: readonly string[] = []) {
  const literals: Literal[] = [];
  let masked = command;
  function take(pattern: RegExp, kind: Literal['kind'], parse: (raw: string) => string | number) {
    masked = masked.replace(pattern, (raw: string, start: number) => {
      if (literals.length >= 8 || raw.length > 512) refuse();
      literals.push({ kind, start, end: start + raw.length, value: parse(raw) });
      return '#'.padEnd(raw.length);
    });
  }
  take(/"[^"\n]+"|“[^”\n]+”|(?<!\w)'[^'\n]+'(?!\w)/g, 'text', (raw) => raw.slice(1, -1));
  if (/["“”]|(?<!\w)'|'(?!\w)/.test(masked)) refuse('Close quotes around the text to filter.');
  // Bind equality values to a named text or set column before numbers and
  // dates are scanned. The quote mask keeps conjunctions inside quotes intact.
  for (const match of masked.matchAll(
    /\b(?:is(?: equal to)?|equals?|equal to)\s+|(?<![<>!=])=\s*/gi,
  )) {
    const prefix = masked.slice(0, match.index).trimEnd().toLowerCase();
    const columns = textColumns.filter((id) => {
      const name = id.toLowerCase();
      return prefix === name || prefix.endsWith(' ' + name) || prefix.endsWith('(' + name);
    });
    if (!columns.length) continue;
    if (columns.length !== 1) refuse();
    const start = match.index! + match[0].length;
    const quoted = literals.find((item) => item.start === start);
    if (quoted) {
      quoted.equalityColumn = columns[0]!;
      continue;
    }
    const value = masked
      .slice(start)
      .split(/\s+(?:and|or|then)\b|[,;)]/i, 1)[0]!
      .trimEnd();
    if (!value || /^(?:not|blank|empty|null|greater|less|above|below|between)\b/i.test(value))
      continue;
    if (literals.length >= 8 || value.length > 512 || value.includes('#')) refuse();
    literals.push({
      kind: 'text',
      start,
      end: start + value.length,
      value,
      equalityColumn: columns[0]!,
    });
    masked = masked.slice(0, start) + '#'.padEnd(value.length) + masked.slice(start + value.length);
  }
  take(dates, 'date', (raw) => dateValue(raw, today));
  // A single unquoted word is unambiguous after these operators. Quote phrases.
  take(
    /(?<=\b(?:contains?|starts with|ends with) )[\p{L}\p{N}_-]+(?=\s*(?:$|[),.]|(?:and|or)\b))/giu,
    'text',
    (raw) => raw,
  );
  if (
    new RegExp(`\\b(?:${month})\\s+\\d`, 'i').test(masked) ||
    /\d\s*(?:%|\/|:)|\d[-+]\d|\b\d+(?:\.\d+)?\s+(?:million|billion|thousand|percent)\b|[€£]/i.test(
      masked,
    )
  )
    refuse();
  if (/\d(?!px\b)[a-z]/i.test(masked)) refuse();
  take(/[-+]?\$?\d+(?:[.,]\d+)*/g, 'number', (raw) => {
    if (!/^[-+]?\$?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(raw)) refuse();
    const value = Number(raw.replace(/[$,]/g, ''));
    if (!Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER) refuse();
    return value;
  });
  if (/[\w.]#|#(?!px\b)\w|#\s*[-/+]?\s*#/i.test(masked)) refuse();
  literals.sort((a, b) => a.start - b.start);
  const operands: Literal[] = [];
  for (let index = 0; index < literals.length; index++) {
    const literal = literals[index]!;
    if (/\bbetween\s*$/i.test(command.slice(0, literal.start))) {
      const end = literals[++index];
      if (
        !end ||
        literal.kind === 'text' ||
        end.kind !== literal.kind ||
        !/^\s+and\s+$/i.test(command.slice(literal.end, end.start)) ||
        literal.value >= end.value
      )
        refuse('Use two increasing bounds for a range.');
      literal.to = end.value;
      literal.end = end.end;
    }
    operands.push(literal);
  }
  return { operands, masked };
}
