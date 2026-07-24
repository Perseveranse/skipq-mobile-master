import { useState } from 'react';

type Column = {
  key: string;
  label: string;
  render?: (value: any, row: any) => React.ReactNode;
};

type DataTableProps = {
  columns: Column[];
  data: any[];
  searchKeys?: string[];
  onRowAction?: (row: any) => void;
  actionLabel?: string;
  actionVariant?: string;
};

export function DataTable({ columns, data, searchKeys, onRowAction, actionLabel, actionVariant = 'btn-ghost btn-sm' }: DataTableProps) {
  const [search, setSearch] = useState('');

  const filtered = search && searchKeys
    ? data.filter((row) =>
        searchKeys.some((key) =>
          String(row[key] ?? '').toLowerCase().includes(search.toLowerCase())
        )
      )
    : data;

  return (
    <div>
      {searchKeys && (
        <div className="search-bar">
          <span className="search-icon">🔍</span>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search..."
          />
        </div>
      )}
      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              {columns.map((col) => (
                <th key={col.key}>{col.label}</th>
              ))}
              {onRowAction && <th>Action</th>}
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={columns.length + (onRowAction ? 1 : 0)} style={{ textAlign: 'center', padding: '32px', color: 'var(--text-muted)' }}>
                  No records found
                </td>
              </tr>
            ) : (
              filtered.map((row, idx) => (
                <tr key={row.id ?? idx}>
                  {columns.map((col) => (
                    <td key={col.key}>
                      {col.render ? col.render(row[col.key], row) : String(row[col.key] ?? '—')}
                    </td>
                  ))}
                  {onRowAction && (
                    <td>
                      <button className={`btn ${actionVariant}`} onClick={() => onRowAction(row)}>
                        {actionLabel ?? 'Action'}
                      </button>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
