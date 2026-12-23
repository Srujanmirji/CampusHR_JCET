function readCells(text: string): string[][] {
  const source = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const rows: string[][] = [[]];
  let cell = '';
  let isQuoted = false;
  const endCell = () => {
    rows.at(-1)!.push(cell.trim());
    cell = '';
  };
  for (let i = 0; i < source.length; i++) {
    const char = source[i]!;
    if (isQuoted) {
      if (char !== '"') cell += char;
      else if (source[i + 1] === '"') cell += source[++i];
      else isQuoted = false;
    } else if (char === '"' && !cell.trim()) {
      cell = '';
      isQuoted = true;
    } else if (char === ',') {
      endCell();
    } else if (char === '\n') {
      endCell();
      rows.push([]);
    } else {
      cell += char;
    }
  }
  if (isQuoted) {
    throw new Error('A quotation mark in this file is never closed.');
  }
  endCell();
  return rows;
}

/**
 * The rows of a CSV file by column name. Cells may be quoted, and empty ones
 * are kept as ''. Throws a message to show if values don't fit the columns.
 */
export function parseCsv(text: string): Record<string, string>[] {
  const [headers = [], ...rows] = readCells(text);
  const named = headers.filter(Boolean);
  if (new Set(named).size < named.length) {
    throw new Error('A column name appears more than once in this file.');
  }
  return rows.flatMap((cells, index) => {
    if (!cells.some(Boolean)) return [];
    if (cells.some((cell, i) => cell && !headers[i])) {
      throw new Error(
        `Row ${index + 2} has a value outside the named columns. Put text that contains a comma in double quotes.`,
      );
    }
    return [
      Object.fromEntries(
        headers.flatMap((header, i) =>
          header ? [[header, cells[i] ?? '']] : [],
        ),
      ),
    ];
  });
}

/** Saves CSV text or a downloaded file under the given name. */
export function downloadCsv(content: BlobPart, fileName: string) {
  const url = URL.createObjectURL(
    new Blob([content], { type: 'text/csv;charset=utf-8' }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}
