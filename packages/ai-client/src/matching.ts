import type { JsonSchema } from '@libregrid/ai-protocol';

export interface GridMatchingOptions {
  caseSensitive?: boolean;
  fuzzy?: boolean;
  allowPartialMatches?: boolean;
  clarifyAmbiguousMatches?: boolean;
}

export interface GridColumnMatching {
  aliases?: readonly string[];
  /** Canonical grid key -> accepted vocabulary. */
  valueAliases?: Readonly<Record<string, readonly string[]>>;
  /** Disable value normalization for identifiers, codes and names. */
  exact?: boolean;
}

export interface GridVocabulary {
  matching?: GridMatchingOptions;
  columns?: Readonly<Record<string, GridColumnMatching>>;
}

export interface GridClarification {
  input: string;
  reason: 'ambiguous' | 'unknown';
  choices: { label: string; command: string }[];
}

export interface GridInterpretation {
  command: string;
  clarification?: GridClarification;
  /** Resolved predicates that must survive provider interpretation. */
  filters: { column: string; type: string; value: string | number }[];
}

function object(value: unknown): JsonSchema {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as JsonSchema) : {};
}

function properties(value: unknown) {
  return object(object(value).properties);
}

function strings(schema: unknown): string[] {
  const item = object(schema);
  return (Array.isArray(item.enum) ? item.enum : [item.const]).filter(
    (v): v is string => typeof v === 'string',
  );
}

function variants(schema: unknown, depth = 0): JsonSchema[] {
  const { anyOf } = object(schema);
  if (Array.isArray(anyOf) && depth < 8) return anyOf.flatMap((s) => variants(s, depth + 1));
  return [properties(schema)];
}

const comparisons: Record<string, string> = {
  over: 'greaterThan',
  above: 'greaterThan',
  'greater than': 'greaterThan',
  '>': 'greaterThan',
  under: 'lessThan',
  below: 'lessThan',
  'less than': 'lessThan',
  '<': 'lessThan',
  'at least': 'greaterThanOrEqual',
  '>=': 'greaterThanOrEqual',
  'at most': 'lessThanOrEqual',
  '<=': 'lessThanOrEqual',
};

function comparison(text: string) {
  const match =
    /^\s*(over|above|greater than|under|below|less than|at least|at most|[<>]=?)\s*\$?(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?(k)?(?![\w%/-]|[.,]\d)/i.exec(
      text,
    );
  if (!match || (match[3] && match[4])) return;
  const value = Number(match[2]!.replaceAll(',', '') + (match[3] ?? '')) * (match[4] ? 1000 : 1);
  if (!Number.isFinite(value) || value > Number.MAX_SAFE_INTEGER) return;
  return {
    type: comparisons[match[1]!.toLowerCase()]!,
    value,
    length: match[0].length,
    shorthand: !!match[4],
  };
}

// One substitution, insertion, deletion or adjacent transposition. No
// unrestricted substring matching or edit-distance matrix for long inputs.
function oneEdit(a: string, b: string): boolean {
  if (Math.min(a.length, b.length) < 4 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length !== b.length)
    return a.slice(i + Number(a.length > b.length)) === b.slice(i + Number(b.length > a.length));
  return (
    a.slice(i + 1) === b.slice(i + 1) ||
    (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2))
  );
}

type Candidate = { column: string; value: string; key: string; alias: boolean };
const words = /^[\p{L}\p{M} ]+$/u;
const identifier =
  /(?:^|[\s_-])(?:id|code|serial|sku|invoice|number|name|email|phone|zip|date|uuid)(?:$|[\s_-])/i;
const splitCamel = (id: string) => id.replace(/([a-z])([A-Z])/g, '$1 $2');
const quote = /"[^"\n]*"|“[^”\n]*”|‘[^’\n]*’|(?<!\w)'[^'\n]*'(?!\w)/gu;
const conjunction = /\s+(?:and|or|then)\b|[,;)]/i;
const reserved =
  /^(?:show|only|from|with|this|that|what|then|sort|order|group|total|above|under|over|below|more|less|than|first|last|clear|hide|filter|pivot|after|before|between|contains|equals|starts|ends|today|yesterday|tomorrow|every|column|rows|highest|lowest|biggest|smallest|please|sales|date|closed|amount|ascending|descending|sorted|blank|empty|null|equal|does|not|and|or|is|to|by|in|of|me|the|all)$/i;

function bestMatches(
  input: string,
  candidates: Candidate[],
  options: GridMatchingOptions,
  bound = false,
): Candidate[] {
  let best = Infinity;
  const matches = new Map<string, Candidate>();
  for (const candidate of candidates) {
    const { key, alias } = candidate;
    let rank: number;
    if (input === key) rank = alias ? 1 : 0;
    else if (options.caseSensitive && input.toLowerCase() === key.toLowerCase()) continue;
    else if (!words.test(input) || !words.test(key)) continue;
    else if (
      options.allowPartialMatches !== false &&
      input.length >= 4 &&
      key.split(' ').includes(input)
    )
      rank = 2;
    else if (options.fuzzy !== false && oneEdit(input, key)) rank = 3;
    else if (
      bound &&
      options.fuzzy !== false &&
      options.allowPartialMatches !== false &&
      key.split(' ').some((token) => oneEdit(input, token))
    )
      rank = 4;
    else continue;
    if (rank > best) continue;
    if (rank < best) matches.clear();
    best = rank;
    matches.set(JSON.stringify([candidate.column, candidate.value]), candidate);
  }
  return [...matches.values()];
}

function vocabularyFor(
  schema: JsonSchema,
  vocabulary: GridVocabulary,
  normalize: (text: string) => string,
) {
  const defs = object(schema.$defs);
  const models = properties(properties(properties(schema).filter).filterModel);
  const advanced = new Map<string, JsonSchema[]>();
  for (const fields of variants(defs.advancedFilterModel)) {
    for (const column of strings(fields.colId)) {
      const list = advanced.get(column) ?? [];
      list.push(fields);
      advanced.set(column, list);
    }
  }
  const numeric = new Set<string>();
  const exact = new Set<string>();
  const names: Candidate[] = [];
  const values: Candidate[] = [];
  for (const column of strings(defs.allColumnIds)) {
    const config =
      vocabulary.columns && Object.hasOwn(vocabulary.columns, column)
        ? vocabulary.columns[column]
        : undefined;
    for (const name of new Set([column, splitCamel(column), ...(config?.aliases ?? [])])) {
      names.push({ column, value: column, key: normalize(name), alias: name !== column });
    }
    const fieldsForColumn = advanced.get(column) ?? [];
    const types = [...fieldsForColumn, ...variants(models[column])].flatMap((item) =>
      strings(item.filterType),
    );

    if (config?.exact || identifier.test(splitCamel(column)) || /ID$/.test(column)) {
      if (types.includes('set') || types.includes('text')) exact.add(column);
      continue;
    }
    if (types.includes('number')) numeric.add(column);
    const fields = properties(models[column]);
    const keys = fieldsForColumn.some((fields) => strings(fields.filterType).includes('text'))
      ? Object.keys(config?.valueAliases ?? {})
      : strings(fields.filterType).includes('set')
        ? strings(object(fields.values).items)
        : [];
    for (const value of keys) {
      if (!words.test(normalize(value))) continue;
      const aliases =
        config?.valueAliases && Object.hasOwn(config.valueAliases, value)
          ? config.valueAliases[value]!
          : [];
      for (const spelling of [value, ...aliases]) {
        values.push({ column, value, key: normalize(spelling), alias: spelling !== value });
      }
    }
  }

  return { names, values, exact, numeric };
}

/** Interpret a command locally, using only advertised schema and developer vocabulary. */
export function interpretGridCommand(
  command: string,
  schema: JsonSchema,
  vocabulary: GridVocabulary,
): GridInterpretation {
  const result: GridInterpretation = { command, filters: [] };
  if (!vocabulary.matching && !vocabulary.columns) return result;
  const options = vocabulary.matching ?? {};
  const normalize = (input: string) => {
    const key = input
      .normalize('NFKC')
      .trim()
      .replace(/[\s_\u2010-\u2015-]+/gu, ' ');
    return options.caseSensitive ? key : key.toLowerCase();
  };
  const { names, values, exact, numeric } = vocabularyFor(schema, vocabulary, normalize);

  // Work against original offsets. Quoted strings and free text operands are
  // opaque, even if they contain a column name or an apparent amount.
  const masked = command.replace(quote, (s) => '#'.repeat(s.length));
  let cursor = 0;
  let output = '';
  function replace(start: number, end: number, replacement: string) {
    output += command.slice(cursor, start) + replacement;
    cursor = end;
  }
  function clarify(
    start: number,
    end: number,
    choices: Candidate[],
    reason: GridClarification['reason'],
    columnOnly = false,
  ) {
    const unique = new Map<string, string>();
    for (const { column, value } of choices) {
      const label = columnOnly ? column : column + ' = ' + value;
      const replacement = columnOnly ? column : column + ' is ' + JSON.stringify(value);
      unique.set(label, command.slice(0, start) + replacement + command.slice(end));
      if (unique.size >= 8) break;
    }
    result.clarification = {
      reason,
      input: command.slice(start, end),
      choices:
        options.clarifyAmbiguousMatches === false
          ? []
          : [...unique].map(([label, command]) => ({ label, command })),
    };
    return result;
  }
  const tokens = [
    ...masked.matchAll(/[\p{L}\p{M}\p{N}_]+(?:[-\u2010-\u2015][\p{L}\p{M}\p{N}_]+)*/gu),
  ];
  for (const [i, token] of tokens.entries()) {
    const start = token.index!;
    if (start < cursor) continue;
    const raw = token[0];
    const prefix = masked.slice(0, start);
    if (/\b(?:contains?|starts with|ends with|is|equals?|equal to)\s*$|=\s*$/i.test(prefix)) {
      const literal = masked.slice(start).split(conjunction, 1)[0]!;
      replace(start, start + literal.length, command.slice(start, start + literal.length));
      continue;
    }
    if (/\d/.test(raw)) continue;
    // Prefer a whole phrase to a shorter alias such as "sales" in "sales rep".
    for (let j = Math.min(i + 3, tokens.length - 1); j >= i; j--) {
      const last = tokens[j]!;
      const stop = last.index! + last[0].length;
      const phrase = command.slice(start, stop);
      if (!/^[\p{L}\p{M}\s_\u2010-\u2015-]+$/u.test(phrase)) continue;
      const key = normalize(phrase);
      const operator = masked
        .slice(stop)
        .match(/^\s*(?:\bis(?:\s+equal\s+to)?\b\s+|\bequals?\b\s+|\bequal\s+to\b\s+|=\s*)/i);
      const columns = bestMatches(key, names, {
        ...options,
        allowPartialMatches: false,
        fuzzy: !!operator && options.fuzzy !== false,
      });
      if (columns.length > 1) return clarify(start, stop, columns, 'ambiguous', true);
      const column = columns[0]?.column;
      if (column) {
        const bound = numeric.has(column) && comparison(command.slice(stop));
        if (bound) {
          const { type, value, length, shorthand } = bound;
          result.filters.push({ column, type, value });
          const expression = command.slice(stop, stop + length);
          replace(
            start,
            stop + length,
            column + (shorthand ? expression.replace(/[\d,]+k$/i, String(value)) : expression),
          );
          break;
        }
        const available = values.filter((item) => item.column === column);
        if (!operator || (!available.length && !exact.has(column))) {
          replace(start, stop, column);
          break;
        }
        const from = stop + operator[0].length;
        const quoted = /^#+/.exec(masked.slice(from))?.[0];
        const operand =
          quoted ??
          masked
            .slice(from)
            .split(conjunction, 1)[0]!
            .trimEnd()
            .replace(/[.?!]$/, '');
        if (
          !operand ||
          /^(?:not|blank|empty|null|greater|less|above|below|between)\b/i.test(operand)
        ) {
          replace(start, stop, column);
          break;
        }
        const until = from + operand.length;
        const input = quoted ? command.slice(from + 1, until - 1) : operand;
        if (exact.has(column)) {
          result.filters.push({ column, type: 'equals', value: input });
          replace(start, until, column + command.slice(stop, until));
          break;
        }
        const matches = available.filter(
          (candidate) => candidate.value === input && !candidate.alias,
        );
        if (matches.length === 0)
          matches.push(...bestMatches(normalize(input), available, options, true));
        if (matches.length !== 1)
          return clarify(
            start,
            until,
            matches.length ? matches : available,
            matches.length ? 'ambiguous' : 'unknown',
          );
        const value = matches[0]!.value;
        result.filters.push({ column, type: 'equals', value });
        replace(start, until, column + ' is ' + JSON.stringify(value));
        break;
      }
      if (
        reserved.test(phrase) ||
        (phrase.length < 4 && !values.some((v) => v.alias && v.key === key))
      )
        continue;
      const matches = bestMatches(key, values, options);
      if (!matches.length) continue;
      if (matches.length > 1) return clarify(start, stop, matches, 'ambiguous');
      const { column: id, value } = matches[0]!;
      result.filters.push({ column: id, type: 'equals', value });
      const next = masked.slice(stop);
      const join =
        /^\s+[\p{L}_]+\s+(?:over|under|above|below|greater|less|at least|at most|[<>])/iu.test(next)
          ? ' and'
          : '';
      replace(start, stop, id + ' is ' + JSON.stringify(value) + join);
      break;
    }
  }
  result.command = output + command.slice(cursor);
  return result;
}
