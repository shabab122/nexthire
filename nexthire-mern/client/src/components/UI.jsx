import { useEffect, useRef, useId, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  X,
  CircleAlert,
  CheckCircle2,
  LoaderCircle,
  BriefcaseBusiness,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { useToast } from '../store/toast';
import { statusLabel, initials, colorClass } from '../lib/format';

export function Logo({ light = false }) {
  return (
    <Link to="/" className={`brand ${light ? 'brand-light' : ''}`} aria-label="NextHire home">
      <span className="brand-symbol">
        n<span>h</span>
      </span>
      <span>
        next<span className="brand-word">hire</span>
        <span className="brand-period">.</span>
      </span>
    </Link>
  );
}
export function Button({ children, loading, disabled, className = '', ...props }) {
  return (
    <button
      {...props}
      className={`btn ${className}`}
      disabled={loading || disabled}
      aria-busy={Boolean(loading)}
    >
      {loading && <LoaderCircle size={17} className="spin" aria-hidden="true" />}
      {children}
    </button>
  );
}
export function Loading({ label = 'Loading…' }) {
  return (
    <div className="loading-state" role="status">
      <LoaderCircle className="spin" size={25} />
      <span>{label}</span>
    </div>
  );
}
export function SkeletonCards({ count = 6 }) {
  return (
    <div className="job-grid" role="status" aria-label="Loading jobs">
      {Array.from({ length: count }, (_, i) => (
        <div className="job-card skeleton-card" key={i}>
          <div className="skeleton skeleton-square" />
          <div className="skeleton" />
          <div className="skeleton short" />
          <div className="skeleton" />
        </div>
      ))}
    </div>
  );
}
export function ErrorState({ message, retry }) {
  return (
    <div className="error-state" role="alert">
      <CircleAlert size={24} />
      <h3>We couldn’t load this</h3>
      <p>{message}</p>
      {retry && (
        <button className="btn btn-secondary" onClick={retry}>
          Try again
        </button>
      )}
    </div>
  );
}
export function EmptyState({
  title = 'Nothing here yet',
  description,
  action,
  icon: Icon = Search,
}) {
  return (
    <div className="empty-state">
      <span className="empty-icon">
        <Icon size={28} />
      </span>
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  );
}
export function Field({ label, error, hint, className = '', children }) {
  const id = useId();
  return (
    <div className={`field ${className}`}>
      <label htmlFor={id}>{label}</label>
      {typeof children === 'function' ? children(id) : children}
      {hint && <small className="field-hint">{hint}</small>}
      {error && <small className="field-error">{error}</small>}
    </div>
  );
}
export function Input({ label, hint, className, ...props }) {
  return (
    <Field label={label} hint={hint} className={className}>
      {(id) => <input id={id} {...props} />}
    </Field>
  );
}
export function Textarea({ label, hint, className, ...props }) {
  return (
    <Field label={label} hint={hint} className={className}>
      {(id) => <textarea id={id} rows={5} {...props} />}
    </Field>
  );
}
export function Select({ label, options, hint, className, ...props }) {
  return (
    <Field label={label} hint={hint} className={className}>
      {(id) => (
        <select id={id} {...props}>
          {options.map((option) =>
            typeof option === 'string' ? (
              <option key={option} value={option}>
                {option}
              </option>
            ) : (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ),
          )}
        </select>
      )}
    </Field>
  );
}
export function FormError({ message }) {
  return message ? (
    <div className="form-error" role="alert">
      <CircleAlert size={18} />
      <span>{message}</span>
    </div>
  ) : null;
}
export function StatusBadge({ status }) {
  return <span className={`status-badge status-${status}`}>{statusLabel(status)}</span>;
}
export function Avatar({ name, large = false, company = false, src }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  const className =
    'avatar ' +
    colorClass(name) +
    (large ? ' avatar-large' : '') +
    (company ? ' company-avatar' : '');
  return src && !failed ? (
    <img
      className={className + ' photo-avatar'}
      src={src}
      alt={name || 'Profile photo'}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
    />
  ) : (
    <span className={className} aria-hidden="true">
      {initials(name)}
    </span>
  );
}
export function Pagination({ pagination, onPage }) {
  if (!pagination || pagination.pages <= 1) return null;
  return (
    <nav className="pagination" aria-label="Pagination">
      <button
        className="btn btn-secondary btn-sm"
        disabled={pagination.page <= 1}
        onClick={() => onPage(pagination.page - 1)}
      >
        <ChevronLeft size={16} />
        Previous
      </button>
      <span>
        Page {pagination.page} of {pagination.pages}
      </span>
      <button
        className="btn btn-secondary btn-sm"
        disabled={pagination.page >= pagination.pages}
        onClick={() => onPage(pagination.page + 1)}
      >
        Next
        <ChevronRight size={16} />
      </button>
    </nav>
  );
}
export function Toasts() {
  const { messages, dismiss } = useToast();
  return (
    <div className="toasts" aria-live="polite" aria-atomic="false">
      {messages.map((item) => (
        <div key={item.id} className={`toast toast-${item.type}`}>
          {item.type === 'error' ? <CircleAlert size={20} /> : <CheckCircle2 size={20} />}
          <span>{item.message}</span>
          <button onClick={() => dismiss(item.id)} aria-label="Dismiss notification">
            <X size={16} />
          </button>
        </div>
      ))}
    </div>
  );
}
export function Modal({ title, onClose, busy = false, children }) {
  const dialog = useRef(null);
  const titleId = useId();
  const closeRef = useRef(onClose);
  const busyRef = useRef(busy);
  closeRef.current = onClose;
  busyRef.current = busy;
  useEffect(() => {
    const element = dialog.current;
    const focusBefore = document.activeElement;
    element.showModal();
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      element.close();
      document.body.style.overflow = oldOverflow;
      focusBefore?.focus?.();
    };
  }, []);
  return (
    <dialog
      className="modal"
      ref={dialog}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        if (!busyRef.current) closeRef.current();
      }}
      onClick={(event) => {
        if (event.target === dialog.current && !busy) onClose();
      }}
    >
      <div className="modal-inner">
        <div className="modal-header">
          <h2 id={titleId}>{title}</h2>
          <button
            className="icon-button"
            onClick={onClose}
            disabled={busy}
            aria-label="Close dialog"
          >
            <X size={21} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function ConfirmDialog({
  title,
  description,
  onClose,
  onConfirm,
  label = 'Confirm',
  danger = false,
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <Modal title={title} onClose={onClose} busy={busy}>
      <p className="muted">{description}</p>
      <FormError message={error} />
      <div className="modal-actions">
        <button className="btn btn-secondary" disabled={busy} onClick={onClose}>
          Cancel
        </button>
        <Button
          className={danger ? 'btn-danger' : 'btn-primary'}
          loading={busy}
          onClick={async () => {
            setBusy(true);
            setError('');
            try {
              await onConfirm();
              onClose();
            } catch (error) {
              setError(error.message);
            } finally {
              setBusy(false);
            }
          }}
        >
          {label}
        </Button>
      </div>
    </Modal>
  );
}
export function PageIntro({ eyebrow, title, children, action }) {
  return (
    <div className="page-intro">
      <div>
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h1>{title}</h1>
        {children && <p>{children}</p>}
      </div>
      {action}
    </div>
  );
}
export function StatCard({ label, value, icon: Icon = BriefcaseBusiness }) {
  return (
    <div className="stat-card">
      <span className="stat-icon">
        <Icon size={21} />
      </span>
      <strong>{value ?? '—'}</strong>
      <span>{label}</span>
    </div>
  );
}
