export type ParamType = 'ok' | 'sim' | 'text' | 'area' | 'num';

export interface ParamDef {
  id: string;
  label: string;
  type: ParamType;
  sec: string;
  q: number;
  out: boolean;
  def?: string;
}

export interface MachineModel {
  name: string;
  title: string;
  fab: string;
  params: ParamDef[];
  logo?: string;
  lw?: number;
  lh?: number;
}

export interface EditableModel extends MachineModel {
  id: string;
}

export interface ChecklistItemState {
  v: 'ok' | 'no' | null;
  o: string;
}

export interface ChecklistHeader {
  fab: string;
  serie: string;
}

export interface ChecklistFormState {
  mid: string;
  view: 'e' | 's';
  h: ChecklistHeader;
  v: Record<string, string>;
  st: Record<string, ChecklistItemState>;
  mdl?: MachineModel;
}

export interface UserProfile {
  name: string;
  email?: string;
  sig: string;
}

export interface DraftDoc {
  mid: string;
  rid: string;
  json: string;
}

export interface PushConfigDoc {
  token: string;
  enabled: boolean;
  updatedAt: number;
}

export type UserRole = 'admin' | 'tech';
export type MembershipStatus = 'active' | 'pending' | 'refused';

export interface Membership {
  id: string;
  uid: string;
  rid: string;
  email: string;
  name: string;
  role: UserRole;
  status: MembershipStatus;
  roomName: string;
  seat?: number;
  ts: number;
}

export type LicensePlan = 'periodo' | 'acessos' | 'teste';
export type LicenseStatus = 'ativa' | 'suspensa';

export interface LicenseDoc {
  rid?: string;
  plano: LicensePlan;
  status: LicenseStatus;
  expiraEm: number | null;
  maxSeats: number;
  maxReportsMonth: number | null;
  dias: number | null;
  obs?: string;
  roomName?: string;
  key?: string;
  criadoEm?: number;
}

export interface LicenseKeyDoc {
  id: string;
  plano: LicensePlan;
  maxSeats: number;
  maxReportsMonth: number | null;
  dias: number | null;
  expiraEm: number | null;
  obs?: string;
  usadaPorSala: string | null;
  usadaEm?: number | null;
  criadoEm: number;
}

export interface RoomPrivateSettings {
  code: string;
}

export interface RoomInvite {
  email: string;
  role: UserRole;
}

export interface RoomReport {
  id: string;
  uid: string;
  name: string;
  email: string;
  serie: string;
  model: string;
  mid: string;
  ts: number;
  ym?: string;
}

export interface RoomFileDoc {
  uid: string;
  json: string;
  sig: string;
}

export interface CurrentUser {
  id: string;
  email: string;
  name: string;
}

export type RouteKey =
  | 'home'
  | 'hist'
  | 'pick'
  | 'admin'
  | 'team'
  | 'room'
  | 'plat'
  | 'edit'
  | 'acc'
  | 'fill';

export interface ExportedModelPayload {
  nome: string;
  titulo: string;
  fabricante: string;
  params: ParamDef[];
  logo: string;
  lw: number;
  lh: number;
}

export interface ExportModelsBundle {
  formato: 'checkflow-modelos';
  versao: 1;
  modelos: ExportedModelPayload[];
}

export type DuplicateResolution = 'replace' | 'keepBoth' | 'ignore';

export interface ImportCandidate {
  key: string;
  model: MachineModel;
  selected: boolean;
  existingId: string | null;
  existingName: string | null;
  resolution: DuplicateResolution;
}

export interface PendingNotificationAlert {
  id: string;
  membership: Membership;
  createdAt: number;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}
