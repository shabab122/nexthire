import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { MessageCircle, Send, ShieldBan, Flag, ArrowLeft } from 'lucide-react';
import { useAuth } from '../store/auth';
import { api, avatarUrl } from '../lib/api';
import { useLiveResource } from '../lib/activity-hooks';
import { usePageTitle, useSafePage } from '../lib/hooks';
import { notify } from '../store/toast';
import { Resource, Badge, useAction } from '../components/WorkspaceUI';
import {
  PageIntro,
  Button,
  FormError,
  EmptyState,
  Avatar,
  Pagination,
  Textarea,
  Select,
  Modal,
  ConfirmDialog,
} from '../components/UI';

export function ConversationButton({ applicationId }) {
  const navigate = useNavigate(),
    [busy, setBusy] = useState(false);
  return (
    <Button
      className="btn-secondary btn-sm"
      loading={busy}
      onClick={async () => {
        setBusy(true);
        try {
          const { conversation } = await api('/messaging', {
            method: 'POST',
            body: { applicationId },
          });
          navigate('/dashboard/messages?conversation=' + conversation._id);
        } catch (error) {
          notify(error.message, 'error');
        } finally {
          setBusy(false);
        }
      }}
    >
      <MessageCircle size={15} />
      Message
    </Button>
  );
}
export default function Messages() {
  usePageTitle('Messages');
  const [params, setParams] = useSearchParams(),
    user = useAuth((state) => state.user);
  const conversations = useLiveResource('/messaging?page=' + (params.get('page') || 1), 15000);
  useSafePage(conversations.data?.pagination, setParams);
  const id = params.get('conversation');
  const select = (next) => {
    const query = new URLSearchParams(params);
    next ? query.set('conversation', next) : query.delete('conversation');
    setParams(query);
  };
  return (
    <>
      <PageIntro
        eyebrow="GOOD WORK STARTS WITH A CONVERSATION"
        title="Keep the conversation going."
      >
        Talk about an application with its candidate or hiring reviewer. Your messages stay private
        to the two participants.
      </PageIntro>
      <div className="messages-layout">
        <aside className="conversation-sidebar panel" aria-label="Conversations">
          <div className="conversation-sidebar-title">
            <h2>Your conversations</h2>
            <MessageCircle size={20} />
          </div>
          <Resource resource={conversations}>
            {({ conversations: items, pagination }) => (
              <>
                <div className="conversation-list">
                  {items.length ? (
                    items.map((item) => {
                      const person = user.role === 'candidate' ? item.recruiter : item.candidate;
                      return (
                        <button
                          className={'conversation-item ' + (id === item._id ? 'active' : '')}
                          key={item._id}
                          onClick={() => select(item._id)}
                          aria-pressed={id === item._id}
                        >
                          <Avatar name={person?.name} src={avatarUrl(person)} />
                          <span>
                            <strong>{person?.name || 'NextHire member'}</strong>
                            <small>{item.job?.title || 'Application conversation'}</small>
                            {item.blocked && <small>Messaging paused</small>}
                          </span>
                          {item.unread > 0 && <Badge status="verified">{item.unread}</Badge>}
                        </button>
                      );
                    })
                  ) : (
                    <p className="conversation-empty">
                      Open an application and choose Message to start a conversation.
                    </p>
                  )}
                </div>
                <Pagination
                  pagination={pagination}
                  onPage={(page) => {
                    const query = new URLSearchParams(params);
                    query.set('page', page);
                    setParams(query);
                  }}
                />
              </>
            )}
          </Resource>
        </aside>
        {id ? (
          <MessageThread
            key={id}
            id={id}
            onRead={conversations.refresh}
            onBack={() => select('')}
          />
        ) : (
          <div className="panel message-placeholder">
            <EmptyState
              icon={MessageCircle}
              title="A thoughtful hello can open a door."
              description="Choose a conversation, or start one from an application."
            />
          </div>
        )}
      </div>
    </>
  );
}
function MessageThread({ id, onRead, onBack }) {
  const user = useAuth((state) => state.user),
    thread = useLiveResource('/messaging/' + id, 15000),
    history = useLiveResource('/messaging/' + id + '/messages', 15000);
  const [older, setOlder] = useState([]),
    [cursor, setCursor] = useState(null),
    [loadedOlder, setLoadedOlder] = useState(false),
    [loadingOlder, setLoadingOlder] = useState(false);
  const [text, setText] = useState(''),
    [sending, setSending] = useState(false),
    [error, setError] = useState(''),
    [reporting, setReporting] = useState(null),
    [blockConfirm, setBlockConfirm] = useState(false);
  const attempt = useRef(null),
    list = useRef(null),
    stickToBottom = useRef(true);
  const latest = history.data?.messages.at(-1);
  useEffect(() => {
    if (history.data && !loadedOlder) setCursor(history.data.nextBefore);
  }, [history.data, loadedOlder]);
  useEffect(() => {
    if (!latest) return;
    const mark = () => {
      if (document.visibilityState !== 'hidden')
        api('/messaging/' + id + '/read', { method: 'POST', body: { through: latest._id } })
          .then(onRead)
          .catch(() => {});
    };
    mark();
    document.addEventListener('visibilitychange', mark);
    if (stickToBottom.current && list.current) list.current.scrollTop = list.current.scrollHeight;
    return () => document.removeEventListener('visibilitychange', mark);
  }, [id, latest?._id, onRead]);
  const messages = [
    ...new Map(
      [...older, ...(history.data?.messages || [])].map((item) => [item._id, item]),
    ).values(),
  ].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt) || a._id.localeCompare(b._id));
  async function loadOlder() {
    setLoadingOlder(true);
    setError('');
    try {
      const result = await api('/messaging/' + id + '/messages?before=' + cursor);
      setOlder((previous) => [...result.messages, ...previous]);
      setLoadedOlder(true);
      setCursor(result.nextBefore);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setLoadingOlder(false);
    }
  }
  async function send(event) {
    event.preventDefault();
    if (sending || !text.trim()) return;
    if (attempt.current?.text !== text.trim())
      attempt.current = { text: text.trim(), clientId: crypto.randomUUID() };
    setSending(true);
    setError('');
    try {
      await api('/messaging/' + id + '/messages', { method: 'POST', body: attempt.current });
      setText('');
      attempt.current = null;
      stickToBottom.current = true;
      history.refresh();
      thread.refresh();
      onRead();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setSending(false);
    }
  }
  return (
    <section className="panel message-thread" aria-label="Selected conversation">
      <Resource resource={thread}>
        {({ conversation }) => {
          const person =
            user.role === 'candidate' ? conversation.recruiter : conversation.candidate;
          return (
            <>
              <header className="message-thread-header">
                <button className="icon-button" onClick={onBack} aria-label="Back to conversations">
                  <ArrowLeft size={18} />
                </button>
                <Avatar name={person?.name} src={avatarUrl(person)} />
                <div>
                  <h2>{person?.name || 'NextHire member'}</h2>
                  <p>
                    {conversation.job?.title} · {conversation.job?.company}
                  </p>
                </div>
                <button
                  className="icon-button"
                  onClick={() => setBlockConfirm(true)}
                  aria-label={
                    conversation.blockedByMe ? 'Unblock conversation' : 'Block conversation'
                  }
                  title={conversation.blockedByMe ? 'Unblock conversation' : 'Block conversation'}
                >
                  <ShieldBan size={19} />
                </button>
              </header>
              {conversation.blocked && (
                <div className="notice message-paused">
                  Messaging is paused.{' '}
                  {conversation.blockedByMe
                    ? 'You can remove your block from the shield button.'
                    : 'History stays available for review and reporting.'}
                </div>
              )}
              <FormError message={error} />
              {history.error && <FormError message={history.error} />}
              <div
                className="message-history"
                ref={list}
                onScroll={() => {
                  const el = list.current;
                  stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
                }}
                aria-label="Message history"
              >
                {cursor && (
                  <Button
                    className="btn-secondary btn-sm older-messages"
                    loading={loadingOlder}
                    onClick={loadOlder}
                  >
                    Load earlier messages
                  </Button>
                )}
                {history.loading ? (
                  <p className="muted" role="status">
                    Loading messages…
                  </p>
                ) : messages.length ? (
                  messages.map((message) => (
                    <div
                      className={
                        'message-bubble ' +
                        (String(message.sender) === user._id ? 'mine' : 'theirs')
                      }
                      key={message._id}
                    >
                      <p>{message.text}</p>
                      <div>
                        <time dateTime={message.createdAt}>
                          {new Date(message.createdAt).toLocaleString()}
                        </time>
                        {String(message.sender) !== user._id && (
                          <button
                            aria-label={
                              'Report message sent ' + new Date(message.createdAt).toLocaleString()
                            }
                            onClick={() => setReporting(message)}
                          >
                            <Flag size={13} />
                            Report
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="message-first">
                    <MessageCircle size={30} />
                    <p>A clear introduction is a good place to start.</p>
                  </div>
                )}
              </div>
              <form className="message-compose" onSubmit={send}>
                <Textarea
                  label="Your message"
                  required
                  maxLength={4000}
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                  disabled={!conversation.canSend || sending}
                  placeholder={
                    conversation.canSend
                      ? 'Write a thoughtful message…'
                      : 'Messaging is currently unavailable.'
                  }
                />
                <div>
                  <small>{text.length}/4000</small>
                  <Button
                    type="submit"
                    className="btn-primary btn-sm"
                    loading={sending}
                    disabled={!conversation.canSend || !text.trim()}
                  >
                    <Send size={16} />
                    Send message
                  </Button>
                </div>
              </form>
              {reporting && (
                <Modal title="Report a received message" onClose={() => setReporting(null)}>
                  <ReportMessage
                    conversationId={id}
                    message={reporting}
                    onDone={() => setReporting(null)}
                  />
                </Modal>
              )}
              {blockConfirm && (
                <ConfirmDialog
                  title={
                    conversation.blockedByMe ? 'Remove your block?' : 'Block this conversation?'
                  }
                  description={
                    conversation.blockedByMe
                      ? 'Messages can resume if the other participant has not also blocked the conversation.'
                      : 'Both participants keep access to message history. New messages and queued message emails will stop while blocked.'
                  }
                  label={conversation.blockedByMe ? 'Unblock conversation' : 'Block conversation'}
                  onClose={() => setBlockConfirm(false)}
                  onConfirm={async () => {
                    await api('/messaging/' + id + '/block', {
                      method: 'PATCH',
                      body: { blocked: !conversation.blockedByMe },
                    });
                    thread.refresh();
                    onRead();
                  }}
                />
              )}
            </>
          );
        }}
      </Resource>
    </section>
  );
}
function ReportMessage({ conversationId, message, onDone }) {
  const [reason, setReason] = useState('harassment'),
    [details, setDetails] = useState('');
  const action = useAction();
  return (
    <form
      className="stack-form"
      onSubmit={(event) => {
        event.preventDefault();
        action.run(
          () =>
            api('/messaging/' + conversationId + '/report', {
              method: 'POST',
              body: { messageId: message._id, reason, details },
            }),
          onDone,
        );
      }}
    >
      <p className="muted">
        The administrator will receive this message and your explanation. The other participant will
        not see your report.
      </p>
      <blockquote className="reported-message">{message.text}</blockquote>
      <FormError message={action.error} />
      <Select
        label="Report reason"
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        options={[
          { value: 'harassment', label: 'Harassment' },
          { value: 'scam', label: 'Suspected scam' },
          { value: 'inappropriate', label: 'Inappropriate content' },
          { value: 'other', label: 'Other concern' },
        ]}
      />
      <Textarea
        label="What happened?"
        required
        minLength={10}
        maxLength={2000}
        value={details}
        onChange={(event) => setDetails(event.target.value)}
      />
      <Button type="submit" className="btn-primary" loading={action.busy}>
        Submit report
      </Button>
    </form>
  );
}
