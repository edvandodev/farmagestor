import test from 'node:test';
import assert from 'node:assert/strict';
import { paymentLabel } from './paymentLabel';

test('exibe Prazo inclusive em registros anteriores e mantém os outros meios de pagamento', () => {
  assert.equal(paymentLabel('Fiado'), 'Prazo');
  assert.equal(paymentLabel('Entrada de fiado'), 'Entrada de venda a prazo');
  assert.equal(paymentLabel('Entrada de venda fiado'), 'Entrada de venda a prazo');
  assert.equal(paymentLabel('Venda fiada'), 'Venda a prazo');
  for (const method of ['Crédito', 'Débito', 'Pix', 'Dinheiro', 'Farmácia Popular', 'Prazo']) {
    assert.equal(paymentLabel(method), method);
  }
});
