import api from './api';
import { storage } from '../utils/storage';

let localTryoutsStore = [];

const computeLocalStats = () => {
  const totalTrials = localTryoutsStore.length;
  const okCount = localTryoutsStore.filter((t) => t.result === 'OK').length;
  const ngCount = localTryoutsStore.filter((t) => t.result === 'NG').length;
  const conditionalCount = localTryoutsStore.filter((t) => t.result === 'Conditional OK').length;
  const totalQty = localTryoutsStore.reduce((sum, t) => sum + (Number(t.tryout_qty) || 0), 0);
  const firstTimeRightRate =
    totalTrials > 0 ? Number((((okCount + conditionalCount) / totalTrials) * 100).toFixed(1)) : 0;

  return {
    totalTrials,
    okCount,
    ngCount,
    conditionalCount,
    totalQty,
    firstTimeRightRate,
    recentTrials: localTryoutsStore.slice(0, 6),
  };
};

const getUserParams = () => {
  const currentUser = storage.getUser();
  if (!currentUser) return {};
  return {
    user_name: currentUser.name,
    user_email: currentUser.email,
    user_id: currentUser.id,
    role: currentUser.role,
    user_department: currentUser.department,
  };
};

export const tryOutService = {
  getNextTryoutNo: async () => {
    try {
      const res = await api.get('/tryout-status/next-req-no');
      return (
        res.data?.data?.nextReqNo ||
        res.data?.data?.nextTryoutNo ||
        res.data?.nextReqNo ||
        res.data?.nextTryoutNo ||
        'TRY-1'
      );
    } catch {
      let max = 0;
      for (const t of localTryoutsStore) {
        const match = String(t.tryout_no || '').match(/(\d+)/);
        if (match) {
          const num = parseInt(match[1], 10);
          if (num > max) max = num;
        }
      }
      return `TRY-${max + 1}`;
    }
  },

  getDashboardStats: async () => {
    try {
      const res = await api.get('/tryout-status/dashboard', { params: getUserParams() });
      return res.data?.data || res.data || computeLocalStats();
    } catch {
      return computeLocalStats();
    }
  },

  getTrialRuns: async () => {
    try {
      const res = await api.get('/tryout-status/trials', { params: getUserParams() });
      const data = res.data?.data ?? res.data;
      return Array.isArray(data) ? data : [];
    } catch {
      return [...localTryoutsStore];
    }
  },

  createTrialRun: async (payload) => {
    try {
      const res = await api.post('/tryout-status/trials', payload);
      return res.data?.data || res.data;
    } catch (err) {
      if (err.response) {
        throw err;
      }
      const nextId = localTryoutsStore.length + 1;
      const fallbackRecord = {
        id: nextId,
        ...payload,
        tryout_no: payload.tryout_no || `TRY-${nextId}`,
        created_at: new Date().toISOString(),
      };
      localTryoutsStore.unshift(fallbackRecord);
      return fallbackRecord;
    }
  },

  updateTrialRun: async (id, payload) => {
    try {
      const res = await api.put(`/tryout-status/trials/${id}`, payload);
      return res.data?.data || res.data;
    } catch (err) {
      if (err.response) {
        throw err;
      }
      const idx = localTryoutsStore.findIndex((t) => Number(t.id) === Number(id));
      if (idx !== -1) {
        localTryoutsStore[idx] = {
          ...localTryoutsStore[idx],
          ...payload,
          updated_at: new Date().toISOString(),
        };
        return localTryoutsStore[idx];
      }
      return { id, ...payload };
    }
  },

  deleteTrialRun: async (id) => {
    try {
      const res = await api.delete(`/tryout-status/trials/${id}`);
      return res.data;
    } catch (err) {
      if (err.response) throw err;
      localTryoutsStore = localTryoutsStore.filter((t) => Number(t.id) !== Number(id));
      return { success: true };
    }
  },

  uploadAttachments: async (fileList) => {
    const formData = new FormData();
    for (const file of fileList) {
      formData.append('files', file);
    }
    const res = await api.post('/tryout-status/upload', formData);
    return res.data?.data?.files || res.data?.files || [];
  },
};
