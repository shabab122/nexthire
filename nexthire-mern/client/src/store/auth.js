import { create } from 'zustand';
import { api } from '../lib/api';

let initializing = false;
export const useAuth = create((set, get) => ({
  user: null,
  ready: false,
  async initialize() {
    if (get().ready || initializing) return;
    initializing = true;
    try {
      const { user } = await api('/auth/me');
      set({ user, ready: true });
    } catch {
      set({ user: null, ready: true });
    } finally {
      initializing = false;
    }
  },
  setUser(user) {
    set({ user, ready: true });
  },
  async refresh() {
    const { user } = await api('/auth/me');
    set({ user });
    return user;
  },
  async logout() {
    await api('/auth/logout', { method: 'POST' });
    set({ user: null });
  },
}));
