import { LicenseDoc, LicensePlan, MachineModel, ParamType } from './types';

export { LOGO } from './logoData';

export const OWNER_EMAIL = 'pedro.henrique.ferreira1559@gmail.com';

export const isPlatformOwnerEmail = (email?: string | null): boolean =>
  (email || '').trim().toLowerCase() === OWNER_EMAIL;

export const SEED_MODEL: MachineModel = {
  name: 'CC3348 Titanium',
  title: 'CC3348 / CC3348 Titanium',
  fab: 'ADGL',
  params: [
    { id: 'fw', label: 'Firmware', type: 'text', sec: 'Dados da máquina', q: 0, out: false, def: '' },
    { id: 'driver', label: 'Versão do driver', type: 'text', sec: 'Dados da máquina', q: 0, out: false, def: '' },
    { id: 'camera', label: 'Versão da câmera', type: 'text', sec: 'Dados da máquina', q: 0, out: false, def: '' },
    { id: 'pcbid', label: 'PCB ID', type: 'text', sec: 'Dados da máquina', q: 0, out: false, def: '' },
    { id: 'pcbv', label: 'Versão da PCB', type: 'text', sec: 'Dados da máquina', q: 0, out: false, def: '' },
    { id: 'c1', label: 'Contador 1', type: 'num', sec: 'Dados da máquina', q: 0, out: false, def: '' },
    { id: 'c2', label: 'Contador 2', type: 'num', sec: 'Dados da máquina', q: 0, out: false, def: '' },
    { id: 'emb', label: 'Embalagem', type: 'ok', sec: 'Verificação física', q: 1, out: true, def: '' },
    { id: 'tampas', label: 'Tampas (laterais, traseira e frontal)', type: 'ok', sec: 'Verificação física', q: 4, out: true, def: '' },
    { id: 'band', label: 'Bandejas (alimentação e saída)', type: 'ok', sec: 'Verificação física', q: 2, out: true, def: '' },
    { id: 'chassi', label: 'Chassi', type: 'ok', sec: 'Verificação física', q: 1, out: true, def: '' },
    { id: 'painel', label: 'Painel', type: 'ok', sec: 'Verificação física', q: 1, out: true, def: '' },
    { id: 'cabo', label: 'Cabo de alimentação', type: 'ok', sec: 'Acessórios', q: 1, out: true, def: '' },
    { id: 'usb', label: 'Cabo USB', type: 'ok', sec: 'Acessórios', q: 1, out: true, def: '' },
    { id: 'eth', label: 'Cabo Ethernet', type: 'ok', sec: 'Acessórios', q: 1, out: true, def: '' },
    { id: 'blade', label: 'Blade holder', type: 'ok', sec: 'Acessórios', q: 1, out: false, def: '' },
    { id: 'pen', label: 'Pen tool', type: 'ok', sec: 'Acessórios', q: 1, out: false, def: '' },
    { id: 'l30', label: 'Lâmina 30°', type: 'ok', sec: 'Acessórios', q: 1, out: false, def: '' },
    { id: 'l45', label: 'Lâmina 45°', type: 'ok', sec: 'Acessórios', q: 1, out: false, def: '' },
    { id: 'l60', label: 'Lâmina 60°', type: 'ok', sec: 'Acessórios', q: 1, out: false, def: '' },
    { id: 'canetas', label: 'Canetas', type: 'ok', sec: 'Acessórios', q: 1, out: false, def: '' },
    { id: 'base', label: 'Base de saída', type: 'ok', sec: 'Acessórios', q: 1, out: false, def: '' },
    { id: 'pendrive', label: 'Pen drive', type: 'ok', sec: 'Acessórios', q: 1, out: true, def: '' },
    { id: 'ccd', label: 'Câmera CCD', type: 'ok', sec: 'Testes funcionais', q: 0, out: false, def: '' },
    { id: 'meio', label: 'Meio corte', type: 'ok', sec: 'Testes funcionais', q: 0, out: false, def: '' },
    { id: 'corte', label: 'Corte', type: 'ok', sec: 'Testes funcionais', q: 0, out: false, def: '' },
    { id: 'vinco', label: 'Vinco', type: 'ok', sec: 'Testes funcionais', q: 0, out: false, def: '' },
    { id: 'caneta', label: 'Caneta', type: 'ok', sec: 'Testes funcionais', q: 0, out: false, def: '' },
    { id: 'cpd', label: 'Corte pen drive', type: 'ok', sec: 'Testes funcionais', q: 0, out: false, def: '' },
    { id: 'tcp', label: 'TCP/IP - rede (cabo)', type: 'ok', sec: 'Testes funcionais', q: 0, out: false, def: '' },
    { id: 'usbt', label: 'USB', type: 'ok', sec: 'Testes funcionais', q: 0, out: false, def: '' },
    { id: 'wifi', label: 'Wi-Fi', type: 'ok', sec: 'Testes funcionais', q: 0, out: false, def: '' },
    { id: 'sharp', label: 'Sharp closet 0', type: 'ok', sec: 'Testes funcionais', q: 0, out: false, def: '' },
    { id: 'circ', label: 'Corte em círculo', type: 'ok', sec: 'Testes funcionais', q: 0, out: false, def: '' },
    { id: 'wave', label: 'Corte em wave', type: 'ok', sec: 'Testes funcionais', q: 0, out: false, def: '' },
    { id: 'eject', label: 'Função eject / enhance para frente', type: 'ok', sec: 'Testes funcionais', q: 0, out: false, def: '' },
    { id: 'fpen', label: 'Pen drive (arquivos)', type: 'sim', sec: 'Avaliação final', q: 0, out: true, def: '' },
    { id: 'ffolhas', label: 'Folhas de testes', type: 'sim', sec: 'Avaliação final', q: 0, out: true, def: '' },
    { id: 'caixa', label: 'Nº da caixa de ferramentas', type: 'text', sec: 'Avaliação final', q: 0, out: true, def: '' },
    { id: 'frev', label: 'Revenda', type: 'sim', sec: 'Avaliação final', q: 0, out: true, def: '' },
    { id: 'obs', label: 'Observações', type: 'area', sec: 'Avaliação final', q: 0, out: true, def: '' },
  ],
  logo: '',
  lw: 0,
  lh: 0,
};

export const LAB: Record<'ok' | 'sim', [string, string]> = {
  ok: ['OK', 'Não'],
  sim: ['Sim', 'Não'],
};

export const TYPES: Array<[ParamType, string]> = [
  ['ok', 'OK / Não OK'],
  ['sim', 'Sim / Não'],
  ['text', 'Texto curto'],
  ['area', 'Texto longo'],
  ['num', 'Número'],
];

export const PLANOS: Record<LicensePlan, string> = {
  periodo: 'Por período',
  acessos: 'Por acessos',
  teste: 'Teste',
};

export const ok2 = (t: ParamType | string): t is 'ok' | 'sim' => t === 'ok' || t === 'sim';

export const ekey = (e: string): string => e.trim().toLowerCase().replace(/\//g, '_');

export const pad2 = (n: number): string => ('0' + n).slice(-2);

export const formatDate = (t: number): string =>
  new Date(t).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

export const fdate = (t?: number | null): string =>
  t ? new Date(t).toLocaleDateString('pt-BR') : 'sem vencimento';

export const ymNow = (): string => {
  const d = new Date();
  return String(d.getUTCFullYear() * 100 + d.getUTCMonth() + 1);
};

export function isLicenseActive(lic: LicenseDoc | null): boolean {
  if (!lic) return false;
  if (lic.status !== 'ativa') return false;
  if (lic.expiraEm != null && Date.now() >= lic.expiraEm) return false;
  return true;
}

export const AUTH_ERRORS: Record<string, string> = {
  'auth/invalid-credential': 'E-mail ou senha incorretos.',
  'auth/wrong-password': 'E-mail ou senha incorretos.',
  'auth/user-not-found': 'E-mail ou senha incorretos.',
  'auth/invalid-email': 'E-mail inválido.',
  'auth/email-already-in-use': 'Este e-mail já tem conta. Use Entrar.',
  'auth/weak-password': 'A senha precisa ter ao menos 6 caracteres.',
  'auth/too-many-requests': 'Muitas tentativas. Aguarde um pouco.',
  'auth/network-request-failed': 'Sem conexão com a internet.',
  'auth/popup-closed-by-user': '',
  'auth/unauthorized-domain':
    'Domínio não autorizado no Firebase (Authentication > Configurações > Domínios autorizados).',
  'auth/operation-not-allowed':
    'Este tipo de login ainda não foi ativado no Firebase (Authentication > Método de login).',
  'auth/invalid-api-key': 'Configuração do Firebase inválida. Confira a configuração do projeto.',
  'auth/popup-blocked':
    'O navegador bloqueou a janela do Google. Libere pop-ups e tente de novo.',
  'auth/cancelled-popup-request': '',
  'x-key': 'Chave de licença inválida.',
  'x-keyused': 'Esta chave já foi utilizada.',
  'x-full': 'Sem vagas: o limite de acessos da sala foi atingido.',
  'x-code': 'Código inválido. Confira os 6 dígitos.',
  'x-room': 'Dê um nome para a sala.',
  'x-need': 'Digite o e-mail e uma senha de pelo menos 6 caracteres.',
  'x-mail': 'Digite seu e-mail primeiro.',
  'x-owner': 'Apenas a conta proprietária pode entrar sem licença.',
};

export const authErrMsg = (e: unknown): string => {
  const code = (e as { code?: string } | null)?.code;
  if (!code) return 'Algo deu errado. Tente de novo.';
  const m = AUTH_ERRORS[code];
  return m === undefined ? 'Algo deu errado. Tente de novo.' : m;
};

export const dbWhy = (
  e: unknown,
  hasActiveRoomWithLicenseCheck?: { hasLicDoc: boolean; isWritable: boolean },
): string => {
  const c = (e as { code?: string } | null)?.code || '';
  if (c === 'x-quota') {
    return 'limite mensal de relatórios do contrato atingido';
  }
  if (
    hasActiveRoomWithLicenseCheck &&
    hasActiveRoomWithLicenseCheck.hasLicDoc &&
    !hasActiveRoomWithLicenseCheck.isWritable &&
    c === 'permission-denied'
  ) {
    return 'a licença da sala está vencida, suspensa ou ausente';
  }
  if (c === 'permission-denied') {
    return 'sem permissão no banco (confira seu vínculo, licença da sala e confirmação de e-mail)';
  }
  if (c === 'unavailable') {
    return 'sem conexão com o banco';
  }
  if (c === 'not-found' || c === 'failed-precondition') {
    return 'o banco Firestore ainda não foi criado';
  }
  return 'erro no banco' + (c ? ' (' + c + ')' : '');
};

export const gen6 = (): string => {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return String(100000 + (arr[0] % 900000));
};

const KAL = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const genLicenseKey = (): string => {
  const arr = new Uint8Array(8);
  crypto.getRandomValues(arr);
  const s = Array.from(arr, (x) => KAL[x % 32]).join('');
  return `CF-${s.slice(0, 4)}-${s.slice(4)}`;
};
