import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { useAuth } from '../store/auth';
import { useNotifications } from '../store/notifications';

export default function NotificationBell() {
  const user = useAuth((state) => state.user);
  const unread = useNotifications((state) => state.unread);
  const refresh = useNotifications((state) => state.refresh);
  const clear = useNotifications((state) => state.clear);
  useEffect(() => {
    clear();
    if (!user?._id) return;
    refresh();
    const update = () => {
      if (document.visibilityState !== 'hidden') refresh();
    };
    const timer = setInterval(update, 30000);
    window.addEventListener('notifications-updated', update);
    document.addEventListener('visibilitychange', update);
    return () => {
      clearInterval(timer);
      window.removeEventListener('notifications-updated', update);
      document.removeEventListener('visibilitychange', update);
    };
  }, [user?._id, refresh, clear]);
  if (!user) return null;
  return (
    <Link
      className="notification-bell icon-button"
      to={user.role === 'admin' ? '/admin/notifications' : '/dashboard/notifications'}
      aria-label={'Notifications' + (unread ? ', ' + unread + ' unread' : '')}
    >
      <Bell size={21} />
      {unread > 0 && (
        <span className="notification-count" aria-hidden="true">
          {unread > 99 ? '99+' : unread}
        </span>
      )}
    </Link>
  );
}
