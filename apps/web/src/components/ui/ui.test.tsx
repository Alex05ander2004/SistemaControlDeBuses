import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmDialog } from './confirm-dialog';
import { Pagination } from './pagination';

function DialogHost() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>abrir</button>
      <ConfirmDialog
        open={open}
        title="Eliminar"
        description="No se puede deshacer"
        confirmLabel="Sí, eliminar"
        onConfirm={() => setOpen(false)}
        onCancel={() => setOpen(false)}
      />
      <button>detrás</button>
    </>
  );
}

describe('ConfirmDialog', () => {
  it('atrapa el foco y lo devuelve al cerrar', async () => {
    const user = userEvent.setup();
    render(<DialogHost />);
    await user.click(screen.getByText('abrir'));

    const cancel = screen.getByRole('button', { name: 'Cancelar' });
    const confirm = screen.getByRole('button', { name: 'Sí, eliminar' });
    expect(cancel).toHaveFocus();
    await user.tab();
    expect(confirm).toHaveFocus();
    await user.tab();
    expect(cancel).toHaveFocus();
    await user.tab({ shift: true });
    expect(confirm).toHaveFocus();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('abrir')).toHaveFocus();
  });
});

describe('Pagination', () => {
  it('vuelve a la última página si la actual dejó de existir', () => {
    const onPageChange = vi.fn();
    render(<Pagination page={2} pageSize={10} total={10} onPageChange={onPageChange} />);
    expect(onPageChange).toHaveBeenCalledWith(1);
  });

  it('no cambia de página si la actual existe', () => {
    const onPageChange = vi.fn();
    render(<Pagination page={2} pageSize={10} total={11} onPageChange={onPageChange} />);
    expect(onPageChange).not.toHaveBeenCalled();
  });
});
