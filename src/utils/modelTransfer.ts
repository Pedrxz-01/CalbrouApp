import { saveFile } from '../pdf';
import {
  DuplicateResolution,
  ExportModelsBundle,
  ExportedModelPayload,
  ImportCandidate,
  MachineModel,
  ParamDef,
  ParamType,
} from '../types';

const VALID_PARAM_TYPES: Set<string> = new Set(['ok', 'sim', 'text', 'area', 'num']);

function toExportPayload(m: MachineModel): ExportedModelPayload {
  return {
    nome: m.name.trim(),
    titulo: (m.title || m.name).trim(),
    fabricante: m.fab || '',
    params: (m.params || []).map((p, idx) => ({
      id: p.id || `p${idx}_${Date.now().toString(36)}`,
      label: String(p.label || '').trim(),
      type: (VALID_PARAM_TYPES.has(p.type) ? p.type : 'ok') as ParamType,
      sec: String(p.sec || 'Geral').trim() || 'Geral',
      q: Number(p.q) || 0,
      out: Boolean(p.out),
      def: p.def ? String(p.def) : '',
    })),
    logo: m.logo || '',
    lw: Number(m.lw) || 0,
    lh: Number(m.lh) || 0,
  };
}

export function buildExportModelsBundle(models: MachineModel[]): ExportModelsBundle {
  return {
    formato: 'checkflow-modelos',
    versao: 1,
    modelos: models.map(toExportPayload),
  };
}

export function exportModelsToJson(models: MachineModel[], customFileName?: string): void {
  if (!models.length) return;
  const bundle = buildExportModelsBundle(models);
  const json = JSON.stringify(bundle, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const d = new Date();
  const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(
    d.getDate(),
  ).padStart(2, '0')}`;
  const slug =
    models.length === 1
      ? models[0].name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || 'modelo'
      : `checkflow-modelos-${stamp}`;
  saveFile(customFileName || `${slug}.json`, blob);
}

function sanitizeParam(raw: unknown, idx: number): ParamDef | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const label = String(r.label ?? r.nome ?? '').trim();
  if (!label) return null;
  const rawType = String(r.type ?? r.tipo ?? 'ok');
  const type = (VALID_PARAM_TYPES.has(rawType) ? rawType : 'ok') as ParamType;
  const defVal = r.def != null ? String(r.def) : '';
  return {
    id: String(r.id || `p${Date.now().toString(36)}_${idx}`).trim(),
    label,
    type,
    sec: String(r.sec ?? r.secao ?? 'Geral').trim() || 'Geral',
    q: Number(r.q ?? r.qtd ?? 0) || 0,
    out: Boolean(r.out ?? r.saida ?? false),
    def: type === 'ok' || type === 'sim' ? (defVal === 'ok' || defVal === 'no' ? defVal : '') : defVal,
  };
}

function sanitizeModelPayload(raw: unknown): MachineModel | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const name = String(r.nome ?? r.name ?? '').trim();
  if (!name) return null;
  const title = String(r.titulo ?? r.title ?? name).trim() || name;
  const fab = String(r.fabricante ?? r.fab ?? '').trim();
  const rawParams = Array.isArray(r.params) ? r.params : [];
  const params: ParamDef[] = [];
  rawParams.forEach((p, idx) => {
    const parsed = sanitizeParam(p, idx);
    if (parsed) params.push(parsed);
  });
  const logo = typeof r.logo === 'string' && r.logo.startsWith('data:image/') ? r.logo : '';
  return {
    name,
    title,
    fab,
    params,
    logo,
    lw: logo ? Number(r.lw) || 0 : 0,
    lh: logo ? Number(r.lh) || 0 : 0,
  };
}

export function parseImportedModelsFile(
  jsonText: string,
  existingModels: Record<string, MachineModel>,
): ImportCandidate[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('O arquivo selecionado não contém um JSON válido.');
  }

  let rawList: unknown[] = [];
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    const obj = parsed as Record<string, unknown>;
    if (obj.formato !== undefined && obj.formato !== 'checkflow-modelos') {
      throw new Error('Formato não reconhecido. Selecione um arquivo exportado pelo CheckFlow.');
    }
    if (Array.isArray(obj.modelos)) {
      rawList = obj.modelos;
    } else if (obj.nome || obj.name) {
      rawList = [obj];
    }
  } else if (Array.isArray(parsed)) {
    rawList = parsed;
  }

  if (!rawList.length) {
    throw new Error('Nenhum modelo encontrado dentro do arquivo.');
  }

  const existingByName = new Map<string, { id: string; name: string }>();
  Object.entries(existingModels).forEach(([id, m]) => {
    existingByName.set(m.name.trim().toLowerCase(), { id, name: m.name });
  });

  const candidates: ImportCandidate[] = [];
  rawList.forEach((item, idx) => {
    const model = sanitizeModelPayload(item);
    if (!model) return;
    const match = existingByName.get(model.name.toLowerCase()) || null;
    const defaultResolution: DuplicateResolution = match ? 'replace' : 'keepBoth';
    candidates.push({
      key: `${idx}_${model.name}`,
      model,
      selected: true,
      existingId: match ? match.id : null,
      existingName: match ? match.name : null,
      resolution: defaultResolution,
    });
  });

  if (!candidates.length) {
    throw new Error('Os modelos no arquivo estão incompletos ou sem nome.');
  }

  return candidates;
}

export function generateModelId(name: string): string {
  const base =
    name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'modelo';
  return `${base}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
}

export function resolveKeepBothName(baseName: string, usedNames: Set<string>): string {
  let candidate = `${baseName} (cópia)`;
  let counter = 2;
  while (usedNames.has(candidate.toLowerCase())) {
    candidate = `${baseName} (cópia ${counter})`;
    counter++;
  }
  usedNames.add(candidate.toLowerCase());
  return candidate;
}
