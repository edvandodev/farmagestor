import { useMemo } from 'react';
import type { PricePlan } from '../lib/priceImport';
import { createAccountLocalStore } from '../lib/localStore';
import { accountStoreId } from '../lib/accountScope';
import { deductStock, refreshProduct, availableStock, batchQuantity, localDate, minimumStock, money, requireNumber, validDate } from '../lib/stock';
import { prepareInvoiceImport } from '../lib/invoiceImport';
import { pendingFiadoBalance, splitFiadoRefund } from '../lib/cashflow';
import type { InvoiceDraft } from '../lib/nfe';
import { Product, ProductBatch, Customer, Sale, CashMovement, CashRegister, CustomerPayment, PaymentMethod, InventoryMovement, InvoiceImport, Recipe, PayableAccount, PayableAttachment, PayableStatus } from '../types';
import { isFirebaseConfigured } from '../lib/firebase';
import type { User } from 'firebase/auth';
import { createId } from '../lib/id';
import { usePersistentState } from './usePersistentState';
import { closingCodec, closingCutoff, closingDay, dueClosingDay, summarizeDay, type DailyClosing } from '../lib/dailyClosing';
import type { SignedDebtStatement } from '../types';

const defaultSettings = { 
  pharmacyName: 'FarmaGestor',
  cnpj: '',
  address: '',
  phone: '',
  email: '',
  defaultStartPage: 'vendas',
  cardFees: {
    credit: 0,
    debit: 0
  }
};

export function useSystem(account: User) {
  const uid = account.uid;
  const localStore = useMemo(() => createAccountLocalStore(uid), [uid]);

  const [products, setProducts] = usePersistentState<Product[]>(uid, localStore, 'farmagestor_products', []);
  const [customers, setCustomers] = usePersistentState<Customer[]>(uid, localStore, 'farmagestor_customers', []);
  const [customerPayments, setCustomerPayments, paymentsSync] = usePersistentState<CustomerPayment[]>(uid, localStore, 'farmagestor_customer_payments', []);
  const [signedDebtStatements, setSignedDebtStatements] = usePersistentState<SignedDebtStatement[]>(uid, localStore, 'farmagestor_signed_debt_statements', []);
  const [sales, setSales, salesSync] = usePersistentState<Sale[]>(uid, localStore, 'farmagestor_sales', []);
  const [movements, setMovements, movementsSync] = usePersistentState<CashMovement[]>(uid, localStore, 'farmagestor_movements', []);
  const [inventoryMovements, setInventoryMovements] = usePersistentState<InventoryMovement[]>(uid, localStore, 'farmagestor_inventory_movements', []);
  const [invoices, setInvoices] = usePersistentState<InvoiceImport[]>(uid, localStore, 'farmagestor_invoices', []);
  const [recipes, setRecipes] = usePersistentState<Recipe[]>(uid, localStore, 'farmagestor_recipes', []);
  const [payables, setPayables, payablesSync] = usePersistentState<PayableAccount[]>(uid, localStore, 'farmagestor_payables', []);
  const [settingsState, setSettingsState] = usePersistentState(uid, localStore, 'farmagestor_settings', defaultSettings);
  const [cashRegister, setCashRegister, cashSync] = usePersistentState<CashRegister>(uid, localStore, 'farmagestor_cash', { isOpen: false, currentBalance: 0, initialBalance: 0 });
  const [dailyClosings, setDailyClosings] = usePersistentState<DailyClosing[]>(uid, localStore, 'farmagestor_daily_closings', [], closingCodec);
  const [whatsAppRecipient, setWhatsAppRecipient, recipientSync] = usePersistentState<string | null>(uid, localStore, 'farmagestor_whatsapp_recipient', null);
  const financialSync = [salesSync, movementsSync, paymentsSync, payablesSync, cashSync];
  const dailySync = {
    at: financialSync.flatMap(state => state.confirmedAt ? [state.confirmedAt] : []).sort().at(-1) ?? null,
    pending: financialSync.some(state => state.hasPending),
    ready: !isFirebaseConfigured || financialSync.every(state => state.confirmedAt),
  };
  const currentUser = { name: account.displayName || account.email || 'Operador' };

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
    const now = new Date();
    const today = closingDay(now);
    const enabledAt = localStore.get('desktop_daily_closing_enabled_at', '');
    if ((enabledAt && dueClosingDay(now, enabledAt) === today)
        || localStore.get('farmagestor_daily_closings', dailyClosings).some(closing => closing.id === today)) {
      throw new Error('O caixa de hoje encerrou às 19:00. Novas vendas podem ser registradas no próximo dia.');
    }
    const stock = deductStock(localStore.get('farmagestor_products', products), saleData.items);
    const subtotal = money(stock.items.reduce((sum, item) => sum + item.totalPrice, 0));
    const discount = money(requireNumber(saleData.discount ?? 0, 'Desconto'));
    const fee = money(requireNumber(saleData.fee ?? 0, 'Taxa'));
    if (discount > subtotal) throw new Error('Desconto maior que o subtotal.');
    const total = money(subtotal - discount + fee);
    requireNumber(saleData.total, 'Total');
    if (Math.abs(total - saleData.total) > 0.02) throw new Error('O total da venda mudou. Confira o carrinho.');
    const isCredit = saleData.paymentMethod === 'Fiado';
    const isFP = saleData.paymentMethod === 'Farmácia Popular';
    const fpCustomerSupplement = isFP ? money(requireNumber(saleData.farmaciaPopular?.customerSupplement ?? 0, 'Complemento do cliente')) : 0;
    const fpSupplementPaymentMethod = saleData.farmaciaPopular?.customerSupplementPaymentMethod;
    const validSupplementMethods: PaymentMethod[] = ['Dinheiro', 'Pix', 'Débito', 'Crédito'];
    if (isFP && fpCustomerSupplement > 0 && !validSupplementMethods.includes(fpSupplementPaymentMethod as PaymentMethod)) {
      throw new Error('Informe uma forma de pagamento válida para o complemento do cliente.');
    }
    const customer = localStore.get('farmagestor_customers', customers).find(c => c.id === saleData.customerId);
    if ((isCredit || isFP) && !customer) throw new Error('Selecione um cliente válido.');
    if (isFP && !customer?.isFarmaciaPopular) throw new Error('Cliente não cadastrado na Farmácia Popular.');
    if (isFP && stock.items.some(i => !localStore.get('farmagestor_products', products).find(p => p.id === i.productId)?.isFarmaciaPopular)) throw new Error('Há produto fora do programa no carrinho.');
    const paid = isCredit ? money(requireNumber(saleData.paidAmount ?? 0, 'Entrada')) : isFP ? 0 : total;
    if (paid > total) throw new Error('A entrada não pode superar o total.');
    if (saleData.paymentMethod === 'Dinheiro' && saleData.receivedAmount !== undefined && saleData.receivedAmount < total) throw new Error('Valor recebido insuficiente.');
    const remaining = money(total - paid);
    const newSale: Sale = {
      ...saleData, items: stock.items, stockAllocations: stock.allocations, subtotal, discount, fee, total,
      id: createId('venda'), date: now.toISOString(), responsible: currentUser.name,
      paidAmount: paid, remainingAmount: remaining,
      status: remaining === 0 ? 'pago' : paid > 0 ? 'pago_parcial' : 'pendente',
      ...(isCredit ? { amountPaidNow: paid, creditAmount: remaining } : {}),
      ...(isFP ? { farmaciaPopular: {
        ...saleData.farmaciaPopular!,
        customerSupplement: fpCustomerSupplement,
        customerSupplementPaymentMethod: fpCustomerSupplement > 0 ? fpSupplementPaymentMethod : undefined,
      } } : {}),
      ...(saleData.paymentMethod === 'Dinheiro' ? { change: money((saleData.receivedAmount ?? total) - total) } : {})
    };
    setProducts(stock.products);

    // 2. Update Cash or Customer Debt
    if (newSale.paymentMethod === 'Fiado') {
      const paidAmount = Math.max(0, newSale.paidAmount || 0);
      const remainingAmount = Math.max(0, newSale.remainingAmount ?? newSale.total);
      if (newSale.customerId) {
        setCustomers(prev => prev.map(c => {
          if (c.id === newSale.customerId) {
            return {
              ...c,
              pendingAmount: money(c.pendingAmount + remainingAmount),
              totalPaid: money((c.totalPaid || 0) + paidAmount)
            };
          }
          return c;
        }));
      }
      if (paidAmount > 0) {
        const movement: CashMovement = {
          id: createId('mov'),
          date: newSale.date,
          type: 'entrada',
          description: `Entrada de venda a prazo`,
          amount: money(paidAmount - Number(newSale.change || 0)),
          paymentMethod: newSale.fiadoEntryPaymentMethod ?? 'Fiado',
          origin: 'venda',
          referenceId: newSale.id
        };
        setMovements(prev => [movement, ...prev]);
        setCashRegister(prev => ({ ...prev, currentBalance: money(prev.currentBalance + paidAmount - Number(newSale.change || 0)) }));
      }
    } else if (newSale.paymentMethod === 'Farmácia Popular') {
      // Don't add to cash register immediately, it's a government repasse
      // We still record the movement but with farmacia_popular origin so we can filter it
      const movement: CashMovement = {
        id: createId('mov'),
        date: newSale.date,
        type: 'entrada',
        description: `Dispensa Farmácia Popular`,
        amount: newSale.total,
        paymentMethod: 'Farmácia Popular',
        origin: 'farmacia_popular',
        referenceId: newSale.id
      };
      setMovements(prev => [movement, ...prev]);
      if (fpCustomerSupplement > 0) {
        const supplementMovement: CashMovement = {
          id: createId('mov'),
          date: newSale.date,
          type: 'entrada',
          description: `Complemento do cliente - Venda ${newSale.id}`,
          amount: fpCustomerSupplement,
          paymentMethod: fpSupplementPaymentMethod,
          origin: 'venda',
          referenceId: newSale.id,
        };
        setMovements(prev => [supplementMovement, ...prev]);
        setCashRegister(prev => ({ ...prev, currentBalance: money(prev.currentBalance + fpCustomerSupplement) }));
      }
      // The government repasse does not change cash until it is received.
    } else {
      // Add to cash movement
      const movement: CashMovement = {
        id: createId('mov'),
        date: newSale.date,
        type: 'entrada',
        description: `Venda realizada`,
        amount: newSale.total,
        paymentMethod: newSale.paymentMethod,
        origin: 'venda',
        referenceId: newSale.id,
      };
      setMovements(prev => [movement, ...prev]);
      setCashRegister(prev => ({ ...prev, currentBalance: money(prev.currentBalance + newSale.total) }));
    }

    setCashRegister(prev => prev.isOpen ? prev : { ...prev, isOpen: true, openedAt: newSale.date, closedAt: undefined });
    setSales(prev => [newSale, ...prev]);

    // Register each deducted lot so later returns can identify the exact source.
    newSale.items.forEach(item => {
      stock.allocations.filter(allocation => allocation.productId === item.productId).forEach(allocation => {
        const batch = stock.products.find(product => product.id === item.productId)?.batches.find(candidate => candidate.id === allocation.batchId);
        addInventoryMovement({ productId: item.productId, productName: item.productName, type: 'Saída', quantity: allocation.quantity,
          batchId: allocation.batchId, batchNumber: batch?.batchNumber, notes: `Venda ${newSale.id}` });
      });
    });

    return newSale;
  };

  const updateSale = (updated: Sale) => {
    const old = localStore.get('farmagestor_sales', sales).find(s => s.id === updated.id);
    if (!old) throw new Error('Venda não encontrada.');
    if (JSON.stringify(old.items) !== JSON.stringify(updated.items) || old.total !== updated.total || old.paymentMethod !== updated.paymentMethod || old.customerId !== updated.customerId) {
      throw new Error('Itens, cliente e valores de uma venda registrada não podem ser alterados.');
    }
    if (updated.status === 'cancelado' && old.status !== 'cancelado') throw new Error('Cancelamento exige estorno de estoque e pagamento; não altere apenas o status.');
    updated = { ...old, farmaciaPopular: updated.farmaciaPopular };
    if (old.paymentMethod === 'Farmácia Popular') {
      const wasReceived = old.farmaciaPopular?.governmentPaymentStatus === 'recebido';
      const received = updated.farmaciaPopular?.governmentPaymentStatus === 'recebido';
      if (wasReceived !== received) {
        const amount = old.total;
        const movement: CashMovement = { id: createId('mov'), date: new Date().toISOString(), type: received ? 'entrada' : 'saída',
          description: received ? 'Repasse Recebido: ' + old.id : 'Estorno de repasse: ' + old.id,
          amount, paymentMethod: 'Pix', origin: 'farmacia_popular', referenceId: old.id };
        setMovements(prev => [movement, ...prev]);
        setCashRegister(prev => ({ ...prev, currentBalance: money(prev.currentBalance + (received ? amount : -amount)) }));
        updated = { ...updated, paidAmount: received ? amount : 0, remainingAmount: received ? 0 : amount, status: received ? 'pago' : 'pendente' };
      }
    }
    setSales(prev => prev.map(s => s.id === updated.id ? updated : s));
  };

  const importInvoice = (draft: InvoiceDraft) => {
    const result = prepareInvoiceImport(draft, localStore.get('farmagestor_products', products), localStore.get('farmagestor_invoices', invoices), currentUser.name);
    setProducts(result.products);
    setInventoryMovements(prev => [...result.movements, ...prev]);
    setInvoices(prev => [result.invoice, ...prev]);
    return result.invoice;
  };

  const addBatch = (productId: string, batchData: Partial<Omit<ProductBatch, 'id' | 'status' | 'productId'>>) => {
    const product = localStore.get<Product[]>('farmagestor_products', products).find(p => p.id === productId);
    if (!product) throw new Error('Produto não encontrado.');

    const purchasedQuantity = batchData.purchasedQuantity ?? batchData.purchaseQuantity ?? batchData.quantity ?? 0;
    const conversionFactor = requireNumber(batchData.conversionFactor ?? product.conversionFactor ?? 1, 'Fator de conversão', true);
    const availableQuantity = batchData.availableQuantity ?? ((batchData.quantity ?? purchasedQuantity) * conversionFactor);
    const totalCost = batchData.totalCost ?? ((batchData.costPrice || 0) * availableQuantity);

    requireNumber(availableQuantity, 'Quantidade do lote', true);
    if (!Number.isInteger(availableQuantity)) throw new Error('Use unidades inteiras de venda.');
    requireNumber(totalCost, 'Custo total');
    if (batchData.expirationDate && !validDate(batchData.expirationDate)) throw new Error('Validade inválida.');
    const newBatch: ProductBatch = {
      ...batchData,
      productId,
      id: createId('lote'),
      quantity: availableQuantity,
      availableQuantity,
      purchasedQuantity,
      purchaseQuantity: purchasedQuantity,
      batchQuantity: batchData.batchQuantity ?? purchasedQuantity,
      manufactureDate: batchData.manufactureDate,
      purchaseUnit: batchData.purchaseUnit || product.purchaseUnit || 'Unidade',
      saleUnit: batchData.saleUnit || product.saleUnit || 'Unidade',
      conversionFactor,
      unitsPerPackage: conversionFactor,
      totalCost,
      unitCost: batchData.unitCost ?? (availableQuantity > 0 ? totalCost / availableQuantity : 0),
      costPrice: batchData.costPrice ?? (availableQuantity > 0 ? totalCost / availableQuantity : 0),
      entryDate: batchData.entryDate || new Date().toISOString().split('T')[0],
      expirationDate: batchData.expirationDate || '',
      status: 'ativo'
    } as ProductBatch;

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
      quantity: availableQuantity,
      batchNumber: batchData.batchNumber,
      notes: 'Entrada manual de lote'
    });
  };

  const addInventoryMovement = (data: Omit<InventoryMovement, 'id' | 'date' | 'user'> & { date?: string }) => {
    const movement: InventoryMovement = {
      ...data,
      id: createId('mov'),
      date: data.date || new Date().toISOString(),
      user: currentUser.name
    };
    setInventoryMovements(prev => [movement, ...prev]);
  };

  const registerLoss = (data: { productId: string; batchId: string; quantity: number; reason: 'vencimento' | 'avaria' | 'furto' | 'ajuste'; notes?: string; date: string }) => {
    const qty = requireNumber(data.quantity, 'Quantidade', true);
    if (!Number.isInteger(qty)) throw new Error('Use unidades inteiras de venda.');
    if (!validDate(data.date)) throw new Error('Informe uma data válida.');
    const product = localStore.get<Product[]>('farmagestor_products', products).find(p => p.id === data.productId);
    const batch = product?.batches.find(b => b.id === data.batchId);
    if (!product || !batch) throw new Error('Selecione um lote válido para este produto.');
    if (batchQuantity(batch) < qty) throw new Error('A quantidade supera o saldo disponível deste lote.');
    if (data.reason === 'vencimento' && !batch.expirationDate) throw new Error('Para registrar vencimento, selecione um lote com validade cadastrada.');
    const remaining = batchQuantity(batch) - qty;
    const changed = product.batches.map(b => b.id === batch.id ? { ...b, quantity: remaining, availableQuantity: remaining, status: remaining ? b.status : 'esgotado' as const } : b);
    setProducts(prev => prev.map(p => p.id === product.id ? refreshProduct({ ...p, batches: changed }) : p));
    addInventoryMovement({ productId: product.id, productName: product.name, batchId: batch.id, batchNumber: batch.batchNumber,
      type: data.reason === 'vencimento' ? 'Vencimento' : 'Perda', quantity: qty, date: new Date(data.date + 'T12:00:00').toISOString(),
      notes: `${data.reason}${data.notes ? ` — ${data.notes}` : ''}` });
  };

  const refundSale = (saleId: string, data: { reason: string; items: Array<{ productId: string; quantity: number }>; batchSelections?: Record<string, string>; refundAmount: number; paymentMethod?: PaymentMethod }) => {
    const allSales = localStore.get<Sale[]>('farmagestor_sales', sales);
    const sale = allSales.find(s => s.id === saleId);
    if (!sale) throw new Error('Venda não encontrada.');
    const reason = data.reason.trim();
    if (!data.items.length) throw new Error('Selecione ao menos um item para estornar.');
    if (sale.status === 'cancelado') throw new Error('Esta venda já foi cancelada.');
    const already = new Map<string, number>();
    for (const refund of sale.refunds || []) for (const item of refund.items) already.set(item.productId, (already.get(item.productId) || 0) + item.quantity);
    const requested = new Map<string, number>();
    for (const item of data.items) {
      const qty = requireNumber(item.quantity, 'Quantidade', true);
      if (!Number.isInteger(qty)) throw new Error('Use unidades inteiras de venda.');
      requested.set(item.productId, (requested.get(item.productId) || 0) + qty);
    }
    let productsNow = localStore.get<Product[]>('farmagestor_products', products);
    const allocationsToReturn: Array<{ product: Product; batchId: string; quantity: number }> = [];
    for (const [productId, qty] of requested) {
      const item = sale.items.find(i => i.productId === productId);
      if (!item || qty + (already.get(productId) || 0) > item.quantity) throw new Error(`Quantidade inválida para ${item?.productName || 'produto'}.`);
      const original = (sale.stockAllocations || []).filter(a => a.productId === productId);
      const previousReturned = new Map<string, number>();
      for (const refund of sale.refunds || []) for (const allocation of refund.allocations || []) if (allocation.productId === productId) previousReturned.set(allocation.batchId, (previousReturned.get(allocation.batchId) || 0) + allocation.quantity);
      if (!original.length) {
        const batchId = data.batchSelections?.[productId];
        if (!batchId) throw new Error(`A venda antiga não identifica o lote de ${item.productName}. Selecione o lote manualmente antes de confirmar.`);
        const product = productsNow.find(p => p.id === productId);
        const batch = product?.batches.find(b => b.id === batchId);
        if (!product || !batch) throw new Error(`Lote inválido para ${item.productName}.`);
        allocationsToReturn.push({ product, batchId, quantity: qty });
      } else {
        const previouslyRefunded = [...previousReturned.values()].reduce((sum, value) => sum + value, 0);
        let left = qty;
        for (const allocation of original) {
          const refundable = allocation.quantity - (previousReturned.get(allocation.batchId) || 0);
          const returned = Math.min(left, refundable);
          if (returned > 0) {
            const product = productsNow.find(p => p.id === productId);
            if (!product?.batches.some(b => b.id === allocation.batchId)) throw new Error(`O lote original de ${item.productName} não existe mais. Não é possível devolver com segurança.`);
            allocationsToReturn.push({ product, batchId: allocation.batchId, quantity: returned });
            left -= returned;
          }
        }
        if (left > 0 || previouslyRefunded + qty > item.quantity) throw new Error(`As alocações de lote de ${item.productName} não permitem esta devolução.`);
      }
    }
    const refundAmount = money(requireNumber(data.refundAmount, 'Valor devolvido'));
    const itemAmount = money([...requested].reduce((sum, [id, qty]) => {
      const item = sale.items.find(i => i.productId === id)!;
      return sum + item.totalPrice / item.quantity * qty;
    }, 0));
    const previousRefund = money((sale.refunds || []).reduce((sum, refund) => sum + refund.amount, 0));
    const remainingValue = Math.max(0, money(sale.total - previousRefund));
    const allItemsReturned = sale.items.every(item => (already.get(item.productId) || 0) + (requested.get(item.productId) || 0) >= item.quantity);
    const refundLimit = allItemsReturned ? remainingValue : Math.min(itemAmount, remainingValue);
    if (refundAmount > refundLimit) throw new Error('O valor devolvido supera o saldo permitido para este estorno.');
    const isFiado = sale.paymentMethod === 'Fiado';
    const originalPaid = sale.paymentMethod === 'Farmácia Popular' && sale.farmaciaPopular?.governmentPaymentStatus !== 'recebido' ? 0 : sale.total;
    const paidBalance = Math.max(0, money(originalPaid - previousRefund));
    const refundSplit = isFiado ? splitFiadoRefund(sale, refundAmount) : {
      returnedCredit: 0,
      cashRefund: Math.min(refundAmount, paidBalance),
      paidBalance,
    };
    const { cashRefund, returnedCredit } = refundSplit;
    if (cashRefund > 0 && !data.paymentMethod) throw new Error('Escolha a forma de devolução do valor recebido.');
    const now = new Date().toISOString();
    const id = createId('estorno');
    const allocations = allocationsToReturn.map(a => ({ productId: a.product.id, batchId: a.batchId, quantity: a.quantity }));
    const totalsByBatch = new Map<string, number>();
    for (const allocation of allocations) totalsByBatch.set(`${allocation.productId}:${allocation.batchId}`, (totalsByBatch.get(`${allocation.productId}:${allocation.batchId}`) || 0) + allocation.quantity);
    productsNow = productsNow.map(product => {
      let changed = false;
      const batches = product.batches.map(batch => {
        const qty = totalsByBatch.get(`${product.id}:${batch.id}`);
        if (!qty) return batch;
        changed = true;
        const nextQty = batchQuantity(batch) + qty;
        return { ...batch, quantity: nextQty, availableQuantity: nextQty, status: 'ativo' as const };
      });
      return changed ? refreshProduct({ ...product, batches }) : product;
    });
    setProducts(productsNow);
    for (const allocation of allocations) {
      const batch = productsNow.find(p => p.id === allocation.productId)!.batches.find(b => b.id === allocation.batchId)!;
      const item = sale.items.find(i => i.productId === allocation.productId)!;
      addInventoryMovement({ productId: item.productId, productName: item.productName, batchId: batch.id, batchNumber: batch.batchNumber,
        type: 'Devolução', quantity: allocation.quantity, notes: `Estorno ${id} - venda ${sale.id}${reason ? `; ${reason}` : ''}` });
    }
    if (isFiado && sale.customerId) setCustomers(prev => prev.map(c => c.id === sale.customerId ? {
      ...c,
      pendingAmount: money(Math.max(0, c.pendingAmount - returnedCredit)),
      totalPaid: money(Math.max(0, (c.totalPaid || 0) - cashRefund)),
    } : c));
    if (cashRefund > 0) {
      const movement: CashMovement = { id: createId('mov'), date: now, type: 'saída', description: `Estorno da venda ${sale.id}${reason ? ` - ${reason}` : ''}`, amount: cashRefund, paymentMethod: data.paymentMethod, origin: 'estorno', referenceId: id };
      setMovements(prev => [movement, ...prev]);
      setCashRegister(prev => ({ ...prev, currentBalance: money(prev.currentBalance - cashRefund) }));
    }
    const refund = { id, date: now, reason, items: data.items, allocations, amount: refundAmount, paymentMethod: data.paymentMethod, cashImpact: -cashRefund, returnedCredit };
    const nextSale: Sale = {
      ...sale,
      refunds: [...(sale.refunds || []), refund],
      status: allItemsReturned ? 'cancelado' : 'estorno_parcial',
      paidAmount: money(Math.max(0, (isFiado ? refundSplit.paidBalance : Number(sale.paidAmount ?? originalPaid)) - cashRefund)),
      remainingAmount: money(Math.max(0, isFiado ? pendingFiadoBalance(sale) - returnedCredit : Number(sale.remainingAmount || 0) - (refundAmount - cashRefund))),
    };
    setSales(prev => prev.map(s => s.id === sale.id ? nextSale : s));
    return refund;
  };

  const updateProductState = refreshProduct;

  const updateBatch = (productId: string, updatedBatch: ProductBatch) => {
    const product = localStore.get('farmagestor_products', products).find(p => p.id === productId);
    const old = product?.batches.find(b => b.id === updatedBatch.id);
    if (!product || !old) throw new Error('Lote não encontrado.');
    const qty = requireNumber(updatedBatch.availableQuantity ?? updatedBatch.quantity, 'Saldo do lote');
    if (!Number.isInteger(qty)) throw new Error('O saldo deve usar unidades inteiras de venda.');
    requireNumber(updatedBatch.unitCost ?? updatedBatch.costPrice, 'Custo unitário');
    if (updatedBatch.expirationDate && !validDate(updatedBatch.expirationDate)) throw new Error('Validade inválida.');
    const updated = { ...updatedBatch, quantity: qty, availableQuantity: qty, purchasedQuantity: old.purchasedQuantity,
      purchaseQuantity: old.purchaseQuantity, totalCost: old.totalCost, status: qty === 0 ? 'esgotado' as const : 'ativo' as const };
    setProducts(prev => prev.map(p => p.id === productId ? refreshProduct({ ...p, batches: p.batches.map(b => b.id === updated.id ? updated : b) }) : p));
    const delta = qty - (old.availableQuantity ?? old.quantity);
    if (delta) addInventoryMovement({ productId, productName: product.name, type: 'Ajuste', quantity: delta,
      batchNumber: updated.batchNumber, notes: 'Ajuste manual de saldo disponível do lote' });
  };

  const deleteBatch = (productId: string, batchId: string) => {
    const product = localStore.get('farmagestor_products', products).find(p => p.id === productId);
    const batch = product?.batches.find(b => b.id === batchId);
    if (!product || !batch) throw new Error('Lote não encontrado.');
    if (localStore.get('farmagestor_sales', sales).some(s => s.stockAllocations?.some(a => a.batchId === batchId))) throw new Error('Lote usado em vendas: ajuste o saldo em vez de excluir.');
    const qty = batch.availableQuantity ?? batch.quantity;
    if (qty) addInventoryMovement({ productId, productName: product.name, type: 'Perda', quantity: qty, batchNumber: batch.batchNumber, notes: 'Exclusão manual de lote' });
    setProducts(prev => prev.map(p => p.id === productId ? refreshProduct({ ...p, batches: p.batches.filter(b => b.id !== batchId) }) : p));
  };

  const addCashMovement = (type: 'entrada' | 'saída', description: string, amount: number, method: any) => {
    amount = money(requireNumber(amount, 'Valor', true));
    if (!description.trim()) throw new Error('Informe a descrição do movimento.');
    const movement: CashMovement = {
      id: createId('mov'),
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
    const customer = localStore.get<Customer[]>('farmagestor_customers', customers).find(c => c.id === customerId);
    if (!customer) return null;

    requireNumber(amount, 'Valor recebido', true);
    amount = money(amount);
    if (method === 'Fiado' || method === 'Farmácia Popular') throw new Error('Escolha o meio de pagamento recebido.');
    if (amount > money(customer.pendingAmount)) throw new Error('O pagamento supera a dívida do cliente.');
    const previousDebt = money(customer.pendingAmount);
    const remainingDebt = money(Math.max(0, previousDebt - amount));
    const isTotalPayment = amount >= previousDebt;

    const affectedSales: any[] = [];
    let remainingAmountTotal = amount;

    // Pre-calculate affected sales (naive FIFO)
    const sortedSales = [...localStore.get<Sale[]>('farmagestor_sales', sales)]
      .filter(s => s.customerId === customerId && pendingFiadoBalance(s) > 0)
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    for (const sale of sortedSales) {
      if (remainingAmountTotal <= 0) break;
      
      const previousStatus = sale.status;
      const currentRemaining = money(pendingFiadoBalance(sale));
      const currentPaid = sale.paidAmount !== undefined ? sale.paidAmount : 0;
      
      let amountApplied = 0;
      let newStatus = sale.status;

      if (remainingAmountTotal >= currentRemaining) {
        amountApplied = currentRemaining;
        remainingAmountTotal = money(remainingAmountTotal - currentRemaining);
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
        newPaidAmount: money(currentPaid + amountApplied),
        newRemainingAmount: money(currentRemaining - amountApplied)
      });
    }

    const createdPayment: CustomerPayment = {
      id: createId('pg'),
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
      id: createId('mov'),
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
      currentBalance: money(prev.currentBalance + amount) 
    }));

    return createdPayment;
  };

  const updateProduct = (updated: Product) => {
    requireNumber(updated.salePrice, 'Preço de venda');
    const minStock = requireNumber(minimumStock(updated), 'Estoque mínimo');
    const old = localStore.get('farmagestor_products', products).find(p => p.id === updated.id);
    if (old && availableStock(old) > 0 && old.saleUnit !== updated.saleUnit) throw new Error('Não altere a unidade de venda com saldo em estoque.');
    setProducts(prev => prev.map(p => p.id === updated.id ? refreshProduct({ ...updated, minStock, batches: p.batches }) : p));
  };
  
  const addProduct = (product: Product | Omit<Product, 'id'>) => {
    if (!product.name?.trim()) throw new Error('Informe o nome do produto.');
    requireNumber(product.salePrice, 'Preço de venda');
    requireNumber(product.minStock, 'Estoque mínimo');
    const newProduct = refreshProduct({ saleType: 'normal', purchaseUnit: 'Unidade', saleUnit: 'Unidade', conversionFactor: 1, ...product,
      id: 'id' in product ? product.id : createId('produto'), minStockConfigured: true } as Product);
    setProducts(prev => [...prev, newProduct]);
    return newProduct;
  };

  const deleteProduct = (id: string) => {
    if (localStore.get('farmagestor_sales', sales).some(s => s.items.some(i => i.productId === id))) throw new Error('Produto com histórico de venda: desative o cadastro em vez de excluir.');
    if (localStore.get('farmagestor_products', products).find(p => p.id === id)?.batches.some(b => (b.availableQuantity ?? b.quantity) > 0)) throw new Error('Produto com saldo: ajuste os lotes antes de excluir.');
    setProducts(prev => prev.filter(p => p.id !== id));
  };

  const addCustomer = (customer: Omit<Customer, 'id' | 'createdAt' | 'pendingAmount'>) => {
    const newCustomer: Customer = {
      ...customer,
      id: createId('cliente'),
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
    if (localStore.get('farmagestor_customers', customers).find(c => c.id === id)?.pendingAmount > 0) throw new Error('Cliente com dívida: quite o saldo antes de excluir.');
    setCustomers(prev => prev.filter(c => c.id !== id));
  };

  const addInvoice = (invoice: InvoiceImport) => {
    setInvoices(prev => [invoice, ...prev]);
  };

  const deleteInvoice = (id: string) => {
    throw new Error('Mantenha a nota no histórico para impedir uma entrada duplicada.');
  };


  const getPayableStatus = (payable: Pick<PayableAccount, 'status' | 'dueDate'>): PayableStatus => {
    if (payable.status === 'pago') return 'pago';
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const due = new Date(`${payable.dueDate}T00:00:00`);
    return due < today ? 'vencido' : 'pendente';
  };

  const addPayable = (data: Omit<PayableAccount, 'id' | 'createdAt' | 'updatedAt' | 'responsible' | 'status'> & Partial<Pick<PayableAccount, 'id' | 'status'>>) => {
    requireNumber(data.amount, 'Valor da conta', true);
    if (!data.description.trim() || !validDate(data.dueDate)) throw new Error('Informe descrição e vencimento válidos.');
    const id = data.id ?? createId('conta');
    const now = new Date().toISOString();
    const payable: PayableAccount = {
      ...data,
      id,
      status: data.status || 'pendente',
      createdAt: now,
      updatedAt: now,
      responsible: currentUser.name
    };

    payable.status = getPayableStatus(payable);
    const initiallyPaid = payable.status === 'pago';
    setPayables(prev => [{ ...payable, status: initiallyPaid ? 'pendente' : payable.status }, ...prev]);
    if (initiallyPaid) markPayablePaid(payable.id, payable.paymentDate || localDate(), payable.paymentMethod);
    return payable;
  };

  const updatePayable = (updated: PayableAccount) => {
    const nextPayable = {
      ...updated,
      status: getPayableStatus(updated),
      updatedAt: new Date().toISOString()
    };
    setPayables(prev => prev.map(item => item.id === nextPayable.id ? nextPayable : item));
    return nextPayable;
  };

  const deletePayable = (id: string) => {
    if (localStore.get('farmagestor_payables', payables).find(p => p.id === id)?.status === 'pago') throw new Error('Conta paga deve permanecer no histórico financeiro.');
    setPayables(prev => prev.filter(item => item.id !== id));
  };

  const markPayablePaid = (id: string, paymentDate = localDate(), paymentMethod?: PayableAccount['paymentMethod'], attachments?: PayableAttachment[]) => {
    const payable = localStore.get('farmagestor_payables', payables).find(p => p.id === id);
    if (!payable) throw new Error('Conta não encontrada.');
    if (payable.status === 'pago') return;
    if (!validDate(paymentDate)) throw new Error('Informe a data do pagamento.');
    const amount = money(requireNumber(payable.amount, 'Valor', true));
    const { attachment: legacyAttachment, ...account } = payable;
    setPayables(prev => prev.map(p => p.id === id ? {
      ...(attachments ? { ...account, attachments } : payable),
      status: 'pago', paymentDate, paymentMethod: paymentMethod || payable.paymentMethod, updatedAt: new Date().toISOString()
    } : p));
    const movement: CashMovement = { id: createId('mov'), date: new Date(paymentDate + 'T12:00:00').toISOString(), type: 'saída',
      description: 'Pagamento de conta: ' + payable.description, amount, paymentMethod: (paymentMethod || payable.paymentMethod || 'Diversos') as CashMovement['paymentMethod'],
      origin: 'conta', referenceId: id };
    setMovements(prev => [movement, ...prev]);
    setCashRegister(prev => ({ ...prev, currentBalance: money(prev.currentBalance - amount) }));
  };

  const addRecipe = (recipe: Omit<Recipe, 'id' | 'status'> & Partial<Pick<Recipe, 'id' | 'status'>>) => {
    let status: Recipe['status'] = 'valida';
    if (recipe.expirationDate) {
      const expiry = new Date(`${recipe.expirationDate}T23:59:59`);
      const today = new Date();
      const diffDays = Math.ceil((expiry.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
      if (diffDays < 0) status = 'vencida';
      else if (diffDays <= 30) status = 'vencendo';
    }

    const newRecipe: Recipe = {
      ...recipe,
      id: recipe.id || createId('receita'),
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
    batchQuantity?: number;
    unitPurchase?: string;
    unitSale?: string;
    conversionFactor?: number;
    expirationDate: string;
    manufactureDate?: string;
    entryDate: string;
    supplier: string;
    totalCost?: number;
    costPrice?: number;
    salePrice?: number;
    saleType?: 'normal' | 'fractioned';
    purchaseUnit?: string;
    saleUnit?: string;
    unitsPerPackage?: number;
    notes?: string;
  }) => {
    const existingProduct = localStore.get<Product[]>('farmagestor_products', products).find(p => p.id === data.productId);
    if (!existingProduct) throw new Error('Produto não encontrado para entrada.');
    requireNumber(data.quantity, 'Quantidade', true);
    requireNumber(data.totalCost ?? data.costPrice ?? 0, 'Custo total');
    requireNumber(data.unitsPerPackage ?? data.conversionFactor ?? existingProduct.conversionFactor ?? 1, 'Fator de conversão', true);
    if (data.expirationDate && !validDate(data.expirationDate)) throw new Error('Validade inválida.');
    const movementFactor = data.unitsPerPackage || data.conversionFactor || existingProduct?.unitsPerPackage || existingProduct?.conversionFactor || 1;
    const movementPurchaseUnit = data.unitPurchase || data.purchaseUnit || existingProduct?.purchaseUnit || (movementFactor > 1 ? 'Caixa' : 'Unidade');
    const movementSaleUnit = data.unitSale || data.saleUnit || existingProduct?.saleUnit || (movementFactor > 1 ? 'Cartela' : movementPurchaseUnit);
    const movementProductName = data.productName || existingProduct?.name || 'Produto Importado';
    const movementQuantity = data.quantity * movementFactor;
    if (!Number.isInteger(movementQuantity)) throw new Error('A entrada deve resultar em unidades inteiras de venda.');
    if (availableStock(existingProduct) > 0 && existingProduct.saleUnit !== movementSaleUnit) throw new Error('Não altere a unidade de venda com saldo em estoque.');
    const movementBatchNumber = data.batchNumber;
    const movementNotes = `${data.quantity} ${movementPurchaseUnit} ${movementFactor > 1 ? `x ${movementFactor} ${movementSaleUnit}` : ''}. ${data.notes || ''}`.trim();

    setProducts(prev => {
      const product = prev.find(p => p.id === data.productId);
      if (!product) return prev;

      const conversionFactor = data.unitsPerPackage || data.conversionFactor || product.unitsPerPackage || product.conversionFactor || 1;
      const finalQuantity = data.quantity * conversionFactor;
      const totalCost = data.totalCost ?? data.costPrice ?? 0;
      const costPerUnit = finalQuantity > 0 ? totalCost / finalQuantity : 0;
      const saleType = data.saleType || product.saleType || (conversionFactor > 1 ? 'fractioned' : 'normal');
      const purchaseUnit = data.unitPurchase || data.purchaseUnit || product.purchaseUnit || (saleType === 'fractioned' ? 'Caixa' : 'Unidade');
      const saleUnit = data.unitSale || data.saleUnit || product.saleUnit || (saleType === 'fractioned' ? 'Cartela' : purchaseUnit);

      const newBatch: ProductBatch = {
        id: createId('lote'),
        productId: data.productId,
        batchNumber: data.batchNumber,
        quantity: finalQuantity, // Deprecated
        availableQuantity: finalQuantity,
        purchasedQuantity: data.quantity,
        purchaseQuantity: data.quantity,
        batchQuantity: data.batchQuantity ?? data.quantity,
        purchaseUnit,
        saleUnit,
        conversionFactor: conversionFactor,
        unitsPerPackage: conversionFactor,
        entryDate: data.entryDate,
        expirationDate: data.expirationDate,
        manufactureDate: data.manufactureDate,
        totalCost,
        unitCost: costPerUnit,
        costPrice: costPerUnit, // Deprecated
        supplier: data.supplier,
        notes: data.notes,
        status: 'ativo'
      };

      return prev.map(p => {
        if (p.id === data.productId) {
          const updatedBatches = [...(p.batches || []), newBatch];
          return updateProductState({
            ...p,
            saleType,
            saleMode: saleType === 'fractioned' ? 'cartela' : 'normal',
            productType: saleType === 'fractioned' ? 'cartela' : 'normal',
            purchaseUnit,
            saleUnit,
            conversionFactor,
            unitsPerPackage: conversionFactor,
            salePrice: data.salePrice ?? p.salePrice,
            price: data.salePrice ?? p.price ?? p.salePrice,
            cost: totalCost,
            batches: updatedBatches
          });
        }
        return p;
      });
    });

    addInventoryMovement({
      productId: data.productId,
      productName: movementProductName,
      type: 'Entrada',
      quantity: movementQuantity,
      batchNumber: movementBatchNumber,
      notes: movementNotes
    });
  };

  return {
    importInvoice: (draft: InvoiceDraft) => localStore.transaction(() => importInvoice(draft)),
    products,
    customers,
    sales,
    customerPayments,
    signedDebtStatements,
    saveSignedDebtStatement: (statement: SignedDebtStatement) => {
      if (!localStore.get<Customer[]>('farmagestor_customers', customers).some(customer => customer.id === statement.customerId)) {
        throw new Error('O cadastro deste cliente não está mais disponível.');
      }
      setSignedDebtStatements(current => [statement, ...current.filter(saved => saved.id !== statement.id)]);
    },
    movements,
    cashRegister,
    dailyClosings,
    dailySync,
    whatsAppRecipient,
    setWhatsAppRecipient,
    recipientSync,
    recordDailyClosing: (day: string) => localStore.transaction(() => {
      const existing = localStore.get('farmagestor_daily_closings', dailyClosings).find(item => item.id === day);
      if (existing) return existing;
      const cutoff = closingCutoff(day);
      const closing: DailyClosing = {
        id: day, closedAt: cutoff.toISOString(), syncAt: dailySync.at, pendingSync: dailySync.pending || !dailySync.ready,
        summary: summarizeDay(day, cutoff, {
          sales: localStore.get('farmagestor_sales', sales),
          movements: localStore.get('farmagestor_movements', movements),
          customerPayments: localStore.get('farmagestor_customer_payments', customerPayments),
          payables: localStore.get('farmagestor_payables', payables),
        }),
      };
      setDailyClosings(current => [closing, ...current].slice(0, 366));
      setCashRegister(current => current.openedAt && current.openedAt > closing.closedAt ? current : {
        ...current, isOpen: false, closedAt: closing.closedAt,
      });
      return closing;
    }),
    currentUser,
    accountUid: uid,
    localStore,
    inventoryMovements,
    invoices,
    recipes,
    payables,
    addInventoryMovement: (...args: Parameters<typeof addInventoryMovement>) => localStore.transaction(() => addInventoryMovement(...args)),
    registerLoss: (...args: Parameters<typeof registerLoss>) => localStore.transaction(() => registerLoss(...args)),
    refundSale: (...args: Parameters<typeof refundSale>) => localStore.transaction(() => refundSale(...args)),
    addStockEntry: (...args: Parameters<typeof addStockEntry>) => localStore.transaction(() => addStockEntry(...args)),
    addSale: (...args: Parameters<typeof addSale>) => localStore.transaction(() => addSale(...args)),
    updateSale: (...args: Parameters<typeof updateSale>) => localStore.transaction(() => updateSale(...args)),
    addCashMovement: (...args: Parameters<typeof addCashMovement>) => localStore.transaction(() => addCashMovement(...args)),
    registerCustomerPayment: (...args: Parameters<typeof registerCustomerPayment>) => localStore.transaction(() => registerCustomerPayment(...args)),
    updateProduct: (...args: Parameters<typeof updateProduct>) => localStore.transaction(() => updateProduct(...args)),
    applyPrices: (plan: PricePlan) => localStore.transaction(() => {
      const source = plan.source;
      if (localStore.get('farmagestor_products', products) !== source.products ||
          (plan.includeCredit && (localStore.get('farmagestor_sales', sales) !== source.sales ||
            localStore.get('farmagestor_customers', customers) !== source.customers))) {
        throw new Error('Os dados mudaram. Volte e gere a prévia novamente.');
      }
      if (plan.changed) setProducts(plan.updatedProducts);
      if (plan.noteCount) {
        setSales(plan.updatedSales);
        setCustomers(plan.updatedCustomers);
      }
    }),
    addProduct: (...args: Parameters<typeof addProduct>) => localStore.transaction(() => addProduct(...args)),
    deleteProduct: (...args: Parameters<typeof deleteProduct>) => localStore.transaction(() => deleteProduct(...args)),
    addBatch: (...args: Parameters<typeof addBatch>) => localStore.transaction(() => addBatch(...args)),
    updateBatch: (...args: Parameters<typeof updateBatch>) => localStore.transaction(() => updateBatch(...args)),
    deleteBatch: (...args: Parameters<typeof deleteBatch>) => localStore.transaction(() => deleteBatch(...args)),
    addCustomer: (...args: Parameters<typeof addCustomer>) => localStore.transaction(() => addCustomer(...args)),
    updateCustomer: (...args: Parameters<typeof updateCustomer>) => localStore.transaction(() => updateCustomer(...args)),
    deleteCustomer: (...args: Parameters<typeof deleteCustomer>) => localStore.transaction(() => deleteCustomer(...args)),
    addInvoice: (...args: Parameters<typeof addInvoice>) => localStore.transaction(() => addInvoice(...args)),
    deleteInvoice: (...args: Parameters<typeof deleteInvoice>) => localStore.transaction(() => deleteInvoice(...args)),
    addRecipe: (...args: Parameters<typeof addRecipe>) => localStore.transaction(() => addRecipe(...args)),
    updateRecipe: (...args: Parameters<typeof updateRecipe>) => localStore.transaction(() => updateRecipe(...args)),
    deleteRecipe: (...args: Parameters<typeof deleteRecipe>) => localStore.transaction(() => deleteRecipe(...args)),
    addPayable: (...args: Parameters<typeof addPayable>) => localStore.transaction(() => addPayable(...args)),
    updatePayable: (...args: Parameters<typeof updatePayable>) => localStore.transaction(() => updatePayable(...args)),
    deletePayable: (...args: Parameters<typeof deletePayable>) => localStore.transaction(() => deletePayable(...args)),
    markPayablePaid: (...args: Parameters<typeof markPayablePaid>) => localStore.transaction(() => markPayablePaid(...args)),
    setCustomers,
    settings,
    setSettings,
    persistence: {
      mode: isFirebaseConfigured ? 'firebase' : 'localStorage',
      firebaseStoreId: accountStoreId(uid)
    }
  };
}
