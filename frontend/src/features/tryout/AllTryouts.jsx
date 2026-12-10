import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus,
  Search,
  RefreshCw,
  RotateCcw,
  Pencil,
  AlertCircle,
  Eye,
} from 'lucide-react';
import { tryOutService } from '../../services/tryOutService';
import { formatDateDDMMYYYY } from '../../utils/dateUtils';
import { DEPARTMENTS } from '../../utils/constants';
import { useAuth } from '../../hooks/useAuth';
import AttachmentThumbnail from '../../components/common/AttachmentThumbnail';
import TryoutDetailsModal from './TryoutDetailsModal';

const PURPOSE_OPTIONS = ['New', 'Modification', 'Validation', 'Problem Solving'];
const RESULT_OPTIONS = ['OK', 'NG', 'Conditional OK'];
const OVERALL_STATUS_OPTIONS = ['Open', 'Validation', 'Pending Approval', 'Approved', 'Closed'];

const AllTryouts = () => {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [trials, setTrials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [purposeFilter, setPurposeFilter] = useState('All');
  const [resultFilter, setResultFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [deptFilter, setDeptFilter] = useState('All');
  const [selectedTrial, setSelectedTrial] = useState(null);
  const [modalInitialEdit, setModalInitialEdit] = useState(false);

  const isAdmin =
    user?.role?.toUpperCase() === 'ADMIN' ||
    (user?.department || '').trim().toUpperCase() === 'QAD';

  const fetchTrials = async () => {
    setLoading(true);
    try {
      const list = await tryOutService.getTrialRuns();
      setTrials(Array.isArray(list) ? list : []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTrials();
  }, []);

  const filteredTrials = useMemo(() => {
    const q = search.trim().toLowerCase();
    return trials.filter((t) => {
      const matchesSearch =
        !q ||
        String(t.tryout_no || '').toLowerCase().includes(q) ||
        String(t.submitted_by || '').toLowerCase().includes(q) ||
        String(t.received_from || '').toLowerCase().includes(q) ||
        String(t.model_application || '').toLowerCase().includes(q) ||
        String(t.observation || '').toLowerCase().includes(q) ||
        String(t.validation_report || '').toLowerCase().includes(q) ||
        String(t.approved_by || '').toLowerCase().includes(q) ||
        String(t.remarks || '').toLowerCase().includes(q);

      const matchesPurpose = purposeFilter === 'All' || t.purpose === purposeFilter;
      const matchesResult = resultFilter === 'All' || t.result === resultFilter;
      const matchesStatus =
        statusFilter === 'All' || (t.overall_status || 'Open') === statusFilter;
      const matchesDept =
        deptFilter === 'All' ||
        String(t.received_from || '').toUpperCase() === deptFilter.toUpperCase();

      return matchesSearch && matchesPurpose && matchesResult && matchesStatus && matchesDept;
    });
  }, [trials, search, purposeFilter, resultFilter, statusFilter, deptFilter]);

  const getResultBadge = (result) => {
    if (result === 'OK') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    if (result === 'NG') return 'bg-rose-50 text-rose-700 border-rose-200';
    return 'bg-amber-50 text-amber-800 border-amber-200';
  };

  return (
    <div className="space-y-5 w-full max-w-full min-w-0">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            All Tryouts
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Complete register of tool, die, and process tryouts with validation reports and deviation tracking.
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

      {/* Filters */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-2xs space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Tryout ID, model, submitted by, approved by..."
              className="w-full h-[38px] pl-9 pr-3 bg-slate-50 border border-slate-200 rounded-[10px] text-xs outline-none focus:bg-white focus:border-purple-500"
            />
          </div>

          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="h-[38px] px-3 bg-slate-50 border border-slate-200 rounded-[10px] text-xs font-semibold text-slate-700 outline-none cursor-pointer"
          >
            <option value="All">All Departments</option>
            {DEPARTMENTS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <select
            value={purposeFilter}
            onChange={(e) => setPurposeFilter(e.target.value)}
            className="h-[38px] px-3 bg-slate-50 border border-slate-200 rounded-[10px] text-xs font-semibold text-slate-700 outline-none cursor-pointer"
          >
            <option value="All">All Purposes</option>
            {PURPOSE_OPTIONS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          <select
            value={resultFilter}
            onChange={(e) => setResultFilter(e.target.value)}
            className="h-[38px] px-3 bg-slate-50 border border-slate-200 rounded-[10px] text-xs font-semibold text-slate-700 outline-none cursor-pointer"
          >
            <option value="All">All Results</option>
            {RESULT_OPTIONS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="flex-1 h-[38px] px-3 bg-slate-50 border border-slate-200 rounded-[10px] text-xs font-semibold text-slate-700 outline-none cursor-pointer"
            >
              <option value="All">All Statuses</option>
              {OVERALL_STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            {(search ||
              deptFilter !== 'All' ||
              purposeFilter !== 'All' ||
              resultFilter !== 'All' ||
              statusFilter !== 'All') && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setDeptFilter('All');
                  setPurposeFilter('All');
                  setResultFilter('All');
                  setStatusFilter('All');
                }}
                className="h-[38px] px-2.5 rounded-[10px] bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer"
                title="Reset filters"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Master Table */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-3 text-center">SL</th>
                <th className="py-3 px-3 whitespace-nowrap">TRYOUT ID / REF NO.</th>
                <th className="py-3 px-3 whitespace-nowrap">DATE OF TRYOUT</th>
                <th className="py-3 px-3 whitespace-nowrap">RECEIVED ON</th>
                <th className="py-3 px-3 whitespace-nowrap">SUBMITTED BY</th>
                <th className="py-3 px-3 whitespace-nowrap">RECEIVED FROM</th>
                <th className="py-3 px-3 whitespace-nowrap">MODEL / APPLICATION</th>
                <th className="py-3 px-3 whitespace-nowrap">PURPOSE</th>
                <th className="py-3 px-3 text-center whitespace-nowrap">QTY</th>
                <th className="py-3 px-3 min-w-[160px]">OBSERVATION</th>
                <th className="py-3 px-3 text-center whitespace-nowrap">VALIDATION REPORT</th>
                <th className="py-3 px-3 text-center whitespace-nowrap">RESULT</th>
                <th className="py-3 px-3 text-center whitespace-nowrap">APPROVED ATTACHMENT</th>
                <th className="py-3 px-3 whitespace-nowrap">APPROVED BY / DATE</th>
                <th className="py-3 px-3 text-center whitespace-nowrap">OVERALL STATUS</th>
                <th className="py-3 px-3 min-w-[140px]">REMARKS</th>
                <th className="py-3 px-3 text-right whitespace-nowrap"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={17} className="py-12 text-center text-slate-400">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-purple-600" />
                    Loading tryout records...
                  </td>
                </tr>
              ) : filteredTrials.length === 0 ? (
                <tr>
                  <td colSpan={17} className="py-12 text-center text-slate-400">
                    <AlertCircle className="w-7 h-7 mx-auto mb-2 text-slate-300" />
                    <p className="font-semibold text-slate-600">No tryout records found</p>
                  </td>
                </tr>
              ) : (
                filteredTrials.map((t, idx) => {
                  const files = Array.isArray(t.validation_attachments) ? t.validation_attachments : [];
                  const approvedFiles = Array.isArray(t.approved_attachments) ? t.approved_attachments : [];
                  return (
                    <tr key={t.id || t.tryout_no} className="hover:bg-slate-50/70 align-top">
                      <td className="py-3 px-3 text-center font-mono text-slate-400">{idx + 1}</td>
                      <td className="py-3 px-3 font-mono font-bold text-purple-700 whitespace-nowrap">
                        {t.tryout_no}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-slate-700">
                        {formatDateDDMMYYYY(t.tryout_date) || '—'}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-slate-700">
                        {formatDateDDMMYYYY(t.received_on) || '—'}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap font-medium text-slate-800">
                        {t.submitted_by || '—'}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-slate-700">
                        {t.received_from || '—'}
                      </td>
                      <td className="py-3 px-3 text-slate-800 font-medium">
                        {t.model_application || '—'}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-slate-700">
                        {t.purpose || '—'}
                      </td>
                      <td className="py-3 px-3 text-center font-semibold text-slate-800">
                        {t.tryout_qty ?? '—'}
                      </td>
                      <td className="py-3 px-3 text-slate-700 max-w-[220px]">
                        <div className="line-clamp-2" title={t.observation}>
                          {t.observation || '—'}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-center align-middle">
                        <div className="flex flex-col items-center justify-center gap-1">
                          {t.validation_report && (
                            <div
                              className="font-medium text-slate-700 truncate max-w-[130px]"
                              title={t.validation_report}
                            >
                              {t.validation_report}
                            </div>
                          )}
                          {files.length > 0 ? (
                            <AttachmentThumbnail rawAttachment={files} />
                          ) : !t.validation_report ? (
                            <span className="text-slate-300 font-mono text-xs select-none">—</span>
                          ) : null}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${getResultBadge(
                            t.result
                          )}`}
                        >
                          {t.result || '—'}
                        </span>
                        {t.result === 'Conditional OK' && (
                          <div className="text-[10px] text-amber-800 font-medium mt-1">
                            {t.deviation_days != null ? `${t.deviation_days} day(s)` : ''}
                            {t.deviation_start_date && t.deviation_close_date && (
                              <div>
                                {formatDateDDMMYYYY(t.deviation_start_date)} –{' '}
                                {formatDateDDMMYYYY(t.deviation_close_date)}
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-center align-middle">
                        <div className="flex items-center justify-center">
                          <AttachmentThumbnail rawAttachment={approvedFiles} />
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-slate-700">
                        <div className="font-medium text-slate-800">{t.approved_by || '—'}</div>
                        {t.approval_date && (
                          <div className="text-[10px] text-slate-500">
                            {formatDateDDMMYYYY(t.approval_date)}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <span className="inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                          {t.overall_status || 'Open'}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-slate-700 max-w-[200px]">
                        <div className="line-clamp-2" title={t.remarks || ''}>
                          {t.remarks || '—'}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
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
                  );
                })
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
        onUpdated={(updatedTrial) => {
          setTrials((prev) =>
            prev.map((item) => (item.id === updatedTrial.id ? updatedTrial : item))
          );
          setSelectedTrial(updatedTrial);
        }}
      />
    </div>
  );
};

export default AllTryouts;
