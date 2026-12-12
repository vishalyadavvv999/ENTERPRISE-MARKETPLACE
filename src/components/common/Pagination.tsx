import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface PaginationProps {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}

export const Pagination: React.FC<PaginationProps> = ({
  currentPage,
  totalPages,
  onPageChange,
}) => {
  if (totalPages <= 1) return null;

  const pages = Array.from({ length: totalPages }, (_, i) => i + 1);

  return (
    <nav
      aria-label="Pagination"
      className="flex items-center justify-between border-t border-[#E5EAF0] pt-6"
    >
      <p className="text-sm text-[#667085] tabular-nums">
        Page <span className="font-semibold text-[#10243A]">{currentPage}</span> of{' '}
        <span className="font-semibold text-[#10243A]">{totalPages}</span>
      </p>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, currentPage - 1))}
          disabled={currentPage === 1}
          className="inline-flex h-10 items-center gap-1 rounded-lg border border-[#E5EAF0] bg-white px-3 text-sm font-medium text-[#172B43] transition-colors hover:bg-[#F5F7FA] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ChevronLeft className="h-4 w-4" />
          <span>Previous</span>
        </button>

        {pages.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => onPageChange(p)}
            className={`inline-flex h-10 w-10 items-center justify-center rounded-lg text-sm font-semibold tabular-nums transition-colors ${
              p === currentPage
                ? 'bg-[#2457C5] text-white'
                : 'border border-[#E5EAF0] bg-white text-[#172B43] hover:bg-[#F5F7FA]'
            }`}
          >
            {p}
          </button>
        ))}

        <button
          type="button"
          onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
          disabled={currentPage === totalPages}
          className="inline-flex h-10 items-center gap-1 rounded-lg border border-[#E5EAF0] bg-white px-3 text-sm font-medium text-[#172B43] transition-colors hover:bg-[#F5F7FA] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <span>Next</span>
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </nav>
  );
};
