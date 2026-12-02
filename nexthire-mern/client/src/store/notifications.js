import { create } from 'zustand';
import { api } from '../lib/api';

export const useNotifications = create((set) => ({
  unread: 0,
  async refresh() {
    try {
      const data = await api('/notifications/count');
      set({ unread: data.unread });
    } catch {
      /* Keep the last observed count during a temporary network interruption. */
    }
  },
  clear() {
    set({ unread: 0 });
  },
}));
