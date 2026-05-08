import { Product, Customer, Sale, CashMovement, User } from '../types';

export const initialProducts: Product[] = [
  {
    id: '1',
    name: 'Paracetamol 750mg',
    barcode: '7891234567890',
    manufacturer: 'Medley',
    defaultSupplier: 'Distribuidora X',
    salePrice: 12.90,
    minStock: 10,
    status: 'ativo',
    saleType: 'normal',
    purchaseUnit: 'Frasco',
    saleUnit: 'Frasco',
    conversionFactor: 1,
    batches: [
      {
        id: 'lot_1_1',
        productId: '1',
        batchNumber: 'LOT123',
        quantity: 50,
        availableQuantity: 50,
        purchasedQuantity: 50,
        purchaseUnit: 'Frasco',
        saleUnit: 'Frasco',
        conversionFactor: 1,
        entryDate: '2024-01-10',
        expirationDate: '2026-12-31',
        totalCost: 275,
        unitCost: 5.50,
        costPrice: 5.50,
        supplier: 'Distribuidora X',
        status: 'ativo'
      }
    ]
  },
  {
    id: '2',
    name: 'Amoxicilina 500mg',
    barcode: '7891234567891',
    manufacturer: 'EMS',
    defaultSupplier: 'Distribuidora Y',
    salePrice: 28.50,
    minStock: 15,
    status: 'estoque_baixo',
    saleType: 'normal',
    purchaseUnit: 'Caixa',
    saleUnit: 'Caixa',
    conversionFactor: 1,
    batches: [
      {
        id: 'lot_2_1',
        productId: '2',
        batchNumber: 'LOT456',
        quantity: 5,
        availableQuantity: 5,
        purchasedQuantity: 5,
        purchaseUnit: 'Caixa',
        saleUnit: 'Caixa',
        conversionFactor: 1,
        entryDate: '2024-02-15',
        expirationDate: '2025-06-30',
        totalCost: 60,
        unitCost: 12.00,
        costPrice: 12.00,
        supplier: 'Distribuidora Y',
        status: 'ativo'
      }
    ]
  },
  {
    id: '3',
    name: 'Shampoo Anticaspa',
    barcode: '7891234567892',
    manufacturer: 'P&G',
    defaultSupplier: 'Distribuidora Z',
    salePrice: 22.90,
    minStock: 5,
    status: 'ativo',
    saleType: 'normal',
    purchaseUnit: 'Unidade',
    saleUnit: 'Unidade',
    conversionFactor: 1,
    batches: [
      {
        id: 'lot_3_1',
        productId: '3',
        batchNumber: 'LOT789',
        quantity: 20,
        availableQuantity: 20,
        purchasedQuantity: 20,
        purchaseUnit: 'Unidade',
        saleUnit: 'Unidade',
        conversionFactor: 1,
        entryDate: '2024-03-20',
        expirationDate: '2027-01-01',
        totalCost: 300,
        unitCost: 15.00,
        costPrice: 15.00,
        supplier: 'Distribuidora Z',
        status: 'ativo'
      }
    ]
  },
  {
    id: '4',
    name: 'Vitamina C 1g',
    barcode: '7891234567893',
    manufacturer: 'Cimed',
    defaultSupplier: 'Distribuidora X',
    salePrice: 15.00,
    minStock: 20,
    status: 'atencao',
    saleType: 'fractioned',
    purchaseUnit: 'Caixa',
    saleUnit: 'Comprimido',
    conversionFactor: 10,
    batches: [
      {
        id: 'lot_4_1',
        productId: '4',
        batchNumber: 'LOT101',
        quantity: 100,
        availableQuantity: 100,
        purchasedQuantity: 10,
        purchaseUnit: 'Caixa',
        saleUnit: 'Comprimido',
        conversionFactor: 10,
        entryDate: '2024-01-05',
        expirationDate: '2024-11-20',
        totalCost: 80,
        unitCost: 0.80,
        costPrice: 0.80,
        supplier: 'Distribuidora X',
        status: 'ativo'
      }
    ]
  }
];

export const initialCustomers: Customer[] = [
  {
    id: '1',
    name: 'João Silva',
    cpf: '123.456.789-00',
    phone: '(11) 98765-4321',
    whatsapp: '(11) 98765-4321',
    email: 'joao@example.com',
    address: 'Rua das Flores, 123',
    createdAt: '2024-01-10',
    status: 'ativo',
    pendingAmount: 45.90,
  },
  {
    id: '2',
    name: 'Maria Oliveira',
    cpf: '234.567.890-11',
    phone: '(11) 97654-3210',
    email: 'maria@example.com',
    address: 'Av. Paulista, 1000',
    createdAt: '2024-02-15',
    status: 'ativo',
    pendingAmount: 0,
  }
];

export const initialUsers: User[] = [
  { id: '1', name: 'Admin', role: 'Administrador', email: 'admin@farmagestor.com' },
  { id: '2', name: 'Carlos Atendente', role: 'Atendente', email: 'carlos@farmagestor.com' },
];

export const initialSales: Sale[] = [];
export const initialMovements: CashMovement[] = [
  {
    id: '1',
    date: new Date().toISOString(),
    type: 'entrada',
    description: 'Abertura de caixa',
    amount: 500.00,
    paymentMethod: 'Dinheiro',
    origin: 'manual',
  }
];
