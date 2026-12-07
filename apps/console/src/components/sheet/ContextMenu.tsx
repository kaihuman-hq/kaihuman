import { useEffect } from 'preact/hooks';
import type { ColumnFormat } from './contract';
import type { Axis, SheetController } from './controller';

export interface MenuState {
  x: number;
  y: number;
}

const FORMATS: Array<[string, ColumnFormat | undefined]> = [
  ['Automatic', undefined],
  ['Number', 'number'],
  ['Integer', 'integer'],
  ['Currency', 'currency'],
  ['Percent', 'percent'],
  ['Date', 'date'],
  ['Text', 'text'],
];

export function ContextMenu({
  ctl,
  state,
  onClose,
}: {
  ctl: SheetController;
  state: MenuState;
  onClose: () => void;
}) {
  useEffect(() => {
    const close = () => onClose();
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [onClose]);

  const item = (label: string, run: () => void) => (
    <button
      type="button"
      role="menuitem"
      class="block w-full px-3 py-1 text-left text-xs hover:opacity-70"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={() => {
        run();
        onClose();
      }}
    >
      {label}
    </button>
  );
  const s = (op: 'insert-before' | 'insert-after' | 'delete', axis: Axis) => () =>
    ctl.structure(op, axis);
  const ro = ctl.readOnly;
  return (
    <div
      role="menu"
      class="fixed z-50 py-1 shadow-lg"
      style={{
        left: state.x,
        top: state.y,
        background: 'var(--los-bg)',
        border: '1px solid var(--los-border)',
        color: 'var(--los-fg)',
        minWidth: 170,
      }}
    >
      {!ro && (
        <>
          {item('Insert row above', s('insert-before', 'row'))}
          {item('Insert row below', s('insert-after', 'row'))}
          {item('Delete row(s)', s('delete', 'row'))}
          <hr style={{ borderColor: 'var(--los-border)' }} />
          {item('Insert column left', s('insert-before', 'col'))}
          {item('Insert column right', s('insert-after', 'col'))}
          {item('Delete column(s)', s('delete', 'col'))}
          <hr style={{ borderColor: 'var(--los-border)' }} />
          <div class="px-3 pt-1 text-xs" style={{ color: 'var(--los-muted)' }}>
            Column format
          </div>
          {FORMATS.map(([label, f]) => item(label, () => ctl.setFormat(f)))}
        </>
      )}
    </div>
  );
}
