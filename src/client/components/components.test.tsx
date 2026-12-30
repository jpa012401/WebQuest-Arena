// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, expect, test } from 'vitest';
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
