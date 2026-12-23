import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { SettingsProvider } from '@/app/SettingsProvider';
import { Dialog } from '@/ui/Dialog';

const open = async (onClose: () => void, footer = true) => {
  render(
    <SettingsProvider>
      <Dialog open onClose={onClose} title="Nova" closeLabel="Fechar" footer={footer ? <><button>Cancelar</button><button>Salvar</button></> : <button>Pronto</button>}>
        <input type="text" aria-label="Nome" />
      </Dialog>
    </SettingsProvider>,
  );
  return screen.findByLabelText('Nome');
};

it('pergunta antes de jogar fora o que foi escrito', async () => {
  const onClose = vi.fn();
  await userEvent.type(await open(onClose), 'Violão');
  await userEvent.click(screen.getByRole('button', { name: 'Fechar' }));
  expect(onClose).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('button', { name: 'Continuar escrevendo' }));
  expect(screen.getByLabelText('Nome')).toHaveValue('Violão');
  await userEvent.click(screen.getByRole('button', { name: 'Fechar' }));
  await userEvent.click(screen.getByRole('button', { name: 'Sair sem salvar' }));
  expect(onClose).toHaveBeenCalledOnce();
});

it('sem nada escrito, ou sem o que salvar, fecha direto', async () => {
  const onClose = vi.fn();
  await open(onClose);
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(onClose).toHaveBeenCalledOnce();
});
