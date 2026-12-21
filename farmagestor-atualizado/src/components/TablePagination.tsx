import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

const rowsPerPage = 30;

export function useTablePage(total: number, filterKey: string) {
  const [selection, setSelection] = useState({ filterKey, page: 0 });
  const pageCount = Math.max(1, Math.ceil(total / rowsPerPage));
  const page = selection.filterKey === filterKey ? Math.min(selection.page, pageCount - 1) : 0;
  if (selection.filterKey !== filterKey || selection.page !== page) setSelection({ filterKey, page });
  const start = page * rowsPerPage;
  const end = Math.min(start + rowsPerPage, total);
  const goTo = (nextPage: number) => setSelection({ filterKey, page: nextPage });
  return { total, page, pageCount, start, end, goTo };
}

export default function TablePagination({ total, page, pageCount, start, end, goTo }: ReturnType<typeof useTablePage>) {
  if (pageCount === 1) return null;

  return (
    <nav aria-label="Paginação da tabela" className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 px-4 py-2 text-xs text-gray-600">
      <span aria-live="polite">{start + 1}–{end} de {total}</span>
      <div className="flex items-center gap-2">
        <button type="button" aria-label="Página anterior" onClick={() => goTo(page - 1)} disabled={page === 0} className="rounded-lg p-2 hover:bg-gray-100 disabled:opacity-40">
          <ChevronLeft size={16} />
        </button>
        <span>Página {page + 1} de {pageCount}</span>
        <button type="button" aria-label="Próxima página" onClick={() => goTo(page + 1)} disabled={page + 1 === pageCount} className="rounded-lg p-2 hover:bg-gray-100 disabled:opacity-40">
          <ChevronRight size={16} />
        </button>
      </div>
    </nav>
  );
}
