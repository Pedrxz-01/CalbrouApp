import { jsPDF } from 'jspdf';
import { LOGO, ok2 } from './constants';
import {
  ChecklistFormState,
  ChecklistItemState,
  MachineModel,
  ParamDef,
  UserProfile,
} from './types';

let cachedWatermarkLogo: string | null = null;

if (typeof window !== 'undefined') {
  fetch('/icon-192.png')
    .then((res) => (res.ok ? res.blob() : null))
    .then((blob) => {
      if (!blob) return;
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          cachedWatermarkLogo = reader.result;
        }
      };
      reader.readAsDataURL(blob);
    })
    .catch(() => {});
}

export function groupSections(
  model: MachineModel,
  kind: 'e' | 's',
): Array<[string, ParamDef[]]> {
  const order: string[] = [];
  const map: Record<string, ParamDef[]> = {};
  model.params.forEach((p) => {
    if (kind === 's' && !p.out) return;
    const sec = p.sec || 'Geral';
    if (!map[sec]) {
      order.push(sec);
      map[sec] = [];
    }
    map[sec].push(p);
  });
  return order.map((s) => [s, map[s]]);
}

export function getItemState(
  st: Record<string, ChecklistItemState>,
  key: string,
): ChecklistItemState {
  return st[key] || { v: null, o: '' };
}

export function saveFile(name: string, blob: Blob): void {
  const u = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = u;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 4000);
}

function pdfPage(
  d: jsPDF,
  kind: 'e' | 's',
  model: MachineModel,
  form: ChecklistFormState,
  profile: UserProfile,
  email: string,
): void {
  const H = form.h;
  const L = 14;
  const R = 196;
  const G: [number, number, number] = [23, 29, 43];
  const AC: [number, number, number] = [91, 79, 208];
  const GD: [number, number, number] = [48, 170, 130];
  const LG: [number, number, number] = [244, 245, 247];
  const TX: [number, number, number] = [33, 37, 41];
  const MU: [number, number, number] = [110, 117, 125];
  const LN: [number, number, number] = [222, 226, 230];
  const date = new Date().toLocaleDateString('pt-BR');
  let y = 14;
  let n = 0;

  const col = (c: [number, number, number]) => d.setTextColor(c[0], c[1], c[2]);
  const need = (k: number) => {
    if (y + k > 284) {
      d.addPage();
      y = 16;
    }
  };
  const box = (x: number, yy: number, checked: boolean) => {
    d.setDrawColor(MU[0], MU[1], MU[2]);
    d.setLineWidth(0.25);
    d.rect(x, yy - 3.2, 3.6, 3.6);
    if (checked) {
      d.setDrawColor(AC[0], AC[1], AC[2]);
      d.setLineWidth(0.6);
      d.line(x + 0.7, yy - 1.3, x + 1.6, yy - 0.3);
      d.line(x + 1.6, yy - 0.3, x + 3, yy - 2.7);
    }
  };
  const cell = (l: string, v: string | undefined, x: number) => {
    d.setFont('helvetica', 'normal');
    d.setFontSize(7.5);
    col(MU);
    d.text(l, x, y);
    d.setFontSize(10);
    col(TX);
    d.text(d.splitTextToSize(String(v || '-'), 86)[0], x, y + 4.6);
    d.setDrawColor(LN[0], LN[1], LN[2]);
    d.setLineWidth(0.2);
    d.line(x, y + 6.4, x + 89, y + 6.4);
  };

  d.setFillColor(G[0], G[1], G[2]);
  const BW = model.logo ? R - L - 48 : R - L;
  if (model.logo && model.lw && model.lh) {
    try {
      const rt = model.lw / model.lh;
      let w = 14 * rt;
      let hh = 14;
      if (w > 44) {
        w = 44;
        hh = 44 / rt;
      }
      d.addImage(model.logo, 'PNG', R - w, y + (14 - hh) / 2, w, hh);
    } catch {
      // ignore invalid model logo image
    }
  }

  d.rect(L, y, BW, 12, 'F');
  d.setFillColor(GD[0], GD[1], GD[2]);
  d.rect(L, y + 12, BW, 1, 'F');
  col([255, 255, 255]);
  d.setFont('helvetica', 'bold');
  d.setFontSize(12);
  d.text(kind === 'e' ? 'Checklist de entrada' : 'Checklist de saída', L + 5, y + 7.7);
  d.setFont('helvetica', 'normal');
  d.setFontSize(9);
  d.text(d.splitTextToSize(model.title || model.name, BW - 62)[0], L + BW - 4, y + 7.7, {
    align: 'right',
  });
  y += 18;

  cell('Fabricante', H.fab, L);
  cell('Modelo', model.name, L + 93);
  y += 11;
  cell('Nº de série', H.serie, L);
  cell(kind === 'e' ? 'Data de entrada' : 'Data de saída', date, L + 93);
  y += 11;

  groupSections(model, kind).forEach(([name, ps]) => {
    const tx = ps.filter((p) => !ok2(p.type));
    const rw = ps.filter((p) => ok2(p.type));
    need(20);
    y += 3;
    d.setFont('helvetica', 'bold');
    d.setFontSize(9.5);
    col(AC);
    d.text(name, L, y);
    y += 2;
    d.setDrawColor(GD[0], GD[1], GD[2]);
    d.setLineWidth(0.4);
    d.line(L, y, R, y);
    y += 5;

    let c = 0;
    tx.forEach((p) => {
      const v = form.v[p.id];
      if (p.type === 'area') {
        if (c) {
          y += 11;
          c = 0;
        }
        const ln = d.splitTextToSize(v || '-', R - L);
        need(8 + ln.length * 4);
        d.setFont('helvetica', 'normal');
        d.setFontSize(7.5);
        col(MU);
        d.text(p.label, L, y);
        d.setFontSize(9);
        col(TX);
        d.text(ln, L, y + 4.4);
        y += 7 + ln.length * 4;
      } else {
        if (!c) need(11);
        cell(p.label, v, L + c * 93);
        if (c) {
          y += 11;
          c = 0;
        } else {
          c = 1;
        }
      }
    });
    if (c) y += 11;

    if (rw.length) {
      need(14);
      d.setFont('helvetica', 'normal');
      d.setFontSize(7.5);
      col(MU);
      d.text('Item', L + 2, y);
      d.text('Qtd', L + 96, y, { align: 'center' });
      d.text('Sim / OK', L + 110, y);
      d.text('Não', L + 122, y);
      d.text('Observação', L + 134, y);
      y += 2.2;
      n = 0;
      rw.forEach((p) => {
        const s = getItemState(form.st, `${kind}:${p.id}`);
        need(6);
        if (n++ % 2 === 0) {
          d.setFillColor(LG[0], LG[1], LG[2]);
          d.rect(L, y - 0.2, R - L, 5.8, 'F');
        }
        y += 4;
        d.setFont('helvetica', 'normal');
        d.setFontSize(9);
        col(TX);
        d.text(d.splitTextToSize(p.label, 88)[0], L + 2, y);
        if (p.q > 0) d.text(String(p.q), L + 96, y, { align: 'center' });
        box(L + 110, y, s.v === 'ok');
        box(L + 122, y, s.v === 'no');
        if (s.o) {
          d.setFontSize(7.5);
          col(MU);
          d.text(d.splitTextToSize(s.o, 50)[0], L + 134, y);
        }
        y += 1.8;
      });
    }
  });

  need(40);
  y += 8;
  if (profile.sig) {
    d.addImage(profile.sig, 'PNG', L, y, 50, 20);
  }
  y += 22;
  d.setDrawColor(MU[0], MU[1], MU[2]);
  d.setLineWidth(0.25);
  d.line(L, y, L + 80, y);
  d.setFontSize(8);
  col(MU);
  d.text('Técnico responsável: ' + (profile.name || email || ''), L, y + 4);
  d.text('Data: ' + date, R, y + 4, { align: 'right' });
}

function wmark(d: jsPDF): void {
  try {
    const n = d.getNumberOfPages();
    for (let i = 1; i <= n; i++) {
      d.setPage(i);
      d.saveGraphicsState();
      // jsPDF GState constructor exists at runtime
      const GStateCtor = (d as unknown as { GState: new (opts: { opacity: number }) => unknown }).GState;
      if (GStateCtor) {
        d.setGState(new GStateCtor({ opacity: 0.4 }) as never);
      }
      d.addImage(cachedWatermarkLogo || LOGO, 'PNG', 91.5, 283.5, 7, 7);
      d.setFont('helvetica', 'bold');
      d.setFontSize(10);
      d.setTextColor(91, 79, 208);
      d.text('CheckFlow', 100.5, 288.7);
      d.setFont('helvetica', 'normal');
      d.setFontSize(6);
      d.setTextColor(110, 117, 125);
      d.text('Relatório gerado com CheckFlow', 105, 294, { align: 'center' });
      d.restoreGraphicsState();
    }
  } catch {
    // ignore graphics state fallback issues
  }
}

export function buildPdf(
  model: MachineModel,
  form: ChecklistFormState,
  profile: UserProfile,
  email: string,
): Blob {
  const d = new jsPDF({ unit: 'mm', format: 'a4' });
  pdfPage(d, 'e', model, form, profile, email);
  d.addPage();
  pdfPage(d, 's', model, form, profile, email);
  wmark(d);
  return d.output('blob');
}
