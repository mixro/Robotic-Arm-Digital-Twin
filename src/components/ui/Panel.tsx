import type { ReactNode } from 'react';

export function Card({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <section className="card">
      <h2>
        {title}
        {hint && <span> · {hint}</span>}
      </h2>
      {children}
    </section>
  );
}
