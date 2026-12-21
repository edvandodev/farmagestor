import test from 'node:test';
import assert from 'node:assert/strict';
import { filterCustomersBySearch } from './customerSearch';
import type { Customer } from '../types';

const customers: Customer[] = [
  {
    id: '1',
    name: 'João Silva',
    cpf: '123.456.789-00',
    phone: '(11) 99999-0000',
    address: '',
    createdAt: '',
    status: 'ativo',
    pendingAmount: 0,
  },
  {
    id: '2',
    name: 'Maria Souza',
    cpf: '987.654.321-11',
    phone: '(21) 98888-1111',
    address: '',
    createdAt: '',
    status: 'ativo',
    pendingAmount: 0,
  },
];

test('filtra clientes por nome com consulta mínima de 2 caracteres', () => {
  assert.equal(filterCustomersBySearch(customers, 'jo').length, 1);
  assert.equal(filterCustomersBySearch(customers, 'j').length, 0);
});

test('filtra clientes por CPF e telefone', () => {
  assert.deepEqual(filterCustomersBySearch(customers, '123.456').map((customer) => customer.id), ['1']);
  assert.deepEqual(filterCustomersBySearch(customers, '99999').map((customer) => customer.id), ['1']);
});
