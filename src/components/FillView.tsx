import React from 'react';
import { LAB, ok2 } from '../constants';
import { getItemState, groupSections } from '../pdf';
import { ChecklistFormState, MachineModel } from '../types';

interface FillViewProps {
  form: ChecklistFormState;
  model: MachineModel;
  flash: { text: string; isWarn?: boolean } | null;
  onChangeForm: (updater: (prev: ChecklistFormState) => ChecklistFormState) => void;
  onBackHome: () => void;
}

export function seedExitFromEntry(form: ChecklistFormState, model: MachineModel): ChecklistFormState {
  const nextSt = { ...form.st };
  let changed = false;
  model.params.forEach((p) => {
    if (ok2(p.type) && p.out) {
      const sKey = `s:${p.id}`;
      const eKey = `e:${p.id}`;
      const curS = nextSt[sKey];
      const curE = nextSt[eKey];
      if ((!curS || !curS.v) && curE && curE.v) {
        nextSt[sKey] = { v: curE.v, o: curS?.o || '' };
        changed = true;
      }
    }
  });
  return changed ? { ...form, st: nextSt } : form;
}

export function countMissing(
  form: ChecklistFormState,
  model: MachineModel,
  kind: 'e' | 's',
): number {
  return model.params.filter(
    (p) => ok2(p.type) && (kind === 'e' || p.out) && !getItemState(form.st, `${kind}:${p.id}`).v,
  ).length;
}

export const FillView: React.FC<FillViewProps> = ({
  form,
  model,
  flash,
  onChangeForm,
  onBackHome,
}) => {
  const kind = form.view;
  const sections = groupSections(model, kind);

  const setHeader = (field: 'fab' | 'serie', val: string) => {
    onChangeForm((prev) => ({
      ...prev,
      h: { ...prev.h, [field]: val },
    }));
  };

  const setTextVal = (pid: string, val: string) => {
    onChangeForm((prev) => ({
      ...prev,
      v: { ...prev.v, [pid]: val },
    }));
  };

  const toggleItem = (key: string, val: 'ok' | 'no') => {
    onChangeForm((prev) => {
      const cur = getItemState(prev.st, key);
      const nextVal = cur.v === val ? null : val;
      return {
        ...prev,
        st: {
          ...prev.st,
          [key]: { ...cur, v: nextVal },
        },
      };
    });
  };

  const setItemObs = (key: string, obs: string) => {
    onChangeForm((prev) => {
      const cur = getItemState(prev.st, key);
      return {
        ...prev,
        st: {
          ...prev.st,
          [key]: { ...cur, o: obs },
        },
      };
    });
  };

  const markSectionAllOk = (pids: string[]) => {
    onChangeForm((prev) => {
      const nextSt = { ...prev.st };
      pids.forEach((pid) => {
        const key = `${kind}:${pid}`;
        const cur = getItemState(nextSt, key);
        if (!cur.v) {
          nextSt[key] = { ...cur, v: 'ok' };
        }
      });
      return { ...prev, st: nextSt };
    });
  };

  return (
    <>
      <button type="button" className="link" style={{ paddingLeft: 0 }} onClick={onBackHome}>
        ‹ Voltar (rascunho salvo)
      </button>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
        }}
      >
        <h3>{model.name}</h3>
        {model.logo ? (
          <img
            src={model.logo}
            alt={model.name}
            style={{ maxHeight: 40, maxWidth: '40%', objectFit: 'contain' }}
          />
        ) : null}
      </div>

      {flash && <div className={flash.isWarn ? 'warn' : 'flash'}>{flash.text}</div>}

      {kind === 's' && (
        <p className="mu">Preenchido com base na entrada. Altere só o que mudou.</p>
      )}

      <section>
        <div className="sh">
          <h2>Identificação</h2>
        </div>
        <div className="grid">
          <div className="fld">
            <label>Fabricante</label>
            <input
              value={form.h.fab || ''}
              onChange={(e) => setHeader('fab', e.target.value)}
            />
          </div>
          <div className="fld">
            <label>Modelo</label>
            <input value={model.name} readOnly />
          </div>
          <div className="fld w">
            <label>Nº de série</label>
            <input
              value={form.h.serie || ''}
              onChange={(e) => setHeader('serie', e.target.value)}
            />
          </div>
        </div>
      </section>

      {sections.map(([secName, ps]) => {
        const tx = ps.filter((p) => !ok2(p.type));
        const rw = ps.filter((p) => ok2(p.type));

        return (
          <section key={secName}>
            <div className="sh">
              <h2>{secName}</h2>
              {rw.length > 0 && (
                <button
                  type="button"
                  className="link"
                  onClick={() => markSectionAllOk(rw.map((p) => p.id))}
                >
                  Marcar tudo OK
                </button>
              )}
            </div>

            {tx.length > 0 && (
              <div className="grid">
                {tx.map((p) => (
                  <div key={p.id} className={`fld${p.type === 'area' ? ' w' : ''}`}>
                    <label>{p.label}</label>
                    {p.type === 'area' ? (
                      <textarea
                        value={form.v[p.id] || ''}
                        onChange={(e) => setTextVal(p.id, e.target.value)}
                      />
                    ) : (
                      <input
                        type={p.type === 'num' ? 'number' : 'text'}
                        inputMode={p.type === 'num' ? 'decimal' : undefined}
                        value={form.v[p.id] || ''}
                        onChange={(e) => setTextVal(p.id, e.target.value)}
                      />
                    )}
                  </div>
                ))}
              </div>
            )}

            {rw.map((p) => {
              const key = `${kind}:${p.id}`;
              const s = getItemState(form.st, key);
              const labels = LAB[p.type as 'ok' | 'sim'];
              const showObs = s.v === 'no' || Boolean(s.o);

              return (
                <div className="row" key={key}>
                  <div className="lab">
                    {p.label}
                    {p.q > 0 && <span className="q">× {p.q}</span>}
                  </div>
                  <div className="seg">
                    <button
                      type="button"
                      className={`sg${s.v === 'ok' ? ' on-ok' : ''}`}
                      onClick={() => toggleItem(key, 'ok')}
                    >
                      {labels[0]}
                    </button>
                    <button
                      type="button"
                      className={`sg${s.v === 'no' ? ' on-no' : ''}`}
                      onClick={() => toggleItem(key, 'no')}
                    >
                      {labels[1]}
                    </button>
                  </div>
                  <input
                    className="obs"
                    placeholder="Observação"
                    hidden={!showObs}
                    value={s.o || ''}
                    onChange={(e) => setItemObs(key, e.target.value)}
                  />
                </div>
              );
            })}
          </section>
        );
      })}
    </>
  );
};
