import * as XLSX from 'xlsx';

export interface ExcelColumn<Row> {
  header: string;
  value: (row: Row) => string | number | null | undefined;
}

/**
 * Download a real .xlsx file with exactly the given columns (same order as the
 * on-screen table). Uses SheetJS so exports work offline from the SPA.
 */
export function exportToExcel<Row>(
  fileName: string,
  rows: Row[],
  columns: ExcelColumn<Row>[],
  sheetName = 'Sheet1',
): void {
  const data = rows.map((row) => {
    const record: Record<string, string | number> = {};
    columns.forEach((column) => {
      const value = column.value(row);
      record[column.header] = value === null || value === undefined ? '' : value;
    });
    return record;
  });
  const worksheet = XLSX.utils.json_to_sheet(data, {
    header: columns.map((column) => column.header),
  });
  worksheet['!cols'] = columns.map((column) => ({
    wch: Math.max(12, Math.min(48, column.header.length + 6)),
  }));
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31));
  XLSX.writeFile(workbook, fileName.endsWith('.xlsx') ? fileName : `${fileName}.xlsx`);
}
