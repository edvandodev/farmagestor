export type ProductStatus = 'ativo' | 'inativo' | 'vencido' | 'estoque_baixo' | 'atencao';

export interface ProductBatch {
  id: string;
  productId: string;
  batchNumber?: string;
  quantity: number; // Deprecated: use availableQuantity
  entryDate: string;
  expirationDate?: string;
  costPrice: number; // Deprecated: use totalCost or unitCost
  supplier?: string;
  notes?: string;
  status: 'ativo' | 'vencido' | 'esgotado';
  
  // New standardized fields
  purchasedQuantity: number;
  purchaseUnit: string;
  saleUnit: string;
  conversionFactor: number;
  availableQuantity: number;
  totalCost: number;
  unitCost: number;
}

export interface Product {
  id: string;
  name: string;
  barcode: string;
  manufacturer?: string;
  defaultSupplier?: string;
  costPrice?: number;
  precoCusto?: number;
  salePrice: number;
  minStock: number;
  status: ProductStatus;
  saleType: 'normal' | 'fractioned';
  purchaseUnit: string;
  saleUnit: string;
  conversionFactor: number;
  batches: ProductBatch[];
  externalCode?: string;
  unit?: string;
  active?: boolean;
  isFarmaciaPopular?: boolean;
  fpGovernmentRepasse?: number;
  fpReference?: string;
  farmaciaPopularData?: {
    active: boolean;
    officialName: string;
    activeIngredient: string;
    presentation: string;
    category: string;
    ean?: string;
    governmentRepasseValue: number;
    costPrice: number;
    estimatedMargin: number;
    maxQuantity?: number;
    periodicityDays?: number;
    requiresPrescription?: boolean;
    officialListYear?: string;
    officialListVersion?: string;
    status: 'ativo' | 'inativo' | 'sem_vinculo' | 'sem_repasso' | 'sem_estoque' | 'divergente';
  };
}

export type PaymentMethod = 'Dinheiro' | 'Pix' | 'Débito' | 'Crédito' | 'Fiado' | 'Farmácia Popular';

export type SaleStatus = 'pago' | 'pendente' | 'pago_parcial' | 'cancelado';

export interface SaleItem {
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  costPrice?: number;
  farmaciaPopularPrice?: number;
  governmentRepasseValue?: number;
  totalCost?: number;
  totalGovernmentRepasse?: number;
  estimatedProfit?: number;
}

export interface Sale {
  id: string;
  date: string;
  customerId?: string;
  customerName?: string;
  items: SaleItem[];
  subtotal: number;
  discount: number;
  fee?: number;
  total: number;
  paymentMethod: PaymentMethod;
  status: SaleStatus;
  responsible: string;
  farmaciaPopular?: {
    clientId?: string;
    clientName?: string;
    clientCpf?: string;
    recipeId?: string;
    recipeDescription?: string;
    status: string;
    governmentPaymentStatus?: 'pendente' | 'recebido';
  };
  paidAmount?: number;
  receivedAmount?: number;
  change?: number;
  remainingAmount?: number;
  amountPaidNow?: number;
  creditAmount?: number;
}

export interface Recipe {
  id: string;
  clientId: string;
  clientName: string;
  clientCpf: string;
  fileName?: string;
  fileType?: string;
  fileSize?: number;
  fileUrl?: string;
  fileData?: string;
  issueDate: string;
  expirationDate: string;
  medicationDescription: string;
  doctorName?: string;
  doctorCrm?: string;
  doctorCrmUf?: string;
  notes?: string;
  status: 'valida' | 'vencendo' | 'vencida' | 'cancelada';
  createdAt: string;
  updatedAt: string;
}

export interface Customer {
  id: string;
  name: string;
  apelido?: string;
  cpf: string;
  phone: string;
  whatsapp?: string;
  email?: string;
  observacao?: string;
  address: string;
  createdAt: string;
  status: 'ativo' | 'inativo';
  pendingAmount: number;
  totalPaid?: number;
  isFarmaciaPopular?: boolean;
  participaFarmaciaPopular?: boolean;
  farmaciaPopularStatus?: 'ativo' | 'sem_receita' | 'receita_vencida' | 'receita_vencendo' | 'inativo';
}

export interface CustomerPayment {
  id: string;
  customerId: string;
  clientName: string;
  date: string;
  amount: number;
  previousDebt: number;
  remainingDebt: number;
  paymentMethod: PaymentMethod;
  notes?: string;
  operator: string;
  status: 'pago' | 'parcial';
  affectedSales?: {
    saleId: string;
    amountApplied: number;
    previousStatus: string;
    newStatus: string;
  }[];
}

export type MovementType = 'entrada' | 'saída';

export interface CashMovement {
  id: string;
  date: string;
  type: MovementType;
  description: string;
  amount: number;
  paymentMethod?: PaymentMethod | 'Diversos';
  origin: 'venda' | 'pagamento_cliente' | 'manual' | 'farmacia_popular';
  referenceId?: string;
}

export interface CashRegister {
  isOpen: boolean;
  openedAt?: string;
  closedAt?: string;
  initialBalance: number;
  currentBalance: number;
}

export type InventoryMovementType = 'Entrada' | 'Saída' | 'Ajuste' | 'Perda' | 'Vencimento';

export interface InventoryMovement {
  id: string;
  date: string;
  productId: string;
  productName: string;
  type: InventoryMovementType;
  quantity: number;
  batchNumber?: string;
  user: string;
  notes?: string;
}

export interface InvoiceImportItem {
  id: string;
  invoiceProductCode: string;
  barcode: string;
  description: string;
  ncm?: string;
  cfop?: string;
  unit: string;
  quantity: number;
  unitValue: number;
  totalValue: number;
  linkedProductId?: string;
  entryType: 'normal' | 'fractioned';
  purchaseUnit: string;
  saleUnit: string;
  conversionFactor: number;
  finalStockQuantity: number;
  batchNumber?: string;
  expirationDate?: string;
  status: 'pendente' | 'vinculado' | 'importado' | 'ignorado';
}

export interface InvoiceImport {
  id: string;
  accessKey: string;
  number: string;
  series: string;
  issueDate: string;
  supplierName: string;
  supplierCNPJ: string;
  totalValue: number;
  importedAt: string;
  status: 'importada' | 'parcial' | 'cancelada';
  items: InvoiceImportItem[];
  responsible: string;
}

export type UserRole = 'Administrador' | 'Atendente' | 'Caixa' | 'Estoquista';

export interface User {
  id: string;
  name: string;
  role: UserRole;
  email: string;
}
