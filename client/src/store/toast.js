import { create } from 'zustand';
export const useToast = create((set) => ({
  messages: [],
  dismiss: (id) => set((state) => ({ messages: state.messages.filter((item) => item.id !== id) })),
  show(message, type = 'success') {
    const id = crypto.randomUUID();
    set((state) => ({ messages: [...state.messages.slice(-3), { id, message, type }] }));
    setTimeout(
      () => set((state) => ({ messages: state.messages.filter((item) => item.id !== id) })),
      5500,
    );
  },
}));
export const notify = (message, type) => useToast.getState().show(message, type);
