import FarmaciaPopularIcon from './FarmaciaPopularIcon';

const shapes = {
  dashboard: (
    <>
      <rect x="3" y="3" width="8" height="11" rx="2" />
      <rect x="13" y="3" width="8" height="7" rx="2" opacity=".5" />
      <rect x="3" y="16" width="8" height="5" rx="2" opacity=".5" />
      <rect x="13" y="12" width="8" height="9" rx="2" />
    </>
  ),
  estoque: (
    <>
      <path d="M3.7 6.5 11 2.8a2.2 2.2 0 0 1 2 0l7.3 3.7-8.3 4.3z" opacity=".5" />
      <path d="m3 8.3 8 4.1v9l-6.8-3.5A2.2 2.2 0 0 1 3 16z" />
      <path d="m13 12.4 8-4.1V16a2.2 2.2 0 0 1-1.2 1.9L13 21.4z" opacity=".5" />
    </>
  ),
  vendas: (
    <>
      <path d="M2 4h3a1.2 1.2 0 0 1 1.2.9L9 15.8h10a1 1 0 0 1 0 2H8.6a1.5 1.5 0 0 1-1.4-1.1L4.4 6H2a1 1 0 0 1 0-2Z" />
      <path d="M8.5 7H21a1 1 0 0 1 1 1.3l-1.5 4.9a2 2 0 0 1-2 1.4h-8z" opacity=".5" />
      <circle cx="9.5" cy="20" r="1.5" />
      <circle cx="18.5" cy="20" r="1.5" />
    </>
  ),
  caixa: (
    <>
      <path d="M5 7V6a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v1z" opacity=".5" />
      <path fillRule="evenodd" d="M4 8h16a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2Zm8 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm-6 2a1 1 0 1 0 0 2 1 1 0 0 0 0-2Zm12 0a1 1 0 1 0 0 2 1 1 0 0 0 0-2Z" />
    </>
  ),
  clientes: (
    <>
      <circle cx="16.7" cy="7.8" r="3.1" opacity=".5" />
      <path d="M15.4 12.5a6 6 0 0 1 6.6 5.6 1.3 1.3 0 0 1-1.3 1.4H17a8.8 8.8 0 0 0-1.6-7Z" opacity=".5" />
      <circle cx="9" cy="7.7" r="3.7" />
      <path d="M9 12.8a7 7 0 0 1 7 6v.3a1.4 1.4 0 0 1-1.4 1.4H3.4A1.4 1.4 0 0 1 2 19v-.2a7 7 0 0 1 7-6Z" />
    </>
  ),
  contas: (
    <>
      <path fillRule="evenodd" d="M6 3h12a2 2 0 0 1 2 2v15a1 1 0 0 1-1.6.8l-2.4-1.7-4 2.2-4-2.2-2.4 1.7A1 1 0 0 1 4 20V5a2 2 0 0 1 2-2Zm2 3a.9.9 0 0 0 0 1.8h8A.9.9 0 0 0 16 6Zm0 4a.9.9 0 0 0 0 1.8h8a.9.9 0 0 0 0-1.8Zm0 4a.9.9 0 0 0 0 1.8h5a.9.9 0 0 0 0-1.8Z" />
      <rect x="8" y="6" width="8" height="1.8" rx=".9" opacity=".5" />
    </>
  ),
  relatorios: (
    <>
      <rect x="3" y="12" width="4" height="6" rx="1.25" opacity=".5" />
      <rect x="10" y="8" width="4" height="10" rx="1.25" />
      <rect x="17" y="3" width="4" height="15" rx="1.25" />
      <rect x="2" y="19.5" width="20" height="2" rx="1" />
    </>
  ),
  configuracoes: (
    <>
      <path fillRule="evenodd" d="M10 2.5h4l.7 2.7 1.7 1 2.7-.7 2 3.5-2 2v2l2 2-2 3.5-2.7-.7-1.7 1-.7 2.7h-4l-.7-2.7-1.7-1-2.7.7-2-3.5 2-2v-2l-2-2 2-3.5 2.7.7 1.7-1zm2 5.4a4.1 4.1 0 1 0 0 8.2 4.1 4.1 0 0 0 0-8.2Z" />
      <circle cx="12" cy="12" r="2.3" opacity=".5" />
    </>
  ),
};

type SidebarIconProps = {
  name: keyof typeof shapes | 'farmacia_popular';
};

export default function SidebarIcon({ name }: SidebarIconProps) {
  if (name === 'farmacia_popular') {
    return <FarmaciaPopularIcon size={20} className="shrink-0" />;
  }

  return (
    <svg width={20} height={20} viewBox="0 0 24 24" fill="currentColor" className="shrink-0" aria-hidden="true" focusable="false">
      {shapes[name]}
    </svg>
  );
}
