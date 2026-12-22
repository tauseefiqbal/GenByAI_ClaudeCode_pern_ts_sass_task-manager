import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface OrgState {
  /** The organization the user is currently working in (an id, not a cached copy of org data). */
  currentOrgId: string | null;
  setCurrentOrgId: (id: string | null) => void;
}

export const useOrgStore = create<OrgState>()(
  persist(
    (set) => ({ currentOrgId: null, setCurrentOrgId: (currentOrgId) => set({ currentOrgId }) }),
    { name: 'keystone-org' },
  ),
);
