import type { ButtonHTMLAttributes } from 'react';

const COLORS = {
  green: 'bg-green-600 hover:bg-green-500 border-green-400',
  blue: 'bg-blue-600 hover:bg-blue-500 border-blue-400',
  yellow: 'bg-yellow-600 hover:bg-yellow-500 border-yellow-400',
  red: 'bg-red-600 hover:bg-red-500 border-red-400',
  purple: 'bg-purple-600 hover:bg-purple-500 border-purple-400',
  slate: 'bg-slate-700 hover:bg-slate-600 border-slate-500',
};

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { color?: keyof typeof COLORS };

export const Button = ({ color = 'green', className = 'px-6 py-3 text-xl', type = 'button', ...rest }: Props) => (
  <button type={type} className={`retro-btn rounded text-white ${COLORS[color]} ${className}`} {...rest} />
);
