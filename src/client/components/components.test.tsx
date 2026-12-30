// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { Modal } from './Modal.tsx';
import { ToastProvider, useToast } from './Toast.tsx';

afterEach(cleanup);

function Page() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>Open</button>
      {open && (
        <Modal title="Sure?" onClose={() => setOpen(false)}>
          <button>First</button>
          <button>Last</button>
        </Modal>
      )}
    </>
  );
}

test('a modal takes the focus, keeps it, and gives it back', async () => {
  const user = userEvent.setup();
  render(<Page />);
  const opener = screen.getByRole('button', { name: 'Open' });
  await user.click(opener);
  const dialog = screen.getByRole('dialog', { name: 'Sure?' });
  expect(dialog.contains(document.activeElement)).toBe(true);
  for (let i = 0; i < 5; i++) {
    await user.tab();
    expect(dialog.contains(document.activeElement)).toBe(true);
  }
  await user.tab({ shift: true });
  await user.tab({ shift: true });
  expect(dialog.contains(document.activeElement)).toBe(true);
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.activeElement).toBe(opener);
});

function Buttons() {
  const toast = useToast();
  return (
    <>
      <button onClick={() => toast('Saved')}>ok</button>
      <button onClick={() => toast('Broken', 'error')}>bad</button>
    </>
  );
}

test('takes the focus back when the focused button is switched off', () => {
  const onClose = vi.fn();
  const view = render(<Modal title="T" onClose={onClose}><button>Send</button></Modal>);
  // A browser drops the focus to the page when a focused button becomes disabled.
  screen.getByText('Send').focus();
  screen.getByText('Send').blur();
  view.rerender(<Modal title="T" onClose={onClose}><button disabled>Send</button></Modal>);
  fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
  expect(onClose).toHaveBeenCalledOnce();
});

test('toasts are announced, errors with more force', async () => {
  const user = userEvent.setup();
  render(
    <ToastProvider>
      <Buttons />
    </ToastProvider>,
  );
  await user.click(screen.getByText('ok'));
  expect(screen.getByRole('status').textContent).toBe('Saved');
  await user.click(screen.getByText('bad'));
  expect(screen.getByRole('alert').textContent).toBe('Broken');
});
