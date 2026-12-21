import type { Recipe } from '../types';
import { hasRecipeAttachment, recipeAttachments } from '../lib/recipeAttachments';
import { cn } from '../lib/utils';

const statuses = {
  valida: { label: 'Válida', color: 'bg-green-100 text-green-700' },
  vencendo: { label: 'Vencendo', color: 'bg-orange-100 text-orange-700' },
  vencida: { label: 'Vencida', color: 'bg-red-100 text-red-700' },
  cancelada: { label: 'Cancelada', color: 'bg-gray-100 text-gray-700' },
};

function formatDate(value?: string) {
  if (!value) return '';
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T12:00:00` : value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('pt-BR');
}

export default function PrescriptionDetails({ recipe }: { recipe: Recipe & { medication?: string } }) {
  const fields = [
    ['Medicamento', recipe.medicationDescription || recipe.medication],
    ['Médico', recipe.doctorName],
    ['CRM', [recipe.doctorCrm, recipe.doctorCrmUf].filter(Boolean).join('/')],
    ['Emissão', formatDate(recipe.issueDate)],
    ['Validade', formatDate(recipe.expirationDate)],
  ].filter(([, value]) => Boolean(String(value ?? '').trim()));
  if (!fields.length && !hasRecipeAttachment(recipeAttachments(recipe))) return null;

  const status = statuses[recipe.status];
  return (
    <div className="space-y-1.5 text-xs text-gray-600">
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-semibold text-gray-700">Dados da receita</p>
        {status && <span aria-label={`Status da receita: ${status.label}`} className={cn('rounded-full px-2 py-0.5 text-[10px] font-semibold', status.color)}>{status.label}</span>}
      </div>
      {fields.length > 0 && (
        <dl className="space-y-0.5">
          {fields.map(([label, value]) => (
            <div key={label} className="flex flex-wrap gap-x-1.5">
              <dt className="font-medium text-gray-700">{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
