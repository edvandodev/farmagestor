import { useState } from 'react';
import { Product, ProductBatch, Customer, Sale, CashMovement, CashRegister, User, CustomerPayment, PaymentMethod, InventoryMovement, InvoiceImport, Recipe } from '../types';
import { initialProducts, initialCustomers, initialSales, initialMovements, initialUsers } from '../lib/mockData';
import { firebaseStoreId, isFirebaseConfigured } from '../lib/firebase';
import { usePersistentState } from './usePersistentState';

const defaultSettings = { 
  pharmacyName: 'Farmácia Familiar',
  cnpj: '',
  address: '',
  phone: '',
  email: '',
  defaultStartPage: 'vendas',
  requireAccessPin: true,
  accessPin: '1234',
  cardFees: {
    credit: 3.5,
    debit: 1.5
  }
};

export function useSystem() {

  const [products, setProducts] = usePersistentState<Product[]>('farmagestor_products', initialProducts);
  const [customers, setCustomers] = usePersistentState<Customer[]>('farmagestor_customers', initialCustomers);
  const [customerPayments, setCustomerPayments] = usePersistentState<CustomerPayment[]>('farmagestor_customer_payments', []);
  const [sales, setSales] = usePersistentState<Sale[]>('farmagestor_sales', initialSales);
  const [movements, setMovements] = usePersistentState<CashMovement[]>('farmagestor_movements', initialMovements);
  const [inventoryMovements, setInventoryMovements] = usePersistentState<InventoryMovement[]>('farmagestor_inventory_movements', []);
  const [invoices, setInvoices] = usePersistentState<InvoiceImport[]>('farmagestor_invoices', []);
  const [recipes, setRecipes] = usePersistentState<Recipe[]>('farmagestor_recipes', []);
  const [settingsState, setSettingsState] = usePersistentState('farmagestor_settings', defaultSettings);
  const [cashRegister, setCashRegister] = usePersistentState<CashRegister>('farmagestor_cash', { isOpen: true, currentBalance: 500, initialBalance: 500 });
  const [currentUser] = useState<User>(initialUsers[0]);

  const settings = {
    ...defaultSettings,
    ...(settingsState as any),
    cardFees: {
      ...defaultSettings.cardFees,
      ...((settingsState as any)?.cardFees || {})
    }
  };

  const setSettings = (nextSettings: any) => {
    setSettingsState((previous: any) => {
      const previousMerged = {
        ...defaultSettings,
        ...(previous || {}),
        cardFees: {
          ...defaultSettings.cardFees,
          ...((previous || {}).cardFees || {})
        }
      };

      const nextValue = typeof nextSettings === 'function' ? nextSettings(previousMerged) : nextSettings;

      return {
        ...previousMerged,
        ...(nextValue || {}),
        cardFees: {
          ...previousMerged.cardFees,
          ...((nextValue || {}).cardFees || {})
        }
      };
    });
  };

  const addSale = (saleData: Omit<Sale, 'id' | 'date' | 'responsible'>) => {
    const newSale: Sale = {
      ...saleData,
      id: Math.random().toString(36).substr(2, 9),
      date: new Date().toISOString(),
      responsible: currentUser.name,
      paidAmount: saleData.paidAmount ?? (saleData.paymentMethod === 'Fiado' ? 0 : saleData.total),
      remainingAmount: saleData.remainingAmount ?? (saleData.paymentMethod === 'Fiado' ? saleData.total : 0),
    };

    // 1. Update Stock with FEFO
    setProducts(prev => prev.map(p => {
      const saleItem = newSale.items.find(item => item.productId === p.id);
      if (saleItem) {
        let remainingToDeduct = saleItem.quantity;
        const updatedBatches = [...(p.batches || [])]
          .sort((a, b) => new Date(a.expirationDate || '').getTime() - new Date(b.expirationDate || '').getTime())
          .map(batch => {
            const currentQty = batch.availableQuantity !== undefined ? batch.availableQuantity : batch.quantity;
            if (remainingToDeduct <= 0 || currentQty <= 0 || batch.status === 'vencido') return batch;
            
            const deduction = Math.min(currentQty, remainingToDeduct);
            remainingToDeduct -= deduction;
            
            const newQuantity = currentQty - deduction;
            return {
              ...batch,
              availableQuantity: newQuantity,
              quantity: newQuantity, // Maintain both for temp compatibility
              status: newQuantity === 0 ? 'esgotado' as const : batch.status
            };
          });
        
        return { ...p, batches: updatedBatches as ProductBatch[] };
      }
      return p;
    }));

    // 2. Update Cash or Customer Debt
    if (newSale.paymentMethod === 'Fiado') {
      const paidAmount = Math.max(0, newSale.paidAmount || 0);
      const remainingAmount = Math.max(0, newSale.remainingAmount ?? newSale.total);
      if (newSale.customerId) {
        setCustomers(prev => prev.map(c => {
          if (c.id === newSale.customerId) {
            return {
              ...c,
              pendingAmount: c.pendingAmount + remainingAmount,
              totalPaid: (c.totalPaid || 0) + paidAmount
            };
          }
          return c;
        }));
      }
      if (paidAmount > 0) {
        const movement: CashMovement = {
          id: Math.random().toString(36).substr(2, 9),
          date: newSale.date,
          type: 'entrada',
          description: `Entrada de venda fiado`,
          amount: paidAmount,
          paymentMethod: 'Fiado',
          origin: 'venda',
          referenceId: newSale.id
        };
        setMovements(prev => [movement, ...prev]);
        setCashRegister(prev => ({ ...prev, currentBalance: prev.currentBalance + paidAmount }));
      }
    } else if (newSale.paymentMethod === 'Farmácia Popular') {
      // Don't add to cash register immediately, it's a government repasse
      // We still record the movement but with farmacia_popular origin so we can filter it
      const movement: CashMovement = {
        id: Math.random().toString(36).substr(2, 9),
        date: newSale.date,
        type: 'entrada',
        description: `Dispensa Farmácia Popular`,
        amount: newSale.total,
        paymentMethod: 'Farmácia Popular',
        origin: 'farmacia_popular',
        referenceId: newSale.id
      };
      setMovements(prev => [movement, ...prev]);
      // Balance is NOT updated
    } else {
      // Add to cash movement
      const movement: CashMovement = {
        id: Math.random().toString(36).substr(2, 9),
        date: newSale.date,
        type: 'entrada',
        description: `Venda realizada`,
        amount: newSale.total,
        paymentMethod: newSale.paymentMethod,
        origin: 'venda',
      };
      setMovements(prev => [movement, ...prev]);
      setCashRegister(prev => ({ ...prev, currentBalance: prev.currentBalance + newSale.total }));
    }

    setSales(prev => [newSale, ...prev]);

    // Register inventory movements for each item
    newSale.items.forEach(item => {
      addInventoryMovement({
        productId: item.productId,
        productName: item.productName,
        type: 'Saída',
        quantity: item.quantity,
        notes: `Venda ${newSale.id}`
      });
    });

    return newSale;
  };

  const updateSale = (updated: Sale) => {
    setSales(prev => {
      const oldSale = prev.find(s => s.id === updated.id);
      
      // Handle Farmácia Popular payment status change
      if (oldSale?.paymentMethod === 'Farmácia Popular' && 
          oldSale.farmaciaPopular?.governmentPaymentStatus === 'pendente' && 
          updated.farmaciaPopular?.governmentPaymentStatus === 'recebido') {
        
        // When received, update the cash register
        const movement: CashMovement = {
          id: Math.random().toString(36).substr(2, 9),
          date: new Date().toISOString(),
          type: 'entrada',
          description: `Repasse Recebido: Dispensa #${updated.id}`,
          amount: updated.total,
          paymentMethod: 'Pix', // Usually government pays via transfer
          origin: 'farmacia_popular',
          referenceId: updated.id
        };
        
        setMovements(m => [movement, ...m]);
        setCashRegister(c => ({
          ...c,
          currentBalance: c.currentBalance + updated.total
        }));
      }

      return prev.map(s => s.id === updated.id ? updated : s);
    });
  };

  const addBatch = (productId: string, batchData: Omit<ProductBatch, 'id' | 'status' | 'productId'>) => {
    const product = products.find(p => p.id === productId);
    if (!product) return;

    const newBatch: ProductBatch = {
      ...batchData,
      productId,
      id: Math.random().toString(36).substr(2, 9),
      status: 'ativo'
    };

    setProducts(prev => prev.map(p => {
      if (p.id === productId) {
        const updatedBatches = [...(p.batches || []), newBatch];
        return updateProductState({ ...p, batches: updatedBatches });
      }
      return p;
    }));

    addInventoryMovement({
      productId,
      productName: product.name,
      type: 'Entrada',
      quantity: batchData.availableQuantity,
      batchNumber: batchData.batchNumber,
      notes: 'Entrada manual de lote'
    });
  };

  const addInventoryMovement = (data: Omit<InventoryMovement, 'id' | 'date' | 'user'>) => {
    const movement: InventoryMovement = {
      ...data,
      id: Math.random().toString(36).substr(2, 9),
      date: new Date().toISOString(),
      user: currentUser.name
    };
    setInventoryMovements(prev => [movement, ...prev]);
  };

  const updateProductState = (product: Product): Product => {
    const totalStock = (product.batches || []).reduce((acc, b) => {
      const currentQty = b.availableQuantity !== undefined ? b.availableQuantity : b.quantity;
      return acc + (b.status !== 'vencido' ? currentQty : 0);
    }, 0);
    
    // Earliest expiry
    const validBatches = (product.batches || []).filter(b => b.status !== 'esgotado');
    const earliestExpiry = validBatches.length > 0 && validBatches[0].expirationDate
      ? validBatches.reduce((min, b) => (b.expirationDate && new Date(b.expirationDate) < new Date(min!)) ? b.expirationDate : min, validBatches[0].expirationDate)
      : undefined;

    const isExpired = earliestExpiry ? new Date(earliestExpiry) < new Date() : false;
    
    let status: Product['status'] = 'ativo';
    if (isExpired) status = 'vencido';
    else if (totalStock === 0) status = 'atencao';
    else if (totalStock <= product.minStock) status = 'estoque_baixo';

    return {
      ...product,
      status
    };
  };

  const updateBatch = (productId: string, updatedBatch: ProductBatch) => {
    setProducts(prev => prev.map(p => {
      if (p.id === productId) {
        return {
          ...p,
          batches: (p.batches || []).map(b => b.id === updatedBatch.id ? updatedBatch : b)
        };
      }
      return p;
    }));
  };

  const deleteBatch = (productId: string, batchId: string) => {
    setProducts(prev => prev.map(p => {
      if (p.id === productId) {
        return {
          ...p,
          batches: (p.batches || []).filter(b => b.id !== batchId)
        };
      }
      return p;
    }));
  };

  const addCashMovement = (type: 'entrada' | 'saída', description: string, amount: number, method: any) => {
    const movement: CashMovement = {
      id: Math.random().toString(36).substr(2, 9),
      date: new Date().toISOString(),
      type,
      description,
      amount,
      paymentMethod: method,
      origin: 'manual',
    };
    setMovements(prev => [movement, ...prev]);
    setCashRegister(prev => ({
      ...prev,
      currentBalance: type === 'entrada' ? prev.currentBalance + amount : prev.currentBalance - amount
    }));
  };

  const registerCustomerPayment = (customerId: string, amount: number, method: PaymentMethod = 'Dinheiro') => {
    const date = new Date().toISOString();
    const customer = customers.find(c => c.id === customerId);
    if (!customer) return null;

    const previousDebt = customer.pendingAmount;
    const remainingDebt = Math.max(0, previousDebt - amount);
    const isTotalPayment = amount >= previousDebt;

    const affectedSales: any[] = [];
    let remainingAmountTotal = amount;

    // Pre-calculate affected sales (naive FIFO)
    const sortedSales = [...sales]
      .filter(s => s.customerId === customerId && (s.status === 'pendente' || s.status === 'pago_parcial'))
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    for (const sale of sortedSales) {
      if (remainingAmountTotal <= 0) break;
      
      const previousStatus = sale.status;
      const currentRemaining = sale.remainingAmount !== undefined ? sale.remainingAmount : sale.total;
      const currentPaid = sale.paidAmount !== undefined ? sale.paidAmount : 0;
      
      let amountApplied = 0;
      let newStatus = sale.status;

      if (remainingAmountTotal >= currentRemaining) {
        amountApplied = currentRemaining;
        remainingAmountTotal -= currentRemaining;
        newStatus = 'pago';
      } else {
        amountApplied = remainingAmountTotal;
        remainingAmountTotal = 0;
        newStatus = 'pago_parcial';
      }

      affectedSales.push({
        saleId: sale.id,
        amountApplied,
        previousStatus,
        newStatus,
        newPaidAmount: currentPaid + amountApplied,
        newRemainingAmount: currentRemaining - amountApplied
      });
    }

    const createdPayment: CustomerPayment = {
      id: 'pg_' + Math.random().toString(36).substr(2, 9),
      customerId,
      clientName: customer.name,
      date,
      amount,
      previousDebt,
      remainingDebt,
      paymentMethod: method,
      operator: currentUser.name,
      status: isTotalPayment ? 'pago' : 'parcial',
      affectedSales
    };
    
    // 1. Update Customer
    setCustomers(prev => prev.map(c => {
      if (c.id === customerId) {
        return { ...c, pendingAmount: remainingDebt, totalPaid: (c.totalPaid || 0) + amount };
      }
      return c;
    }));

    // 2. Add to history
    setCustomerPayments(prev => [createdPayment, ...prev]);

    // 3. Update Sales
    setSales(prev => prev.map(sale => {
      const affected = affectedSales.find(as => as.saleId === sale.id);
      if (affected) {
        return { 
          ...sale, 
          status: affected.newStatus,
          paidAmount: affected.newPaidAmount,
          remainingAmount: affected.newRemainingAmount
        };
      }
      return sale;
    }));

    // 4. Update Cash Movement
    const movement: CashMovement = {
      id: Math.random().toString(36).substr(2, 9),
      date,
      type: 'entrada',
      description: `Recebimento de dívida — ${createdPayment.clientName}`,
      amount,
      paymentMethod: method,
      origin: 'pagamento_cliente',
      referenceId: createdPayment.id
    };
    
    setMovements(prev => [movement, ...prev]);
    setCashRegister(prev => ({ 
      ...prev, 
      currentBalance: prev.currentBalance + amount 
    }));

    return createdPayment;
  };

  const updateProduct = (updated: Product) => {
    setProducts(prev => prev.map(p => p.id === updated.id ? updated : p));
  };
  
  const addProduct = (product: Product | Omit<Product, 'id'>) => {
    const newProduct = 'id' in product ? product : { ...product, id: Math.random().toString(36).substr(2, 9) };
    setProducts(prev => [...prev, newProduct]);
    return newProduct;
  };

  const deleteProduct = (id: string) => {
    setProducts(prev => prev.filter(p => p.id !== id));
  };

  const addCustomer = (customer: Omit<Customer, 'id' | 'createdAt' | 'pendingAmount'>) => {
    const newCustomer: Customer = {
      ...customer,
      id: Math.random().toString(36).substr(2, 9),
      createdAt: new Date().toISOString(),
      pendingAmount: 0,
      status: 'ativo'
    };
    setCustomers(prev => [...prev, newCustomer]);
    return newCustomer;
  };

  const updateCustomer = (updated: Customer) => {
    setCustomers(prev => prev.map(c => c.id === updated.id ? updated : c));
  };

  const deleteCustomer = (id: string) => {
    setCustomers(prev => prev.filter(c => c.id !== id));
  };

  const addInvoice = (invoice: InvoiceImport) => {
    setInvoices(prev => [invoice, ...prev]);
  };

  const deleteInvoice = (id: string) => {
    setInvoices(prev => prev.filter(inv => inv.id !== id));
  };

  const addRecipe = (recipe: Omit<Recipe, 'id' | 'status'> & Partial<Pick<Recipe, 'id' | 'status'>>) => {
    const expiry = new Date(recipe.expirationDate);
    const today = new Date();
    const diffDays = Math.ceil((expiry.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    
    let status: Recipe['status'] = 'valida';
    if (diffDays < 0) status = 'vencida';
    else if (diffDays <= 30) status = 'vencendo';

    const newRecipe: Recipe = {
      ...recipe,
      id: Math.random().toString(36).substr(2, 9),
      status
    };
    setRecipes(prev => [newRecipe, ...prev]);
    return newRecipe;
  };

  const updateRecipe = (updated: Recipe) => {
    setRecipes(prev => prev.map(r => r.id === updated.id ? updated : r));
  };

  const deleteRecipe = (id: string) => {
    setRecipes(prev => prev.filter(r => r.id !== id));
  };

  const addStockEntry = (data: {
    productId: string;
    productName?: string;
    batchNumber: string;
    quantity: number;
    unitPurchase?: string;
    unitSale?: string;
    conversionFactor?: number;
    expirationDate: string;
    entryDate: string;
    supplier: string;
    totalCost: number;
    notes?: string;
  }) => {
    setProducts(prev => {
      const product = prev.find(p => p.id === data.productId);
      if (!product) return prev;

      const conversionFactor = data.conversionFactor || product.conversionFactor || 1;
      const finalQuantity = data.quantity * conversionFactor;
      const costPerUnit = data.totalCost / finalQuantity;

      const newBatch: ProductBatch = {
        id: Math.random().toString(36).substr(2, 9),
        productId: data.productId,
        batchNumber: data.batchNumber,
        quantity: finalQuantity, // Deprecated
        availableQuantity: finalQuantity,
        purchasedQuantity: data.quantity,
        purchaseUnit: data.unitPurchase || product.purchaseUnit || 'Unidade',
        saleUnit: data.unitSale || product.saleUnit || 'Unidade',
        conversionFactor: conversionFactor,
        entryDate: data.entryDate,
        expirationDate: data.expirationDate,
        totalCost: data.totalCost,
        unitCost: costPerUnit,
        costPrice: costPerUnit, // Deprecated
        supplier: data.supplier,
        notes: data.notes,
        status: 'ativo'
      };

      return prev.map(p => {
        if (p.id === data.productId) {
          const updatedBatches = [...(p.batches || []), newBatch];
          return updateProductState({ ...p, batches: updatedBatches });
        }
        return p;
      });
    });

    // Use passed name or lookup from current state
    const resolvedProduct = products.find(p => p.id === data.productId);
    const resolvedName = data.productName || resolvedProduct?.name || 'Produto Importado';
    const resolvedFactor = data.conversionFactor || resolvedProduct?.conversionFactor || 1;
    
    addInventoryMovement({
      productId: data.productId,
      productName: resolvedName,
      type: 'Entrada',
      quantity: data.quantity * resolvedFactor,
      batchNumber: data.batchNumber,
      notes: `Entrada: ${data.quantity} un (Fator: ${resolvedFactor}). ${data.notes || ''}`.trim()
    });
  };

  return {
    products,
    customers,
    sales,
    customerPayments,
    movements,
    cashRegister,
    currentUser,
    inventoryMovements,
    invoices,
    recipes,
    addInventoryMovement,
    addStockEntry,
    addSale,
    updateSale,
    addCashMovement,
    registerCustomerPayment,
    updateProduct,
    addProduct,
    deleteProduct,
    addBatch,
    updateBatch,
    deleteBatch,
    addCustomer,
    updateCustomer,
    deleteCustomer,
    addInvoice,
    deleteInvoice,
    addRecipe,
    updateRecipe,
    deleteRecipe,
    setCustomers,
    settings,
    setSettings,
    persistence: {
      mode: isFirebaseConfigured ? 'firebase' : 'localStorage',
      firebaseStoreId
    }
  };
}
