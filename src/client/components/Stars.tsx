import { useState } from 'react';

const makeStars = () =>
  Array.from({ length: 50 }, () => ({
    left: `${Math.random() * 100}%`,
    top: `${Math.random() * 100}%`,
    animationDelay: `${Math.random() * 2}s`,
    animationDuration: `${1.5 + Math.random() * 1.5}s`,
  }));

export function Stars() {
  const [stars] = useState(makeStars);
  return (
    <div className="pointer-events-none fixed inset-0" aria-hidden="true">
      {stars.map((style, i) => (
        <div key={i} className="star" style={style} />
      ))}
    </div>
  );
}
