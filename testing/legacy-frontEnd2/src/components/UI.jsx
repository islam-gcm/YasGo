import {
  Check,
  ChevronRight,
  LoaderCircle,
  PackageOpen,
  X,
} from "lucide-react";
import { useEffect, useId, useRef } from "react";
import { stop, title } from "../lib/format";
export { MiniRouteMap } from "./RouteMap";

export function Button({
  children,
  variant = "primary",
  size = "md",
  loading = false,
  className = "",
  ...props
}) {
  return (
    <button
      className={`btn btn--${variant} btn--${size} ${className}`}
      disabled={loading || props.disabled}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? (
        <LoaderCircle className="spin" size={18} aria-hidden="true" />
      ) : null}
      {children}
    </button>
  );
}

export function IconButton({ label, className = "", children, ...props }) {
  return (
    <button
      className={`icon-btn ${className}`}
      aria-label={label}
      title={label}
      {...props}
    >
      {children}
    </button>
  );
}

export function Field({ label, hint, className = "", children }) {
  return (
    <label className={`field ${className}`}>
      <span className="field__label">{label}</span>
      {children}
      {hint ? <small>{hint}</small> : null}
    </label>
  );
}

export function Badge({ value = "unknown" }) {
  const normalized = String(value).toLowerCase();
  return (
    <span className={`badge badge--${normalized}`}>{title(normalized)}</span>
  );
}

export function Sheet({
  title: sheetTitle,
  subtitle,
  onClose,
  children,
  wide = false,
}) {
  const dialogRef = useRef(null);
  const onCloseRef = useRef(onClose);
  const titleId = useId();
  onCloseRef.current = onClose;

  useEffect(() => {
    const dialog = dialogRef.current;
    const previouslyFocused = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focusable = () =>
      Array.from(
        dialog?.querySelectorAll(
          'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
        ) || [],
      ).filter((element) => !element.hidden);
    (focusable()[0] || dialog)?.focus();

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab") return;
      const controls = focusable();
      if (!controls.length) {
        event.preventDefault();
        dialog?.focus();
        return;
      }
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus();
    };
  }, []);

  return (
    <div
      className="sheet-layer"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <section
        ref={dialogRef}
        tabIndex="-1"
        className={`sheet ${wide ? "sheet--wide" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="sheet__grab" />
        <header className="sheet__header">
          <div>
            <h2 id={titleId}>{sheetTitle}</h2>
            {subtitle ? <p>{subtitle}</p> : null}
          </div>
          <IconButton label="Close" onClick={onClose}>
            <X size={21} />
          </IconButton>
        </header>
        <div className="sheet__content">{children}</div>
      </section>
    </div>
  );
}

export function Confirm({
  open,
  title: confirmTitle,
  message,
  cancelLabel = "Keep it",
  confirmLabel = "Confirm",
  danger = false,
  busy = false,
  onCancel,
  onConfirm,
}) {
  if (!open) return null;
  return (
    <Sheet title={confirmTitle} onClose={onCancel}>
      <p className="confirm-copy">{message}</p>
      <div className="sheet-actions">
        <Button variant="soft" disabled={busy} onClick={onCancel}>
          {cancelLabel}
        </Button>
        <Button
          variant={danger ? "danger" : "primary"}
          loading={busy}
          onClick={onConfirm}
        >
          {confirmLabel}
        </Button>
      </div>
    </Sheet>
  );
}

export function Empty({
  icon: Icon = PackageOpen,
  title: emptyTitle,
  text,
  action,
}) {
  return (
    <div className="empty">
      <span>
        <Icon size={28} />
      </span>
      <h3>{emptyTitle}</h3>
      <p>{text}</p>
      {action}
    </div>
  );
}

export function Loading({ rows = 3 }) {
  return (
    <div className="loading-list" role="status" aria-label="Loading content">
      {Array.from({ length: rows }, (_, index) => (
        <div className="skeleton" aria-hidden="true" key={index} />
      ))}
      <span className="sr-only">Loading…</span>
    </div>
  );
}

export function RouteLine({ from, to, compact = false }) {
  return (
    <div
      className={`route-line ${compact ? "route-line--compact" : ""}`}
      aria-label={`Route from ${stop(from)} to ${stop(to)}`}
    >
      <div>
        <span className="route-dot route-dot--pink" />
        <p>
          <small>Pickup</small>
          <strong>{stop(from)}</strong>
        </p>
      </div>
      <i />
      <div>
        <span className="route-dot" />
        <p>
          <small>Destination</small>
          <strong>{stop(to)}</strong>
        </p>
      </div>
    </div>
  );
}

export function Stepper({ current, steps }) {
  const index = steps.findIndex((step) => step.value === current);
  return (
    <div className="stepper" aria-label="Delivery progress">
      {steps.map((step, stepIndex) => (
        <div
          className={stepIndex <= index ? "active" : ""}
          aria-current={step.value === current ? "step" : undefined}
          key={step.value}
        >
          <span>{stepIndex < index ? <Check size={14} /> : stepIndex + 1}</span>
          <small>{step.label}</small>
        </div>
      ))}
    </div>
  );
}

export function RowButton({
  icon: Icon,
  title: rowTitle,
  detail,
  onClick,
  danger = false,
  trailing,
}) {
  return (
    <button
      className={`row-button ${danger ? "row-button--danger" : ""}`}
      onClick={onClick}
    >
      <span className="row-button__icon">
        <Icon size={20} />
      </span>
      <span>
        <strong>{rowTitle}</strong>
        {detail ? <small>{detail}</small> : null}
      </span>
      {trailing || <ChevronRight size={19} />}
    </button>
  );
}

export function RatingInput({ value, onChange }) {
  return (
    <div className="rating-input" role="radiogroup" aria-label="Rating">
      {[1, 2, 3, 4, 5].map((rating) => (
        <button
          type="button"
          role="radio"
          aria-checked={rating === value}
          aria-label={`${rating} star${rating === 1 ? "" : "s"}`}
          onClick={() => onChange(rating)}
          className={rating <= value ? "active" : ""}
          key={rating}
        >
          ★
        </button>
      ))}
    </div>
  );
}

export function FileDrop({
  label,
  file,
  accept = "image/jpeg,image/png,application/pdf",
  onChange,
  imageOnly = false,
  required = !imageOnly,
}) {
  return (
    <label className={`file-drop ${file ? "file-drop--ready" : ""}`}>
      <input
        type="file"
        required={required}
        aria-label={label}
        accept={imageOnly ? "image/jpeg,image/png,image/webp" : accept}
        onChange={(event) => onChange(event.target.files?.[0] || null)}
      />
      <span>{file ? <Check size={20} /> : <PackageOpen size={20} />}</span>
      <strong>{file ? file.name : label}</strong>
      <small>
        {file
          ? `${Math.ceil(file.size / 1024)} KB · tap to replace`
          : `${required ? "Required" : "Optional"} · tap to choose a file`}
      </small>
    </label>
  );
}
