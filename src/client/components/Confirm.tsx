import { Button } from './Button.tsx';
import { Modal } from './Modal.tsx';

type Props = { title: string; message: string; action: string; onConfirm: () => void; onClose: () => void };

export const Confirm = ({ title, message, action, onConfirm, onClose }: Props) => (
  <Modal title={title} onClose={onClose}>
    <p className="mb-6 text-lg text-gray-300">{message}</p>
    <div className="flex justify-end gap-3">
      <Button color="slate" className="px-4 py-2 text-lg" onClick={onClose}>
        Cancel
      </Button>
      <Button color="red" className="px-4 py-2 text-lg" onClick={onConfirm}>
        {action}
      </Button>
    </div>
  </Modal>
);
