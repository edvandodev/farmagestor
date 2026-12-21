import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Search, User } from 'lucide-react';
import { Customer } from '../types';
import { cn, formatCurrency } from '../lib/utils';
import { filterCustomersBySearch } from '../lib/customerSearch';

interface SearchableCustomerSelectProps {
  customers: Customer[];
  value: string;
  onChange: (customerId: string) => void;
  onCreateCustomer?: () => void;
}

export default function SearchableCustomerSelect({
  customers,
  value,
  onChange,
  onCreateCustomer,
}: SearchableCustomerSelectProps) {
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [isSearching, setIsSearching] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selectedCustomer = useMemo(
    () => customers.find((customer) => customer.id === value) || null,
    [customers, value]
  );

  const filteredCustomers = useMemo(() => filterCustomersBySearch(customers, debouncedQuery), [customers, debouncedQuery]);

  useEffect(() => {
    if (!query.trim()) {
      setDebouncedQuery('');
      setIsSearching(false);
      setHighlightedIndex(0);
      return;
    }

    setIsSearching(true);
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query);
      setIsSearching(false);
    }, 250);

    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    setHighlightedIndex(0);
  }, [debouncedQuery]);

  useEffect(() => {
    const handleMouseDown = (event: MouseEvent) => {
      if (!wrapperRef.current?.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleMouseDown);
    return () => document.removeEventListener('mousedown', handleMouseDown);
  }, []);

  const selectCustomer = (customer: Customer) => {
    onChange(customer.id);
    setQuery('');
    setIsOpen(false);
  };

  const handleChangeCustomer = () => {
    setQuery(selectedCustomer?.name || '');
    setIsOpen(true);
    window.setTimeout(() => inputRef.current?.focus(), 0);
  };

  const handleClear = () => {
    onChange('');
    setQuery('');
    setIsOpen(false);
    window.setTimeout(() => inputRef.current?.focus(), 0);
  };

  const handleCreateCustomer = () => {
    setIsOpen(false);
    onCreateCustomer?.();
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      event.stopPropagation();
      setIsOpen(true);
      setHighlightedIndex((current) => Math.min(current + 1, Math.max(filteredCustomers.length - 1, 0)));
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      event.stopPropagation();
      setIsOpen(true);
      setHighlightedIndex((current) => Math.max(current - 1, 0));
      return;
    }

    if (event.key === 'Enter') {
      event.preventDefault();
      event.stopPropagation();

      if (isOpen && filteredCustomers[highlightedIndex]) {
        selectCustomer(filteredCustomers[highlightedIndex]);
      }
      return;
    }

    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      setIsOpen(false);
    }
  };

  if (selectedCustomer && !isOpen) {
    return (
      <div className="rounded-lg border border-brand-100 bg-white p-2.5 shadow-sm">
        <div className="flex items-start gap-2">
          <div className="mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-brand-50 text-brand-600">
            <User size={11} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[8px] font-black uppercase leading-none tracking-widest text-gray-400">Cliente selecionado</p>
            <p className="mt-1 truncate text-[13px] font-black uppercase leading-tight text-gray-900">{selectedCustomer.name}</p>
            <div className="mt-1 flex min-w-0 items-center gap-1.5 overflow-hidden whitespace-nowrap text-[10px] font-bold leading-tight text-gray-500">
              {selectedCustomer.cpf && <span className="shrink-0">CPF: {selectedCustomer.cpf}</span>}
              {selectedCustomer.cpf && <span className="shrink-0 text-gray-300">·</span>}
              <span className="truncate font-black text-orange-600">
                Saldo a prazo: {formatCurrency(Number(selectedCustomer.pendingAmount || 0))}
              </span>
            </div>
          </div>
        </div>

        <div className="mt-2 flex gap-2">
          <button
            type="button"
            onClick={handleChangeCustomer}
            className="flex-1 rounded-md border border-brand-100 bg-brand-50 px-2 py-1.5 text-[9px] font-semibold tracking-wide text-brand-700 transition-colors hover:bg-brand-100"
          >
            Trocar
          </button>
          <button
            type="button"
            onClick={handleClear}
            className="flex-1 rounded-md border border-gray-200 bg-white px-2 py-1.5 text-[9px] font-semibold tracking-wide text-gray-500 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600"
          >
            Limpar
          </button>
        </div>
      </div>
    );
  }

  return (
    <div ref={wrapperRef} className="relative">
      <div className="relative">
        <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setIsOpen(true);
          }}
          onFocus={() => setIsOpen(query.length >= 2 || customers.length > 0)}
          onKeyDown={handleKeyDown}
          placeholder="Buscar cliente por nome ou CPF..."
          className="w-full rounded-xl border border-gray-200 bg-white py-2.5 pl-9 pr-3 text-xs font-bold text-gray-800 outline-none transition-all placeholder:font-semibold placeholder:text-gray-400 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10"
          role="combobox"
          aria-expanded={isOpen}
          aria-autocomplete="list"
          aria-controls="prazo-customer-results"
        />
      </div>

      {isOpen && (
        <div
          id="prazo-customer-results"
          role="listbox"
          className="customer-results-enter absolute left-0 right-0 top-[calc(100%+6px)] z-30 max-h-64 overflow-y-auto rounded-xl border border-gray-200 bg-white shadow-xl shadow-gray-900/10"
        >
          {isSearching ? (
            <div className="p-3 text-center text-xs font-black uppercase text-gray-500">Buscando clientes...</div>
          ) : filteredCustomers.length > 0 ? (
            filteredCustomers.map((customer, index) => (
              <button
                key={customer.id}
                type="button"
                role="option"
                aria-selected={index === highlightedIndex}
                onMouseEnter={() => setHighlightedIndex(index)}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => selectCustomer(customer)}
                className={cn(
                  "w-full border-b border-gray-100 px-3 py-2.5 text-left transition-colors last:border-b-0",
                  index === highlightedIndex ? "bg-brand-50" : "bg-white hover:bg-gray-50"
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-black uppercase text-gray-900">{customer.name}</p>
                    <div className="mt-0.5 flex flex-wrap gap-x-2 gap-y-0.5 text-[10px] font-bold text-gray-500">
                      {customer.cpf && <span>CPF: {customer.cpf}</span>}
                      {customer.phone && <span>Telefone: {customer.phone}</span>}
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-orange-50 px-2 py-1 text-[10px] font-black text-orange-600">
                    {formatCurrency(Number(customer.pendingAmount || 0))}
                  </span>
                </div>
              </button>
            ))
          ) : (
            <div className="p-3">
              <p className="text-center text-xs font-black uppercase text-gray-500">Nenhum cliente encontrado</p>
              <button
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={handleCreateCustomer}
                className="mt-3 flex w-full items-center justify-center gap-1 rounded-lg border border-brand-100 bg-brand-50 px-3 py-2 text-[10px] font-semibold tracking-wide text-brand-700 transition-colors hover:bg-brand-100"
              >
                <Plus size={13} /> Cadastrar novo cliente
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
