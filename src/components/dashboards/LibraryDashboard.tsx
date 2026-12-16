import React, { useCallback, useEffect, useState } from 'react';
import { BookOpen, BookPlus, Download, FileSpreadsheet, RotateCcw, Search } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { downloadExcelWorkbook, downloadPdfTableReport } from '../../lib/exportReports';
import type { Announcement, AuthUser, Department } from '../../types/erp';
import { ErpShell, type NavItem } from '../ErpShell';
import { KpiMetric, SectionHeader, StatusText } from '../ui/ErpPrimitives';
import { SharedDirectoryPanel, type StudentRow } from './SharedDirectoryPanel';

interface LibraryOverviewResponse {
  books: Array<{
    id: number;
    isbn: string;
    title: string;
    author: string;
    category: string;
    dept_code: string | null;
    shelf_location: string;
    total_copies: number;
    available_copies: number;
  }>;
  transactions: Array<{
    id: number;
    book_id: number;
    book_title: string;
    isbn: string;
    roll_number: string;
    student_name: string;
    dept_code: string;
    issue_date: string;
    due_date: string;
    return_date: string | null;
    fine_amount: number;
    fine_paid: number;
    status: string;
  }>;
  stats: {
    total_copies: number;
    available_copies: number;
    active_issued: number;
    overdue_count: number;
    unpaid_fines: number;
  };
}

const NAV_ITEMS: NavItem[] = [
  { id: 'circulation', label: 'Issue & Return Desk', icon: RotateCcw },
  { id: 'inventory', label: 'Book Inventory', icon: BookOpen },
  { id: 'students', label: 'Student Borrowers', icon: BookPlus },
];

export function LibraryDashboard({
  user,
  announcements,
  onLogout,
}: {
  user: AuthUser;
  announcements: Announcement[];
  onLogout: () => void;
}) {
  const [activeTab, setActiveTab] = useState('circulation');
  const [data, setData] = useState<LibraryOverviewResponse | null>(null);
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [banner, setBanner] = useState('');

  // Issue form
  const [issueBookId, setIssueBookId] = useState('');
  const [issueStudentId, setIssueStudentId] = useState('');
  const [issueDays, setIssueDays] = useState('14');

  // New book form
  const [isbn, setIsbn] = useState('');
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [category, setCategory] = useState('Computer Science');
  const [shelf, setShelf] = useState('CS-D-01');
  const [copies, setCopies] = useState('5');

  const loadData = useCallback(async () => {
    const qs = new URLSearchParams();
    if (search.trim()) qs.set('search', search.trim());
    if (statusFilter) qs.set('status', statusFilter);

    const [libRes, stRes, deptRes] = await Promise.all([
      apiRequest<LibraryOverviewResponse>(`/library/overview?${qs.toString()}`),
      apiRequest<{ students: StudentRow[] }>('/directory/students?page=1&pageSize=50'),
      apiRequest<{ departments: Department[] }>('/directory/departments'),
    ]);
    setData(libRes);
    setStudents(stRes.students);
    setDepartments(deptRes.departments);

    if (libRes.books.length > 0 && !issueBookId) {
      const avail = libRes.books.find((b) => b.available_copies > 0);
      if (avail) setIssueBookId(String(avail.id));
    }
    if (stRes.students.length > 0 && !issueStudentId) {
      setIssueStudentId(String(stRes.students[0].id));
    }
  }, [search, statusFilter, issueBookId, issueStudentId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleIssueBook = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner('');
    await apiRequest('/library/issue', {
      method: 'POST',
      body: JSON.stringify({
        bookId: Number(issueBookId),
        studentId: Number(issueStudentId),
        days: Number(issueDays),
      }),
    });
    setBanner('Book issued and inventory updated.');
    await loadData();
  };

  const handleReturnBook = async (txId: number) => {
    const res = await apiRequest<{ fine: number }>(`/library/return/${txId}`, { method: 'POST' });
    setBanner(`Book returned. Calculated overdue fine: ₹${res.fine}`);
    await loadData();
  };

  const handleCollectFine = async (txId: number) => {
    await apiRequest(`/library/collect-fine/${txId}`, { method: 'POST' });
    setBanner(`Overdue fine settled for transaction #${txId}.`);
    await loadData();
  };

  const handleAddBook = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/library/books', {
      method: 'POST',
      body: JSON.stringify({
        isbn,
        title,
        author,
        category,
        shelfLocation: shelf,
        totalCopies: Number(copies),
      }),
    });
    setIsbn('');
    setTitle('');
    setAuthor('');
    setBanner('New title added to library catalog.');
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
        <div className="p-8 text-sm text-slate-500">Loading Library Management Portal...</div>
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
            <KpiMetric label="Total Book Copies" value={data.stats.total_copies} subtext={`${data.stats.available_copies} on shelf`} />
            <KpiMetric label="Active Issued Books" value={data.stats.active_issued} />
            <KpiMetric
              label="Overdue Loans"
              value={data.stats.overdue_count}
              tone={data.stats.overdue_count > 0 ? 'danger' : 'success'}
            />
            <KpiMetric
              label="Unpaid Overdue Fines"
              value={`₹${data.stats.unpaid_fines.toLocaleString('en-IN')}`}
              tone={data.stats.unpaid_fines > 0 ? 'warning' : 'success'}
            />
          </div>

          {activeTab === 'circulation' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 h-fit">
                <h3 className="text-sm font-semibold text-slate-900 mb-4">Issue Book to Student</h3>
                <form onSubmit={handleIssueBook} className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Select Book</label>
                    <select
                      value={issueBookId}
                      onChange={(e) => setIssueBookId(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      {data.books
                        .filter((b) => b.available_copies > 0)
                        .map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.title} ({b.available_copies} avail)
                          </option>
                        ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Student</label>
                    <select
                      value={issueStudentId}
                      onChange={(e) => setIssueStudentId(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      {students.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.roll_number} — {s.full_name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Period (Days)</label>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={issueDays}
                      onChange={(e) => setIssueDays(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full py-2.5 px-4 bg-blue-900 text-white text-xs font-semibold rounded-lg hover:bg-blue-800"
                  >
                    Issue Book
                  </button>
                </form>
              </div>

              <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <h3 className="text-sm font-semibold text-slate-900">Circulation &amp; Overdue Register</h3>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        placeholder="Search borrower or title..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                      />
                    </div>
                    <select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="">All Statuses</option>
                      <option value="ISSUED">ISSUED</option>
                      <option value="OVERDUE">OVERDUE</option>
                      <option value="RETURNED">RETURNED</option>
                    </select>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Student</th>
                        <th className="px-4 py-3 font-semibold">Book Title</th>
                        <th className="px-4 py-3 font-semibold">Due Date</th>
                        <th className="px-4 py-3 font-semibold text-right">Fine</th>
                        <th className="px-4 py-3 font-semibold">Status</th>
                        <th className="px-4 py-3 font-semibold text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.transactions.map((tx) => (
                        <tr key={tx.id} className="hover:bg-slate-50">
                          <td className="px-4 py-3">
                            <div className="font-semibold text-slate-900">{tx.student_name}</div>
                            <div className="font-mono text-[11px] text-slate-500">{tx.roll_number}</div>
                          </td>
                          <td className="px-4 py-3 font-medium text-slate-800">{tx.book_title}</td>
                          <td className="px-4 py-3 font-mono text-slate-700">{tx.due_date}</td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">
                            ₹{tx.fine_amount} {tx.fine_amount > 0 && tx.fine_paid ? '(Paid)' : ''}
                          </td>
                          <td className="px-4 py-3">
                            <StatusText status={tx.status} />
                          </td>
                          <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                            {tx.status !== 'RETURNED' ? (
                              <button
                                type="button"
                                onClick={() => handleReturnBook(tx.id)}
                                className="text-blue-800 hover:underline font-semibold"
                              >
                                Mark Returned
                              </button>
                            ) : null}
                            {tx.fine_amount > 0 && !tx.fine_paid ? (
                              <button
                                type="button"
                                onClick={() => handleCollectFine(tx.id)}
                                className="text-emerald-700 hover:underline font-semibold"
                              >
                                Collect Fine
                              </button>
                            ) : null}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'inventory' && (
            <div className="space-y-6">
              <SectionHeader
                title="Library Book Inventory"
                actions={
                  <>
                    <button
                      type="button"
                      onClick={() => downloadExcelWorkbook('Library_Inventory.xlsx', 'Books', data.books)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
                      <span>Export Excel</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadPdfTableReport(
                          'Library_Inventory.pdf',
                          'Library Book Inventory Report',
                          'Central Academic Library Catalog',
                          ['ISBN', 'Title', 'Author', 'Category', 'Shelf', 'Available / Total'],
                          data.books.map((b) => [
                            b.isbn,
                            b.title,
                            b.author,
                            b.category,
                            b.shelf_location,
                            `${b.available_copies} / ${b.total_copies}`,
                          ])
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-900 text-xs font-semibold text-white hover:bg-blue-800"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Export PDF</span>
                    </button>
                  </>
                }
              />

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 h-fit">
                  <h3 className="text-sm font-semibold text-slate-900 mb-4">Add Book to Catalog</h3>
                  <form onSubmit={handleAddBook} className="space-y-3">
                    <input
                      type="text"
                      required
                      placeholder="ISBN (e.g. 978-0134685999)"
                      value={isbn}
                      onChange={(e) => setIsbn(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                    <input
                      type="text"
                      required
                      placeholder="Book Title"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                    <input
                      type="text"
                      required
                      placeholder="Author Name"
                      value={author}
                      onChange={(e) => setAuthor(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                    <div className="grid grid-cols-2 gap-3">
                      <input
                        type="text"
                        required
                        placeholder="Category"
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                      />
                      <input
                        type="text"
                        required
                        placeholder="Shelf (CS-A-01)"
                        value={shelf}
                        onChange={(e) => setShelf(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                      />
                    </div>
                    <input
                      type="number"
                      min={1}
                      value={copies}
                      onChange={(e) => setCopies(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                    <button
                      type="submit"
                      className="w-full py-2.5 px-4 bg-blue-900 text-white text-xs font-semibold rounded-lg hover:bg-blue-800"
                    >
                      Add Title
                    </button>
                  </form>
                </div>

                <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                        <tr>
                          <th className="px-4 py-3 font-semibold">ISBN</th>
                          <th className="px-4 py-3 font-semibold">Title &amp; Author</th>
                          <th className="px-4 py-3 font-semibold">Category</th>
                          <th className="px-4 py-3 font-semibold">Shelf</th>
                          <th className="px-4 py-3 font-semibold text-right">Available / Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {data.books.map((b) => (
                          <tr key={b.id} className="hover:bg-slate-50">
                            <td className="px-4 py-3 font-mono text-slate-600">{b.isbn}</td>
                            <td className="px-4 py-3">
                              <div className="font-semibold text-slate-900">{b.title}</div>
                              <div className="text-[11px] text-slate-500">{b.author}</div>
                            </td>
                            <td className="px-4 py-3 text-slate-700">{b.category}</td>
                            <td className="px-4 py-3 font-mono text-slate-700">{b.shelf_location}</td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">
                              {b.available_copies} / {b.total_copies}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'students' && <SharedDirectoryPanel departments={departments} />}
        </div>
      )}
    </ErpShell>
  );
}
