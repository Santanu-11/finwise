"use client";

import { useEffect, useId, useRef } from "react";

export default function Dialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-xl rounded-3xl bg-surface p-6 text-ink sm:p-8"
    >
      <h2 id={id} className="wide mb-6 text-2xl font-bold text-ink">
        {title}
      </h2>
      {children}
    </dialog>
  );
}
