export function parseCsv(source: string): string[][] {
  const input = source.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;

  for (let index = 0; index < input.length; index += 1) {
    const character = input[index];
    if (quoted) {
      if (character === '"') {
        if (input[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += character;
      }
      continue;
    }

    if (character === '"') {
      if (cell.length) throw new Error('CSV contains an unexpected quote.');
      quoted = true;
    } else if (character === ',') {
      row.push(cell);
      cell = '';
    } else if (character === '\n' || character === '\r') {
      row.push(cell);
      if (row.some((value) => value.trim() !== '')) rows.push(row);
      row = [];
      cell = '';
      if (character === '\r' && input[index + 1] === '\n') index += 1;
    } else {
      cell += character;
    }
  }

  if (quoted) throw new Error('CSV contains an unterminated quoted field.');
  row.push(cell);
  if (row.some((value) => value.trim() !== '')) rows.push(row);
  return rows;
}

export function parseCsvRecords(
  source: string,
): Array<Record<string, string>> {
  const rows = parseCsv(source);
  if (rows.length < 2) throw new Error('CSV must include a header and data rows.');

  const headers = rows[0].map((header) =>
    header.trim().toLowerCase().replace(/[^a-z0-9]/g, ''),
  );
  if (headers.some((header) => !header)) {
    throw new Error('CSV contains an empty column header.');
  }
  if (new Set(headers).size !== headers.length) {
    throw new Error('CSV contains duplicate column headers.');
  }

  return rows.slice(1).map((values, index) => {
    if (values.length > headers.length) {
      throw new Error(`CSV row ${index + 2} has more values than the header.`);
    }
    return Object.fromEntries(
      headers.map((header, column) => [header, values[column] ?? '']),
    );
  });
}

export function stringifyCsv(rows: readonly (readonly unknown[])[]): string {
  return rows
    .map((row) =>
      row
        .map((value) => {
          const rawCell =
            value === null || value === undefined ? '' : String(value);
          const cell = /^[\t\r\n ]*[=+\-@]/.test(rawCell)
            ? `'${rawCell}`
            : rawCell;
          return /[",\r\n]/.test(cell)
            ? `"${cell.replace(/"/g, '""')}"`
            : cell;
        })
        .join(','),
    )
    .join('\r\n');
}
