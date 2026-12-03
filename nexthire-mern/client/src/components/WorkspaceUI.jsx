import { useState } from 'react';
import { BadgeCheck, Building2, Eye, EyeOff, Search } from 'lucide-react';
import { Field, Loading, ErrorState, Avatar } from './UI';
import { notify } from '../store/toast';

export function Badge({ status, children }) {
  return (
    <span className={'workspace-badge badge-' + (status || 'neutral')}>
      {status === 'verified' && <BadgeCheck size={15} />}
      {children ?? (status || '').replaceAll('_', ' ')}
    </span>
  );
}
export function CompanyLogo({ company, large = false }) {
  const [failed, setFailed] = useState(false);
  return company?.logoUrl && !failed ? (
    <img
      className={'company-logo ' + (large ? 'is-large' : '')}
      src={company.logoUrl}
      alt={company.name + ' logo'}
      onError={() => setFailed(true)}
      loading="lazy"
      referrerPolicy="no-referrer"
    />
  ) : (
    <Avatar name={company?.name || 'Company'} company large={large} />
  );
}
export function Resource({ resource, children }) {
  if (resource.loading) return <Loading />;
  if (resource.error) return <ErrorState message={resource.error} retry={resource.refresh} />;
  if (!resource.data) return null;
  return typeof children === 'function' ? children(resource.data) : children;
}
export function SearchBox({ placeholder = 'Search', value, onChange, onSubmit }) {
  return (
    <form className="workspace-search" onSubmit={onSubmit}>
      <Search size={18} aria-hidden="true" />
      <input
        aria-label={placeholder}
        placeholder={placeholder}
        maxLength={100}
        value={value}
        onChange={onChange}
      />
      <button className="btn btn-primary btn-sm" type="submit">
        Search
      </button>
    </form>
  );
}
export function PasswordInput({ label, value, onChange, autoComplete = 'new-password', ...props }) {
  const [visible, setVisible] = useState(false);
  return (
    <Field label={label}>
      {(id) => (
        <div className="password-field">
          <input
            {...props}
            id={id}
            required
            type={visible ? 'text' : 'password'}
            maxLength={72}
            value={value}
            onChange={onChange}
            autoComplete={autoComplete}
          />
          <button
            type="button"
            aria-label={visible ? 'Hide password' : 'Show password'}
            onClick={() => setVisible(!visible)}
          >
            {visible ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
      )}
    </Field>
  );
}
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function run(task, complete) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await task();
      if (typeof result?.message === 'string') notify(result.message);
      await complete?.(result);
      return result;
    } catch (failure) {
      setError(failure.message);
      return null;
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, run, setError };
}
export function WorkspaceHero({ eyebrow, title, description, children }) {
  return (
    <section className="workspace-hero">
      <div>
        <span className="eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {children || (
        <span className="workspace-hero-symbol" aria-hidden="true">
          <Building2 size={56} strokeWidth={1.3} />
        </span>
      )}
    </section>
  );
}
