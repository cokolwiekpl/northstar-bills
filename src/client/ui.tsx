import type { ComponentChildren, RefObject } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { t } from "./i18n";

const ICONS = {
  share: "M10 12V3M6.5 6L10 2.5 13.5 6M4 10v6.5h12V10",
  settings: "M3 6h7M14 6h3M3 14h3M10 14h7M12 4v4M8 12v4",
  plus: "M10 4v12M4 10h12",
  check: "M4 10.5l4 4 8-9",
  copy: "M7 7h9v9H7zM4 13V4h9",
  close: "M5 5l10 10M15 5L5 15",
  undo: "M7 4L3.5 7.5 7 11M4 7.5h7.5a4.25 4.25 0 010 8.5H8",
  chevron: "M5 8l5 5 5-5",
  light: "M10 6.5a3.5 3.5 0 110 7 3.5 3.5 0 010-7zM10 2v1.5M10 16.5V18M2 10h1.5M16.5 10H18M4.3 4.3l1.1 1.1M14.6 14.6l1.1 1.1M15.7 4.3l-1.1 1.1M5.4 14.6l-1.1 1.1",
  dark: "M16.5 12A7 7 0 018 3.5a7 7 0 108.5 8.5z",
} as const;

export const Icon = ({ name }: { name: keyof typeof ICONS }) => (
  <svg class="icon" viewBox="0 0 20 20" aria-hidden="true">
    <path d={ICONS[name]} />
  </svg>
);

/** Decorative: the name always stands next to it. The colour follows the person's place on the list. */
export const Avatar = ({ name, index }: { name: string; index: number }) => (
  <span class={`avatar tone-${index % 5}`} aria-hidden="true">
    {[...name][0]?.toLocaleUpperCase("pl")}
  </span>
);

interface ModalProps {
  title: string;
  onClose: () => void;
  /** Close through this ref after saving, so the browser returns focus to where the user was. */
  dialogRef?: RefObject<HTMLDialogElement | null>;
  compact?: boolean;
  children: ComponentChildren;
}

export function Modal({ title, compact, onClose, dialogRef, children }: ModalProps) {
  const own = useRef<HTMLDialogElement>(null);
  const ref = dialogRef ?? own;
  useLayoutEffect(() => {
    ref.current!.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      class={compact ? "compact" : ""}
      aria-label={title}
      onClose={onClose}
      onMouseDown={(e) => e.target === ref.current && ref.current!.close()}
    >
      <div class="sheet">
        <header class="sheet-head">
          <h2>{title}</h2>
          <button type="button" class="quiet square" aria-label={t.close} onClick={() => ref.current!.close()}>
            <Icon name="close" />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

/** Runs one request at a time and keeps its error next to the form that caused it. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const running = useRef(false);
  const run = async (action: () => Promise<void>) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      running.current = false;
      setBusy(false);
    }
  };
  return { busy, error, run };
}

export const ErrorText = ({ text, id }: { text?: string; id?: string }) =>
  text ? <p class="error" role="alert" id={id}>{text}</p> : null;

/** Marks a control as invalid and links it to the ErrorText with the same id. */
export const invalid = (text: string | undefined, id: string) =>
  text ? { "aria-invalid": true, "aria-describedby": id } : {};

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** Shown when the browser refuses to copy directly. */
export function CopyDialog(props: { title: string; text: string; onCopied: () => void; onClose: () => void }) {
  const area = useRef<HTMLTextAreaElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [failed, setFailed] = useState(false);
  useLayoutEffect(() => {
    area.current!.focus();
    area.current!.select();
  }, []);
  const copy = async () => {
    area.current!.select();
    // execCommand is deprecated but still works where the clipboard API is blocked.
    if (document.execCommand("copy") || (await copyText(props.text))) {
      props.onCopied();
      dialog.current!.close();
    } else setFailed(true);
  };
  return (
    <Modal title={props.title} onClose={props.onClose} dialogRef={dialog}>
      <textarea ref={area} readOnly rows={Math.min(10, props.text.split("\n").length + 1)} aria-label={props.title} value={props.text} />
      {failed && <p class="hint" role="status">{t.copyBlocked}</p>}
      <button class="primary" onClick={copy}>
        <Icon name="copy" /> {t.copy}
      </button>
    </Modal>
  );
}
