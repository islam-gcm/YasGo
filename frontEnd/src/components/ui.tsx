import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  AlertCircle,
  Check,
  FileCheck2,
  LoaderCircle,
  UploadCloud,
  X,
} from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

export const silk: Record<string, any> = {
  entrance: {
    initial: { opacity: 0, y: 14, filter: "blur(6px)" },
    animate: { opacity: 1, y: 0, filter: "blur(0px)" },
    transition: { duration: 0.42, ease: [0.22, 1, 0.36, 1] },
  },
  exit: {
    exit: { opacity: 0, y: -8, filter: "blur(4px)" },
    transition: { duration: 0.2, ease: "easeOut" },
  },
  press: { whileTap: { scale: 0.975 }, transition: { duration: 0.14 } },
  hover: { whileHover: { y: -2 }, transition: { duration: 0.18 } },
};

export function Page({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.main
      className={`page ${className}`}
      {...(reduce ? {} : silk.entrance)}
    >
      {children}
    </motion.main>
  );
}

export function Button({
  children,
  variant = "primary",
  busy = false,
  icon,
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  busy?: boolean;
  icon?: React.ReactNode;
}) {
  return (
    <motion.button
      className={`button button--${variant} ${className}`}
      {...silk.press}
      disabled={busy || props.disabled}
      {...(props as any)}
    >
      {busy ? <LoaderCircle className="spin" size={18} /> : icon}
      {children}
    </motion.button>
  );
}

export function Card({
  children,
  className = "",
  interactive = false,
}: {
  children: React.ReactNode;
  className?: string;
  interactive?: boolean;
}) {
  return (
    <motion.section
      className={`card ${className}`}
      {...(interactive ? silk.hover : {})}
    >
      {children}
    </motion.section>
  );
}

export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="field">
      <label className="field__control">
        <span className="field__label">{label}</span>
        {children}
      </label>
      {error ? (
        <span className="field__error">
          <AlertCircle size={14} />
          {error}
        </span>
      ) : hint ? (
        <span className="field__hint">{hint}</span>
      ) : null}
    </div>
  );
}

export function FileUpload({
  prompt = "Choose a file",
  helper = "PDF, JPG, PNG or WebP",
  existing = false,
  className = "",
  onChange,
  ...props
}: Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> & {
  prompt?: string;
  helper?: string;
  existing?: boolean;
}) {
  const [fileName, setFileName] = useState("");
  const ready = Boolean(fileName) || existing;

  return (
    <span className={`file-upload ${ready ? "has-file" : ""}`}>
      <span className="file-upload__icon" aria-hidden="true">
        {ready ? <FileCheck2 size={22} /> : <UploadCloud size={22} />}
      </span>
      <span className="file-upload__copy">
        <strong>{fileName || (existing ? "Document on file" : prompt)}</strong>
        <small>
          {fileName
            ? "Ready to upload"
            : existing
              ? "Select a new file only if you want to replace it"
              : helper}
        </small>
      </span>
      <span className="file-upload__action">
        {ready ? "Change" : "Browse"}
      </span>
      <input
        {...props}
        className={`file-upload__input ${className}`}
        type="file"
        onChange={(event) => {
          setFileName(event.target.files?.[0]?.name || "");
          onChange?.(event);
        }}
      />
    </span>
  );
}

export function EmptyState({
  icon,
  title,
  text,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  text: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="empty">
      <span className="empty__icon">{icon}</span>
      <h3>{title}</h3>
      <p>{text}</p>
      {action}
    </div>
  );
}

export function Status({ value }: { value: string }) {
  const normalized = value.toLowerCase();
  const positive = [
    "active",
    "approved",
    "accepted",
    "delivered",
    "online",
    "picked_up",
    "in_transit",
    "arrived",
  ].includes(normalized);
  const negative = [
    "blocked",
    "rejected",
    "declined",
    "cancelled",
    "expired",
    "no_drivers",
    "inactive",
  ].includes(normalized);
  return (
    <span
      className={`status ${positive ? "status--positive" : negative ? "status--negative" : ""}`}
    >
      <i />
      {value.replaceAll("_", " ")}
    </span>
  );
}

type ToastItem = { id: number; message: string; type: "success" | "error" };
const ToastContext = createContext<{
  toast: (message: string, type?: ToastItem["type"]) => void;
} | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const toast = useCallback(
    (message: string, type: ToastItem["type"] = "success") => {
      const id = Date.now();
      setItems((current) => [...current, { id, message, type }]);
      window.setTimeout(
        () => setItems((current) => current.filter((item) => item.id !== id)),
        4200,
      );
    },
    [],
  );
  const value = useMemo(() => ({ toast }), [toast]);
  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toast-stack" aria-live="polite">
        <AnimatePresence>
          {items.map((item) => (
            <motion.div
              key={item.id}
              className={`toast toast--${item.type}`}
              initial={{ opacity: 0, y: 24, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, x: 20 }}
            >
              {item.type === "success" ? (
                <Check size={18} />
              ) : (
                <AlertCircle size={18} />
              )}
              <span>{item.message}</span>
              <button
                onClick={() =>
                  setItems((current) =>
                    current.filter((toast) => toast.id !== item.id),
                  )
                }
                aria-label="Dismiss"
              >
                <X size={16} />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const value = useContext(ToastContext);
  if (!value) throw new Error("useToast must be used inside ToastProvider");
  return value;
}

export function Skeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="skeleton-list" aria-label="Loading">
      {Array.from({ length: rows }).map((_, index) => (
        <div className="skeleton" key={index}>
          <span />
          <span />
          <span />
        </div>
      ))}
    </div>
  );
}

export function Modal({
  open,
  title,
  children,
  onClose,
}: {
  open: boolean;
  title: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const dialog = dialogRef.current;
    const focusable = () =>
      Array.from(
        dialog?.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ) || [],
      );
    requestAnimationFrame(() => (focusable()[0] || dialog)?.focus());
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab") return;
      const items = focusable();
      if (!items.length) {
        event.preventDefault();
        dialog?.focus();
        return;
      }
      const first = items[0],
        last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", keydown);
    return () => {
      document.removeEventListener("keydown", keydown);
      previous?.focus();
    };
  }, [open]);
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={(event) =>
            event.target === event.currentTarget && onClose()
          }
        >
          <motion.section
            ref={dialogRef}
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            initial={{ opacity: 0, y: 40, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 30 }}
            transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="modal__head">
              <h2 id={titleId}>{title}</h2>
              <button
                type="button"
                onClick={onClose}
                aria-label={`Close ${title}`}
              >
                <X />
              </button>
            </div>
            {children}
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
