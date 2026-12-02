import { useState } from 'react';
import { Upload, FileText, ShieldCheck, Trash2 } from 'lucide-react';
import { useAuth } from '../store/auth';
import { api, fileUrl, avatarUrl } from '../lib/api';
import { Avatar, FormError, ConfirmDialog } from './UI';
import { useAction } from './WorkspaceUI';

export default function ProfileMedia() {
  const user = useAuth((state) => state.user);
  const setUser = useAuth((state) => state.setUser);
  const refresh = useAuth((state) => state.refresh);
  const [remove, setRemove] = useState('');
  const action = useAction();
  async function upload(event, kind) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    const limit = (kind === 'resume' ? 5 : 3) * 1024 * 1024;
    if (file.size > limit) {
      action.setError('This file is too large. CVs can be up to 5 MB and photos up to 3 MB.');
      input.value = '';
      return;
    }
    const body = new FormData();
    body.append('file', file);
    await action.run(
      () => api('/files/' + kind, { method: 'POST', body }),
      (result) => setUser(result.user),
    );
    input.value = '';
  }
  return (
    <section className="panel profile-media-card">
      <div className="media-heading">
        <div>
          <span className="eyebrow">READY WHEN OPPORTUNITY CALLS</span>
          <h2>Your photo & documents</h2>
        </div>
        <ShieldCheck size={25} />
      </div>
      <FormError message={action.error} />
      <div className="media-row">
        <Avatar name={user.name} src={avatarUrl(user)} large />
        <div className="media-copy">
          <h3>A face to your name.</h3>
          <p>Your photo follows your profile’s visibility. Use a PNG, JPEG or WebP, up to 3 MB.</p>
        </div>
        <div className="media-controls">
          <label
            className={
              'btn btn-secondary btn-sm upload-button ' + (action.busy ? 'is-disabled' : '')
            }
          >
            <Upload size={16} />
            {user.avatarFile ? 'Change photo' : 'Upload photo'}
            <input
              type="file"
              aria-label="Upload profile photo"
              accept="image/png,image/jpeg,image/webp"
              disabled={action.busy}
              onChange={(event) => upload(event, 'avatar')}
            />
          </label>
          {user.avatarFile && (
            <button
              className="text-link danger-text"
              disabled={action.busy}
              onClick={() => setRemove('avatar')}
            >
              Remove photo
            </button>
          )}
        </div>
      </div>
      {user.role === 'candidate' && (
        <div className="media-row resume-media-row">
          <span className="feature-icon">
            <FileText size={26} />
          </span>
          <div className="media-copy">
            <h3>{user.resumeFile?.name || 'Keep your CV ready.'}</h3>
            <p>
              {user.resumeFile
                ? Math.ceil(user.resumeFile.size / 1024) + ' KB · Private PDF'
                : 'Upload a PDF, up to 5 MB. Your CV is shared only when you apply.'}
            </p>
            <small>Previously submitted applications keep the CV you sent at that time.</small>
          </div>
          <div className="media-controls">
            {user.resumeFile && (
              <a
                className="text-link"
                href={fileUrl(user.resumeFile.fileId)}
                target="_blank"
                rel="noopener noreferrer"
              >
                Download CV
              </a>
            )}
            <label
              className={
                'btn btn-primary btn-sm upload-button ' + (action.busy ? 'is-disabled' : '')
              }
            >
              <Upload size={16} />
              {user.resumeFile ? 'Replace CV' : 'Upload CV'}
              <input
                type="file"
                aria-label="Upload CV"
                accept=".pdf,application/pdf"
                disabled={action.busy}
                onChange={(event) => upload(event, 'resume')}
              />
            </label>
            {user.resumeFile && (
              <button
                className="text-link danger-text"
                disabled={action.busy}
                onClick={() => setRemove('resume')}
              >
                Remove current CV
              </button>
            )}
          </div>
        </div>
      )}
      {action.busy && (
        <p className="muted" role="status">
          Saving your upload…
        </p>
      )}
      {remove && (
        <ConfirmDialog
          title={remove === 'resume' ? 'Remove your current CV?' : 'Remove your profile photo?'}
          description={
            remove === 'resume'
              ? 'This removes the CV from your profile. Applications you already submitted keep their original CV.'
              : 'Your profile will use your initials again.'
          }
          label="Remove"
          danger
          onClose={() => setRemove('')}
          onConfirm={async () => {
            await api('/files/' + remove, { method: 'DELETE' });
            await refresh();
          }}
        />
      )}
    </section>
  );
}
