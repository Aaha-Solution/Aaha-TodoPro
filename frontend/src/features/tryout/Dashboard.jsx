import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Wrench,
  Plus,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Layers,
  Package,
  ArrowRight,
  Eye,
  Pencil,
} from 'lucide-react';
import { tryOutService } from '../../services/tryOutService';
import { formatDateDDMMYYYY } from '../../utils/dateUtils';
import { useAuth } from '../../hooks/useAuth';
import TryoutDetailsModal from './TryoutDetailsModal';

const TryoutDashboard = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const isAdmin =
    user?.role?.toUpperCase() === 'ADMIN' ||
    (user?.department || '').trim().toUpperCase() === 'QAD';
  const [stats, setStats] = useState({
    totalTrials: 0,
    okCount: 0,
    ngCount: 0,
    conditionalCount: 0,
    totalQty: 0,
    firstTimeRightRate: 0,
    recentTrials: [],
  });
  const [selectedTrial, setSelectedTrial] = useState(null);
  const [modalInitialEdit, setModalInitialEdit] = useState(false);

  const loadDashboard = async () => {
    const data = await tryOutService.getDashboardStats();
    setStats({
      totalTrials: data.totalTrials ?? data.activeTrials ?? 0,
      okCount: data.okCount ?? 0,
      ngCount: data.ngCount ?? 0,
      conditionalCount: data.conditionalCount ?? 0,
      totalQty: data.totalQty ?? 0,
      firstTimeRightRate: data.firstTimeRightRate ?? 0,
      recentTrials: Array.isArray(data.recentTrials) ? data.recentTrials : [],
    });
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const kpiCards = [
    {
      label: 'Total Tryouts',
      value: stats.totalTrials,
      icon: Layers,
      bg: 'bg-purple-50 text-purple-600',
      border: 'border-t-purple-500',
    },
    {
      label: 'OK Results',
      value: stats.okCount,
      icon: CheckCircle2,
      bg: 'bg-emerald-50 text-emerald-600',
      border: 'border-t-emerald-500',
    },
    {
      label: 'Conditional OK',
      value: stats.conditionalCount,
      icon: AlertTriangle,
      bg: 'bg-amber-50 text-amber-600',
      border: 'border-t-amber-500',
    },
    {
      label: 'NG Results',
      value: stats.ngCount,
      icon: XCircle,
      bg: 'bg-rose-50 text-rose-600',
      border: 'border-t-rose-500',
    },
    {
      label: 'Total Tryout Qty',
      value: stats.totalQty,
      icon: Package,
      bg: 'bg-blue-50 text-blue-600',
      border: 'border-t-blue-500',
    },
  ];

  const getResultBadge = (result) => {
    if (result === 'OK') {
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    }
    if (result === 'NG') {
      return 'bg-rose-50 text-rose-700 border-rose-200';
    }
    return 'bg-amber-50 text-amber-800 border-amber-200';
  };

  return (
    <div className="space-y-6 w-full max-w-full min-w-0">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Try Out Status Overview
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Tool & die trial run tracking, validation reports, and conditional deviation monitoring.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => navigate('/tryout-status/create-tryout')}
            className="h-9 px-4 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm shadow-purple-600/20 cursor-pointer transition"
          >
            <Plus className="w-4 h-4" />
            <span>Create Tryout</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className={`bg-white rounded-2xl p-4 border border-slate-200/90 border-t-[3px] ${card.border} shadow-2xs flex items-center justify-between`}
            >
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  {card.label}
                </p>
                <p className="text-2xl font-extrabold text-slate-900 mt-1">{card.value}</p>
              </div>
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${card.bg}`}>
                <Icon className="w-5 h-5" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Recent Tryouts Table */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Wrench className="w-4 h-4 text-purple-600" />
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
              Recent Tryouts
            </h2>
          </div>
          <button
            type="button"
            onClick={() => navigate('/tryout-status/all-tryouts')}
            className="text-xs font-semibold text-purple-600 hover:text-purple-700 flex items-center gap-1 cursor-pointer"
          >
            <span>View All</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">Tryout ID</th>
                <th className="py-3 px-4">Date of Tryout</th>
                <th className="py-3 px-4">Submitted By</th>
                <th className="py-3 px-4">Received From</th>
                <th className="py-3 px-4">Model / Application</th>
                <th className="py-3 px-4">Purpose</th>
                <th className="py-3 px-4 text-center">Qty</th>
                <th className="py-3 px-4 text-center">Result</th>
                <th className="py-3 px-4 text-right"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {stats.recentTrials.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-400">
                    No tryouts recorded yet. Click <strong>Create Tryout</strong> to log your first trial.
                  </td>
                </tr>
              ) : (
                stats.recentTrials.map((t) => (
                  <tr key={t.id || t.tryout_no} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono font-bold text-purple-700">
                      {t.tryout_no}
                    </td>
                    <td className="py-3 px-4 text-slate-700">
                      {formatDateDDMMYYYY(t.tryout_date) || '—'}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-800">{t.submitted_by || '—'}</td>
                    <td className="py-3 px-4 text-slate-700">{t.received_from || '—'}</td>
                    <td className="py-3 px-4 text-slate-800">{t.model_application || '—'}</td>
                    <td className="py-3 px-4 text-slate-700">{t.purpose || '—'}</td>
                    <td className="py-3 px-4 text-center font-semibold text-slate-800">
                      {t.tryout_qty ?? '—'}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${getResultBadge(
                          t.result
                        )}`}
                      >
                        {t.result || '—'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedTrial(t);
                            setModalInitialEdit(false);
                          }}
                          className="p-1.5 rounded-lg text-blue-600 hover:bg-blue-50 transition cursor-pointer"
                          title="View Complete Report"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {isAdmin && (() => {
                          const isRowClosed = String(t.overall_status || '').trim().toUpperCase() === 'CLOSED';
                          return (
                            <button
                              type="button"
                              disabled={isRowClosed}
                              onClick={() => {
                                if (isRowClosed) return;
                                setSelectedTrial(t);
                                setModalInitialEdit(true);
                              }}
                              className={`p-1.5 rounded-lg transition ${
                                isRowClosed
                                  ? 'text-slate-300 hover:bg-transparent cursor-not-allowed select-none opacity-50'
                                  : 'text-amber-600 hover:bg-amber-50 cursor-pointer'
                              }`}
                              title={isRowClosed ? 'Tryout is closed. Editing is disabled.' : 'Edit Tryout (Admin Only)'}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          );
                        })()}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <TryoutDetailsModal
        isOpen={Boolean(selectedTrial)}
        trial={selectedTrial}
        initialEditMode={modalInitialEdit}
        onClose={() => {
          setSelectedTrial(null);
          setModalInitialEdit(false);
        }}
        onUpdated={() => {
          loadDashboard();
        }}
      />
    </div>
  );
};

export default TryoutDashboard;
