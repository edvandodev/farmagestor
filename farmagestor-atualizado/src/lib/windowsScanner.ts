export interface WindowsScannerDevice {
  id: string;
  name: string;
}

export type ScannerFailure = {
  status: 'unavailable' | 'no-scanner' | 'busy' | 'disconnected' | 'driver-error' | 'cancelled' | 'empty' | 'too-large' | 'timeout';
};

export interface WindowsScanner {
  list: () => Promise<{ status: 'ok'; scanners: WindowsScannerDevice[] } | ScannerFailure>;
  capture: (deviceId: string) => Promise<{ status: 'ok'; jpegBase64: string } | ScannerFailure>;
  cancel: () => Promise<void>;
}

export const scannerMessage: Record<ScannerFailure['status'], string> = {
  unavailable: 'A digitalização WIA está disponível no aplicativo do Windows. Você pode escolher imagens ou PDFs.',
  'no-scanner': 'Nenhum scanner WIA foi encontrado. Conecte um scanner com driver compatível ou escolha um arquivo.',
  busy: 'O scanner está ocupado. Feche outros programas de digitalização e tente novamente.',
  disconnected: 'O scanner foi desconectado ou está offline. Verifique a conexão e atualize a lista.',
  'driver-error': 'O driver do scanner não conseguiu concluir a operação. Verifique o equipamento ou escolha um arquivo.',
  cancelled: 'Digitalização cancelada.',
  empty: 'Coloque uma página no scanner e tente novamente.',
  'too-large': 'A página digitalizada excede o limite de 10 MB por arquivo.',
  timeout: 'O scanner demorou para responder. Verifique o equipamento e tente novamente.',
};
