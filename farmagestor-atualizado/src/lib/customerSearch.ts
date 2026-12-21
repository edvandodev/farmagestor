import type { Customer } from '../types';
import { onlyDigits } from './utils';

export const MIN_CUSTOMER_SEARCH_LENGTH = 2;

const normalize = (value?: string | null) => (value || '').toLowerCase().trim();

export function filterCustomersBySearch(customers: Customer[], query: string) {
  const normalizedQuery = normalize(query);
  const digitQuery = onlyDigits(query);

  if (!normalizedQuery && !digitQuery) {
    return [];
  }

  if (normalizedQuery.length < MIN_CUSTOMER_SEARCH_LENGTH && !digitQuery) {
    return [];
  }

  return customers.filter((customer) => {
    const name = normalize(customer.name);
    const cpf = normalize(customer.cpf);
    const phone = normalize(customer.phone);
    const cpfDigits = onlyDigits(customer.cpf || '');
    const phoneDigits = onlyDigits(customer.phone || '');

    return (
      name.includes(normalizedQuery) ||
      cpf.includes(normalizedQuery) ||
      phone.includes(normalizedQuery) ||
      (!!digitQuery && (cpfDigits.includes(digitQuery) || phoneDigits.includes(digitQuery)))
    );
  });
}
