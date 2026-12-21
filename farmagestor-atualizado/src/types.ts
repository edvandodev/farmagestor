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
  purchaseQuantity?: number;
  unitsPerPackage?: number;
  batchQuantity?: number;
  manufactureDate?: string;
  source?: string;
}

export interface Product {
  supplierCodes?: Array<{ cnpj: string; code: string }>;
  id: string;
  name: string;
  barcode: string;
  manufacturer?: string;
  defaultSupplier?: string;
  costPrice?: number;
  precoCusto?: number;
  salePrice: number;
  minStock: number;
  minStockConfigured?: true;
  status: ProductStatus;
  saleType: 'normal' | 'fractioned';
  productType?: 'normal' | 'blister' | 'cartela';
  saleMode?: 'normal' | 'blister' | 'cartela';
  purchaseUnit: string;
  saleUnit: string;
  conversionFactor: number;
  unitsPerPackage?: number;
  stock?: number;
  price?: number;
  cost?: number;
  ean?: string;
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

export type SaleStatus = 'pago' | 'pendente' | 'pago_parcial' | 'cancelado' | 'estorno_parcial';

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
  stockAllocations?: Array<{ productId: string; batchId: string; quantity: number; unitCost: number }>;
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
    customerSupplement?: number;
    customerSupplementPaymentMethod?: Exclude<PaymentMethod, 'Fiado' | 'Farmácia Popular'>;
  };
  paidAmount?: number;
  receivedAmount?: number;
  change?: number;
  remainingAmount?: number;
  amountPaidNow?: number;
  fiadoEntryPaymentMethod?: Exclude<PaymentMethod, 'Fiado' | 'Farmácia Popular'>;
  creditAmount?: number;
  refunds?: Array<{ id: string; date: string; reason: string; items: Array<{ productId: string; quantity: number }>; allocations?: Array<{ productId: string; batchId: string; quantity: number }>; amount: number; paymentMethod?: PaymentMethod; cashImpact: number; returnedCredit: number }>;
}

export type RecipeAttachmentCategory = 'Receita' | 'Documento pessoal' | 'Cupom fiscal' | 'Outro' | 'Extrato assinado';

export interface RecipeAttachmentMetadata<Category extends string = RecipeAttachmentCategory> {
  id: string;
  name: string;
  contentType: string;
  size: number;
  category: Category;
}

export type RecipeAttachmentLocation =
  { localLocation: 'desktop' | 'browser' } | { storagePath: string } | { legacyUrl: string };

export type RecipeAttachment = RecipeAttachmentMetadata & RecipeAttachmentLocation;

export interface SignedDebtStatement {
  id: string;
  customerId: string;
  issuedAt: string;
  saleId?: string;
  attachments: RecipeAttachment[];
}

export interface Recipe {
  id: string;
  customerDocuments?: true;
  clientId: string;
  /** Compatibilidade com dados antigos; novo código deve usar clientId. */
  customerId?: string;
  clientName: string;
  clientCpf: string;
  attachments?: RecipeAttachment[];
  fileName?: string;
  fileType?: string;
  fileSize?: number;
  fileUrl?: string;
  fileData?: string;
  attachmentUrl?: string;
  issueDate: string;
  expirationDate?: string;
  medicationDescription: string;
  doctorName?: string;
  doctorCrm?: string;
  doctorCrmUf?: string;
  notes?: string;
  status: 'valida' | 'vencendo' | 'vencida' | 'cancelada';
  createdAt: string;
  updatedAt: string;
}

export interface CustomerAddress {
  cep: string;
  city: string;
  state: string;
  street: string;
  number: string;
  district: string;
  complement: string;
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
  addressDetails?: CustomerAddress;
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
  origin: 'venda' | 'pagamento_cliente' | 'manual' | 'farmacia_popular' | 'conta' | 'estorno';
  referenceId?: string;
}

export interface CashRegister {
  isOpen: boolean;
  openedAt?: string;
  closedAt?: string;
  initialBalance: number;
  currentBalance: number;
}

export type InventoryMovementType = 'Entrada' | 'Saída' | 'Ajuste' | 'Perda' | 'Vencimento' | 'Devolução';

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
  batchId?: string;
}

export interface InvoiceImportItem {
  salePrice?: number;
  costPrice?: number;
  manufacturer?: string;
  grossValue?: number;
  freight?: number;
  insurance?: number;
  other?: number;
  ipi?: number;
  st?: number;
  fcpST?: number;
  id: string;
  invoiceProductCode: string;
  barcode: string;
  description: string;
  ncm?: string;
  cfop?: string;
  unit: string;
  originalUnit?: string;
  quantity: number;
  unitValue: number;
  totalValue: number;
  discount?: number;
  pmc?: number;
  linkedProductId?: string;
  entryType: 'normal' | 'fractioned';
  purchaseUnit: string;
  saleUnit: string;
  conversionFactor: number;
  finalStockQuantity: number;
  batchNumber?: string;
  batchQuantity?: number;
  manufactureDate?: string;
  expirationDate?: string;
  batches?: Array<{
    batchNumber?: string;
    quantity: number;
    manufactureDate?: string;
    expirationDate?: string;
  }>;
  status: 'pendente' | 'vinculado' | 'importado' | 'ignorado';
}

export interface InvoiceImport {
  importedCost?: number;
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


export type PayableStatus = 'pendente' | 'pago' | 'vencido';
export type PayableType = 'Conta' | 'Boleto' | 'Duplicata' | 'Despesa' | 'Outro';

export type PayableAttachmentCategory = 'Documento da conta' | 'Comprovante de pagamento' | 'Outro' | 'Sem categoria';
export type PayableAttachment = RecipeAttachmentMetadata<PayableAttachmentCategory> & RecipeAttachmentLocation;

export interface LegacyPayableAttachment {
  id: string;
  name: string;
  type?: string;
  size?: number;
  url: string;
  uploadedAt: string;
}

export interface PayableAccount {
  id: string;
  description: string;
  supplier?: string;
  type: PayableType;
  category?: string;
  dueDate: string;
  paymentDate?: string;
  amount: number;
  paymentMethod?: PaymentMethod | 'Boleto' | 'Transferência' | 'Diversos';
  status: PayableStatus;
  notes?: string;
  attachment?: LegacyPayableAttachment;
  attachments?: PayableAttachment[];
  createdAt: string;
  updatedAt: string;
  responsible: string;
}

export type UserRole = 'Administrador' | 'Atendente' | 'Caixa' | 'Estoquista';

export interface User {
  id: string;
  name: string;
  role: UserRole;
  email: string;
}
