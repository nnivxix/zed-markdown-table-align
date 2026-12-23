// @ts-check
// Custom markdownlint rule: reports GFM tables whose pipes are not aligned and
// provides a fix (one whole-line replacement per row), so markdownlint-lsp
// exposes it as a quickfix / source.fixAll code action in the editor.

/** @typedef {import("markdownlint").MicromarkToken} MicromarkToken */

/**
 * Recursively collects tokens of the given types.
 * @param {readonly MicromarkToken[]} tokens
 * @param {string[]} types
 * @returns {MicromarkToken[]}
 */
const filterByTypes = (tokens, types) => {
  /** @type {MicromarkToken[]} */
  const result = [];
  const walk = (/** @type {readonly MicromarkToken[]} */ list) => {
    for (const token of list) {
      if (types.includes(token.type)) {
        result.push(token);
      }
      walk(token.children);
    }
  };
  walk(tokens);
  return result;
};

/**
 * Display width of a string (wide East Asian characters and emoji count as 2).
 * @param {string} text
 * @returns {number}
 */
const displayWidth = (text) => {
  let width = 0;
  const segmenter = new Intl.Segmenter();
  for (const { segment } of segmenter.segment(text)) {
    const cp = segment.codePointAt(0) ?? 0;
    const wide =
      (cp >= 0x1100 && cp <= 0x115f) ||
      (cp >= 0x2e80 && cp <= 0xa4cf) ||
      (cp >= 0xac00 && cp <= 0xd7a3) ||
      (cp >= 0xf900 && cp <= 0xfaff) ||
      (cp >= 0xfe30 && cp <= 0xfe4f) ||
      (cp >= 0xff00 && cp <= 0xff60) ||
      (cp >= 0xffe0 && cp <= 0xffe6) ||
      (cp >= 0x1f300 && cp <= 0x1f64f) ||
      (cp >= 0x1f900 && cp <= 0x1f9ff) ||
      (cp >= 0x20000 && cp <= 0x3fffd);
    width += wide ? 2 : 1;
  }
  return width;
};

/**
 * Splits a table row into trimmed cells. Only unescaped pipes separate cells
 * (per GFM, this is true even inside code spans).
 * @param {string} row
 * @returns {string[]}
 */
const splitRow = (row) => {
  const cells = [];
  let current = "";
  for (let i = 0; i < row.length; i++) {
    const char = row[i];
    if (char === "\\" && i + 1 < row.length) {
      current += char + row[i + 1];
      i++;
    } else if (char === "|") {
      cells.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  cells.push(current);
  const trimmed = row.trim();
  if (trimmed.startsWith("|")) {
    cells.shift();
  }
  if (trimmed.endsWith("|") && !trimmed.endsWith("\\|") && cells.length > 0) {
    cells.pop();
  }
  return cells.map((cell) => cell.trim());
};

/**
 * @param {string} cell Delimiter cell such as ":---:".
 * @returns {"left" | "right" | "center" | "none"}
 */
const alignmentOf = (cell) => {
  const left = cell.startsWith(":");
  const right = cell.endsWith(":");
  if (left && right) return "center";
  if (left) return "left";
  if (right) return "right";
  return "none";
};

/**
 * @param {string} text
 * @param {number} width
 * @param {"left" | "right" | "center" | "none"} alignment
 * @returns {string}
 */
const pad = (text, width, alignment) => {
  const space = Math.max(0, width - displayWidth(text));
  if (alignment === "right") {
    return " ".repeat(space) + text;
  }
  if (alignment === "center") {
    const before = Math.floor(space / 2);
    return " ".repeat(before) + text + " ".repeat(space - before);
  }
  return text + " ".repeat(space);
};

/**
 * @param {number} width
 * @param {"left" | "right" | "center" | "none"} alignment
 * @returns {string}
 */
const delimiter = (width, alignment) => {
  switch (alignment) {
    case "left":
      return `:${"-".repeat(width - 1)}`;
    case "right":
      return `${"-".repeat(width - 1)}:`;
    case "center":
      return `:${"-".repeat(width - 2)}:`;
    default:
      return "-".repeat(width);
  }
};

/** @type {import("markdownlint").Rule} */
const rule = {
  names: ["table-align"],
  description: "Table columns should be aligned",
  tags: ["table"],
  parser: "micromark",
  function: (params, onError) => {
    const { lines } = params;
    const tables = filterByTypes(params.parsers.micromark.tokens, ["table"]);
    for (const table of tables) {
      const rowTokens = filterByTypes(table.children, [
        "tableRow",
        "tableDelimiterRow",
      ]);
      const rows = rowTokens.map((token) => {
        const line = lines[token.startLine - 1];
        const prefix = line.slice(0, token.startColumn - 1);
        const content = line.slice(token.startColumn - 1);
        return {
          lineNumber: token.startLine,
          isDelimiter: token.type === "tableDelimiterRow",
          line,
          prefix,
          content,
          cells: splitRow(content),
        };
      });

      const delimiterRow = rows.find((row) => row.isDelimiter);
      if (!delimiterRow) {
        continue;
      }
      const alignments = delimiterRow.cells.map(alignmentOf);
      // The delimiter row defines the columns; extra cells (flagged by MD056)
      // are kept but not padded, so the table's shape doesn't change.
      const columnCount = delimiterRow.cells.length;
      const widths = Array.from({ length: columnCount }, (_, column) =>
        Math.max(
          3,
          ...rows
            .filter((row) => !row.isDelimiter)
            .map((row) => displayWidth(row.cells[column] ?? "")),
        ),
      );

      for (const row of rows) {
        const cells = Array.from({ length: columnCount }, (_, column) => {
          const alignment = alignments[column] ?? "none";
          return row.isDelimiter
            ? delimiter(widths[column], alignment)
            : pad(row.cells[column] ?? "", widths[column], alignment);
        });
        cells.push(...row.cells.slice(columnCount));
        const aligned = `| ${cells.join(" | ")} |`;
        if (row.content !== aligned) {
          onError({
            lineNumber: row.lineNumber,
            detail: "Table is not aligned",
            range: [row.prefix.length + 1, Math.max(1, row.content.length)],
            fixInfo: {
              editColumn: row.prefix.length + 1,
              deleteCount: row.content.length,
              insertText: aligned,
            },
          });
        }
      }
    }
  },
};

export default rule;
