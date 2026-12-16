import React, { useCallback, useEffect, useState } from 'react';
import { CreditCard, Download, FileSpreadsheet, Plus, Receipt, Search } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { downloadExcelWorkbook, downloadFeeReceiptPdf, downloadPdfTableReport } from '../../lib/exportReports';
import type { Announcement, AuthUser } from '../../types/erp';
import { ErpShell, type NavItem } from '../ErpShell';
import { KpiMetric, ModalDialog, SectionHeader, SimpleBarChart, StatusText } from '../ui/ErpPrimitives';
import type { StudentRow } from './SharedDirectoryPanel';

interface AccountsOverviewResponse {
  feeAccounts: Array<{
    id: number;
    student_id: number;
    roll_number: string;
    student_name: string;
    email: string;
    dept_code: string;
    academic_year: string;
    semester: number;
    tuition_fee: number;
    hostel_library_fee: number;
    exam_fee: number;
    total_amount: number;
    paid_amount: number;
    pending_amount: number;
    due_date: string;
    status: string;
  }>;
  payments: Array<{
    id: number;
    receipt_number: string;
    roll_number: string;
    student_name: string;
    dept_code: string;
    semester: number;
    academic_year: string;
    amount: number;
    payment_mode: string;
    transaction_ref: string;
    paid_at: string;
  }>;
  summary: {
    total_billed: number;
    total_collected: number;
    total_pending: number;
    overdue_accounts: number;
    paid_accounts: number;
  };
  modeBreakdown: Array<{
    payment_mode: string;
    tx_count: number;
    total_amount: number;
  }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'ledger', label: 'Fee Ledger & Dues', icon: CreditCard },
  { id: 'receipts', label: 'Receipts & Reports', icon: Receipt },
];

export function AccountsDashboard({
  user,
  announcements,
  onLogout,
}: {
  user: AuthUser;
  announcements: Announcement[];
  onLogout: () => void;
}) {
  const [activeTab, setActiveTab] = useState('ledger');
  const [data, setData] = useState<AccountsOverviewResponse | null>(null);
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [banner, setBanner] = useState('');

  // Payment modal state
  const [payTarget, setPayTarget] = useState<AccountsOverviewResponse['feeAccounts'][0] | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMode, setPayMode] = useState('UPI');
  const [payRef, setPayRef] = useState('');

  // New ledger modal
  const [newLedgerOpen, setNewLedgerOpen] = useState(false);
  const [newStudentId, setNewStudentId] = useState('');
  const [newSemester, setNewSemester] = useState('5');
  const [newTuition, setNewTuition] = useState('75000');
  const [newHostel, setNewHostel] = useState('18000');
  const [newExamFee, setNewExamFee] = useState('2500');
  const [newDueDate, setNewDueDate] = useState('2027-01-15');

  const loadData = useCallback(async () => {
    const qs = new URLSearchParams();
    if (search.trim()) qs.set('search', search.trim());
    if (statusFilter) qs.set('status', statusFilter);
    const [accRes, stRes] = await Promise.all([
      apiRequest<AccountsOverviewResponse>(`/accounts/overview?${qs.toString()}`),
      apiRequest<{ students: StudentRow[] }>('/directory/students?page=1&pageSize=50'),
    ]);
    setData(accRes);
    setStudents(stRes.students);
    if (stRes.students.length > 0 && !newStudentId) {
      setNewStudentId(String(stRes.students[0].id));
    }
  }, [search, statusFilter, newStudentId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTarget) return;
    const res = await apiRequest<{ receiptNumber: string }>('/accounts/payments', {
      method: 'POST',
      body: JSON.stringify({
        feeAccountId: payTarget.id,
        amount: Number(payAmount),
        paymentMode: payMode,
        transactionRef: payRef,
      }),
    });
    setPayTarget(null);
    setBanner(`Payment recorded. Official Receipt: ${res.receiptNumber}`);
    await loadData();
  };

  const handleCreateLedger = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/accounts/fee-accounts', {
      method: 'POST',
      body: JSON.stringify({
        studentId: Number(newStudentId),
        semester: Number(newSemester),
        academicYear: '2026-27',
        tuitionFee: Number(newTuition),
        hostelLibraryFee: Number(newHostel),
        examFee: Number(newExamFee),
        dueDate: newDueDate,
      }),
    });
    setNewLedgerOpen(false);
    setBanner('New student fee ledger created.');
    await loadData();
  };

  return (
    <ErpShell
      user={user}
      navItems={NAV_ITEMS}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      announcements={announcements}
      onLogout={onLogout}
    >
      {!data ? (
        <div className="p-8 text-sm text-slate-500">Loading Accounts &amp; Fee Ledger...</div>
      ) : (
        <div className="space-y-6">
          {banner ? (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800 flex justify-between">
              <span>{banner}</span>
              <button type="button" onClick={() => setBanner('')} className="underline">
                Dismiss
              </button>
            </div>
          ) : null}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiMetric label="Total Billed Tuition" value={`₹${data.summary.total_billed.toLocaleString('en-IN')}`} />
            <KpiMetric
              label="Total Collected"
              value={`₹${data.summary.total_collected.toLocaleString('en-IN')}`}
              tone="success"
            />
            <KpiMetric
              label="Pending Dues"
              value={`₹${data.summary.total_pending.toLocaleString('en-IN')}`}
              tone="warning"
            />
            <KpiMetric
              label="Overdue Accounts"
              value={data.summary.overdue_accounts}
              tone={data.summary.overdue_accounts > 0 ? 'danger' : 'success'}
            />
          </div>

          {activeTab === 'ledger' && (
            <div className="space-y-4">
              <SectionHeader
                title="Student Fee Accounts & Pending Dues"
                actions={
                  <>
                    <button
                      type="button"
                      onClick={() => setNewLedgerOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Create Fee Ledger</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadExcelWorkbook('Fee_Ledger_Report.xlsx', 'FeeAccounts', data.feeAccounts)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
                      <span>Excel</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadPdfTableReport(
                          'Fee_Receivables_Report.pdf',
                          'Accounts Department Fee Ledger',
                          'Academic Year 2026-2027',
                          ['Roll No', 'Student', 'Dept', 'Sem', 'Total', 'Paid', 'Pending', 'Status'],
                          data.feeAccounts.map((f) => [
                            f.roll_number,
                            f.student_name,
                            f.dept_code,
                            f.semester,
                            f.total_amount,
                            f.paid_amount,
                            f.pending_amount,
                            f.status,
                          ])
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-900 text-xs font-semibold text-white hover:bg-blue-800"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>PDF Report</span>
                    </button>
                  </>
                }
              />

              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="p-4 border-b border-slate-200 flex flex-wrap gap-3">
                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Search roll number or student name..."
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">All Statuses</option>
                    <option value="OVERDUE">OVERDUE</option>
                    <option value="PENDING">PENDING</option>
                    <option value="PARTIAL">PARTIAL</option>
                    <option value="PAID">PAID</option>
                  </select>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Student</th>
                        <th className="px-4 py-3 font-semibold">Dept / Sem</th>
                        <th className="px-4 py-3 font-semibold text-right">Total</th>
                        <th className="px-4 py-3 font-semibold text-right">Paid</th>
                        <th className="px-4 py-3 font-semibold text-right">Pending</th>
                        <th className="px-4 py-3 font-semibold">Due Date</th>
                        <th className="px-4 py-3 font-semibold">Status</th>
                        <th className="px-4 py-3 font-semibold text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.feeAccounts.map((fa) => (
                        <tr key={fa.id} className="hover:bg-slate-50">
                          <td className="px-4 py-3">
                            <div className="font-semibold text-slate-900">{fa.student_name}</div>
                            <div className="font-mono text-[11px] text-slate-500">{fa.roll_number}</div>
                          </td>
                          <td className="px-4 py-3">
                            {fa.dept_code} · Sem {fa.semester}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">
                            ₹{fa.total_amount.toLocaleString('en-IN')}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700">
                            ₹{fa.paid_amount.toLocaleString('en-IN')}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">
                            ₹{fa.pending_amount.toLocaleString('en-IN')}
                          </td>
                          <td className="px-4 py-3 font-mono">{fa.due_date}</td>
                          <td className="px-4 py-3">
                            <StatusText status={fa.status} />
                          </td>
                          <td className="px-4 py-3 text-right">
                            {fa.pending_amount > 0 ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setPayTarget(fa);
                                  setPayAmount(String(fa.pending_amount));
                                  setPayRef(`TXN${Date.now().toString().slice(-6)}`);
                                }}
                                className="px-3 py-1.5 rounded bg-blue-900 text-white font-semibold hover:bg-blue-800 whitespace-nowrap"
                              >
                                Collect Payment
                              </button>
                            ) : (
                              <span className="text-slate-400">Settled</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'receipts' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-4">
                <SimpleBarChart
                  title="Collection by Payment Mode (INR)"
                  items={data.modeBreakdown.map((m) => ({
                    label: m.payment_mode,
                    value: m.total_amount,
                    secondary: `${m.tx_count} txns`,
                  }))}
                />
              </div>

              <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200">
                  <h3 className="text-sm font-semibold text-slate-900">Issued Fee Payment Receipts</h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Receipt No</th>
                        <th className="px-4 py-3 font-semibold">Student</th>
                        <th className="px-4 py-3 font-semibold">Mode / Ref</th>
                        <th className="px-4 py-3 font-semibold text-right">Amount</th>
                        <th className="px-4 py-3 font-semibold text-right">Download</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.payments.map((p) => (
                        <tr key={p.id} className="hover:bg-slate-50">
                          <td className="px-4 py-3 font-mono font-semibold text-blue-900">{p.receipt_number}</td>
                          <td className="px-4 py-3">
                            <div className="font-semibold text-slate-900">{p.student_name}</div>
                            <div className="font-mono text-[11px] text-slate-500">{p.roll_number}</div>
                          </td>
                          <td className="px-4 py-3 text-slate-600">
                            {p.payment_mode} · <span className="font-mono">{p.transaction_ref}</span>
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">
                            ₹{p.amount.toLocaleString('en-IN')}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => downloadFeeReceiptPdf(p)}
                              className="inline-flex items-center gap-1 text-blue-800 hover:underline font-semibold"
                            >
                              <Download className="h-3.5 w-3.5" />
                              <span>Receipt PDF</span>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          <ModalDialog
            open={!!payTarget}
            title={payTarget ? `Record Payment — ${payTarget.student_name}` : 'Record Payment'}
            onClose={() => setPayTarget(null)}
          >
            {payTarget ? (
              <form onSubmit={handleRecordPayment} className="space-y-4">
                <div className="text-xs text-slate-600">
                  Roll Number: <span className="font-mono font-semibold">{payTarget.roll_number}</span> · Pending Balance:{' '}
                  <span className="font-mono font-semibold">₹{payTarget.pending_amount.toLocaleString('en-IN')}</span>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Amount (INR)</label>
                  <input
                    type="number"
                    min={1}
                    max={payTarget.pending_amount}
                    required
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Mode</label>
                  <select
                    value={payMode}
                    onChange={(e) => setPayMode(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="UPI">UPI</option>
                    <option value="NET_BANKING">Net Banking</option>
                    <option value="CARD">Card</option>
                    <option value="BANK_CHALLAN">Bank Challan</option>
                    <option value="CASH">Cash Counter</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Transaction Reference</label>
                  <input
                    type="text"
                    required
                    value={payRef}
                    onChange={(e) => setPayRef(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 px-4 bg-blue-900 text-white text-xs font-semibold rounded-lg hover:bg-blue-800"
                >
                  Confirm Payment &amp; Issue Receipt
                </button>
              </form>
            ) : null}
          </ModalDialog>

          <ModalDialog
            open={newLedgerOpen}
            title="Create Student Fee Account"
            onClose={() => setNewLedgerOpen(false)}
          >
            <form onSubmit={handleCreateLedger} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Student</label>
                <select
                  value={newStudentId}
                  onChange={(e) => setNewStudentId(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.roll_number} — {s.full_name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Semester</label>
                  <input
                    type="number"
                    min={1}
                    max={8}
                    value={newSemester}
                    onChange={(e) => setNewSemester(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Due Date</label>
                  <input
                    type="date"
                    value={newDueDate}
                    onChange={(e) => setNewDueDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tuition</label>
                  <input
                    type="number"
                    value={newTuition}
                    onChange={(e) => setNewTuition(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Hostel/Lib</label>
                  <input
                    type="number"
                    value={newHostel}
                    onChange={(e) => setNewHostel(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Exam Fee</label>
                  <input
                    type="number"
                    value={newExamFee}
                    onChange={(e) => setNewExamFee(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="w-full py-2.5 px-4 bg-blue-900 text-white text-xs font-semibold rounded-lg hover:bg-blue-800"
              >
                Create Fee Account
              </button>
            </form>
          </ModalDialog>
        </div>
      )}
    </ErpShell>
  );
}
