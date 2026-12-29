/**
 * csv.js — Turns rows into CSV text that opens correctly in Excel and Google Sheets.
 */

function cell(value) {
    if (value === null || value === undefined) return '';
    let text = String(value);
    // A leading = + - @ would run as a formula in a spreadsheet.
    if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** @param {Array<Object>} rows @param {string[]} columns */
function toCsv(rows, columns) {
    const lines = [columns.join(','), ...rows.map((row) => columns.map((c) => cell(row[c])).join(','))];
    return `\uFEFF${lines.join('\r\n')}\r\n`;
}

module.exports = { toCsv };
