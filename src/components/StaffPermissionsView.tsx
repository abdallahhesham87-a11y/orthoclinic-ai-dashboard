import { useMemo, useState } from 'react';
import { Download, Plus, ShieldCheck, Trash2, Users } from 'lucide-react';
import { useClinic } from '../context/ClinicContext';
import { useLanguage } from '../context/LanguageContext';
import type { ClinicRole } from '../types/clinic';
import { downloadCsv } from '../utils/export';
import { canManageStaff, redactAuditDetail } from '../utils/permissions';
import { Panel } from './ClinicUI';

const PERMISSIONS_MATRIX: Array<{
  capability: string;
  physician: boolean;
  receptionist: boolean;
  admin: boolean;
  patientFuture: boolean;
}> = [
  { capability: 'View patient full names (EN/AR)', physician: true, receptionist: false, admin: false, patientFuture: false },
  { capability: 'View patient IDs & scheduling', physician: true, receptionist: true, admin: true, patientFuture: false },
  { capability: 'Register patients & book appointments', physician: true, receptionist: true, admin: true, patientFuture: false },
  { capability: 'Document consultations, vitals & SOAP notes', physician: true, receptionist: false, admin: false, patientFuture: false },
  { capability: 'Approve & print medical prescriptions', physician: true, receptionist: false, admin: false, patientFuture: false },
  { capability: 'Edit clinic-wide medication favourites', physician: true, receptionist: false, admin: true, patientFuture: false },
  { capability: 'View business analytics & revenue', physician: true, receptionist: false, admin: true, patientFuture: false },
  { capability: 'Manage staff roster & export audit logs', physician: false, receptionist: false, admin: true, patientFuture: false },
  { capability: 'View own approved summary (future)', physician: false, receptionist: false, admin: false, patientFuture: true },
];

export function StaffPermissionsView() {
  const { isAr } = useLanguage();
  const {
    activeRole,
    setActiveRole,
    staff,
    addStaffMember,
    updateStaffMember,
    removeStaffMember,
    auditLogs,
  } = useClinic();

  const [newName, setNewName] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState<ClinicRole>('receptionist');
  const [auditFilter, setAuditFilter] = useState('All');
  const isAdmin = canManageStaff(activeRole);

  const auditEntities = useMemo(
    () => ['All', ...Array.from(new Set(auditLogs.map((a) => a.entity)))],
    [auditLogs]
  );

  const visibleLogs = useMemo(
    () => (auditFilter === 'All' ? auditLogs : auditLogs.filter((a) => a.entity === auditFilter)),
    [auditLogs, auditFilter]
  );

  const handleAdd = () => {
    if (!newName.trim()) return;
    addStaffMember({
      name: newName.trim(),
      title: newTitle.trim() || newRole,
      email: newEmail.trim() || 'staff@example.local',
      role: newRole,
      active: true,
    });
    setNewName('');
    setNewTitle('');
    setNewEmail('');
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-xs leading-5 text-amber-950 dark:border-amber-900/70 dark:bg-amber-950/30 dark:text-amber-100">
        <b>{isAr ? 'وضع العرض التجريبي للأدوار:' : 'Demo RBAC Notice:'}</b>{' '}
        {isAr
          ? 'تبديل الدور هنا هو لأغراض العرض فقط في المتصفح. الحماية الفعلية للصلاحيات وتسجيل الدخول تتطلب خادم مصادقة وقاعدة بيانات مؤمّنة قبل إدخال أي بيانات مرضى حقيقية.'
          : 'This role switcher simulates clinic access locally in your browser. Real authentication, authorization, and immutable audit logs require a secured backend and database before live patient data.'}
      </div>

      {/* Active Demo Session Role */}
      <Panel
        title={isAr ? 'الدور التجريبي الحالي' : 'Active Demo Session Role'}
        sub={isAr ? 'يُستخدم لتوسيم سجل التدقيق المحلي' : 'Tags actions in the local audit trail'}
      >
        <div className="flex flex-wrap gap-2">
          {(['physician', 'receptionist', 'admin'] as ClinicRole[]).map((role) => (
            <button
              key={role}
              type="button"
              onClick={() => setActiveRole(role)}
              className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-bold capitalize transition ${
                activeRole === role
                  ? 'border-teal-600 bg-teal-600 text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
              }`}
            >
              <ShieldCheck className="h-4 w-4" />
              {role}
            </button>
          ))}
        </div>
      </Panel>

      {/* Permissions Matrix */}
      <Panel
        title={isAr ? 'مصفوفة الصلاحيات' : 'Role-Based Access Matrix'}
        sub="Physician · Receptionist · Clinic Administrator · Future Patient Portal"
      >
        <div className="overflow-x-auto">
          <table className="min-w-full text-start text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900">
                <th className="px-3 py-2.5 text-start font-semibold">Capability</th>
                <th className="px-3 py-2.5 text-center font-semibold">Physician</th>
                <th className="px-3 py-2.5 text-center font-semibold">Receptionist</th>
                <th className="px-3 py-2.5 text-center font-semibold">Clinic Admin</th>
                <th className="px-3 py-2.5 text-center font-semibold">Patient (Future)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {PERMISSIONS_MATRIX.map((row) => (
                <tr key={row.capability}>
                  <td className="px-3 py-2.5 font-medium text-slate-800 dark:text-slate-200">
                    {row.capability}
                  </td>
                  {[row.physician, row.receptionist, row.admin, row.patientFuture].map((allowed, i) => (
                    <td key={i} className="px-3 py-2.5 text-center">
                      <span
                        className={`inline-block rounded-md px-2 py-0.5 text-[10.5px] font-bold ${
                          allowed
                            ? 'bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300'
                            : 'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500'
                        }`}
                      >
                        {allowed ? 'Allow' : '—'}
                      </span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Staff Roster */}
      <Panel
        title={isAr ? 'طاقم العيادة' : 'Clinic Staff Roster'}
        sub={`${staff.length} ${isAr ? 'عضو' : 'members (local demo)'}${!isAdmin ? (isAr ? ' · قراءة فقط' : ' · Read-only for current role') : ''}`}
      >
        {isAdmin ? (
          <div className="mb-4 grid gap-2 text-xs sm:grid-cols-5">
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Full name"
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900"
            />
            <input
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Title / Specialty"
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900"
            />
            <input
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="Email (demo)"
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900"
            />
            <select
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as ClinicRole)}
              aria-label="Role"
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="physician">Physician</option>
              <option value="receptionist">Receptionist</option>
              <option value="admin">Clinic Admin</option>
            </select>
            <button
              type="button"
              onClick={handleAdd}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-600 px-3 py-2 font-semibold text-white hover:bg-teal-700"
            >
              <Plus className="h-3.5 w-3.5" /> Add
            </button>
          </div>
        ) : (
          <div className="mb-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-400">
            {isAr
              ? 'إضافة أو تعديل أعضاء الطاقم متاحة لمدير العيادة (Clinic Admin) فقط.'
              : 'Adding, editing, or removing staff members is restricted to the Clinic Admin role.'}
          </div>
        )}

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {staff.map((m) => (
            <div key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
              <div className="flex items-center gap-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  <Users className="h-4 w-4" />
                </div>
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">{m.name}</div>
                  <div className="text-[11px] text-slate-500">
                    {m.title} · {m.email}
                  </div>
                </div>
              </div>
              {isAdmin ? (
                <div className="flex items-center gap-2">
                  <select
                    value={m.role}
                    onChange={(e) => updateStaffMember(m.id, { role: e.target.value as ClinicRole })}
                    aria-label="Change member role"
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] capitalize dark:border-slate-700 dark:bg-slate-900"
                  >
                    <option value="physician">physician</option>
                    <option value="receptionist">receptionist</option>
                    <option value="admin">admin</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => updateStaffMember(m.id, { active: !m.active })}
                    className={`rounded-lg px-2 py-1 text-[10.5px] font-bold ${
                      m.active
                        ? 'bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300'
                        : 'bg-slate-100 text-slate-500 dark:bg-slate-800'
                    }`}
                  >
                    {m.active ? 'Active' : 'Disabled'}
                  </button>
                  <button
                    type="button"
                    onClick={() => removeStaffMember(m.id)}
                    aria-label="Remove staff"
                    className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <span className="rounded-lg bg-slate-100 px-2 py-1 text-[10.5px] font-semibold capitalize text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {m.role} · {m.active ? 'Active' : 'Disabled'}
                </span>
              )}
            </div>
          ))}
        </div>
      </Panel>

      {/* Audit Log */}
      <Panel
        title={isAr ? 'سجل التدقيق المحلي' : 'Audit Log (Local Demo)'}
        sub={`${visibleLogs.length} / ${auditLogs.length} events`}
        action={
          <div className="flex items-center gap-2">
            <select
              value={auditFilter}
              onChange={(e) => setAuditFilter(e.target.value)}
              aria-label="Filter audit logs"
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
            >
              {auditEntities.map((en) => (
                <option key={en} value={en}>
                  {en}
                </option>
              ))}
            </select>
            {isAdmin && (
              <button
                type="button"
                onClick={() =>
                  downloadCsv(
                    'orthoclinic-audit-log.csv',
                    visibleLogs.map((l) => ({
                      Timestamp: l.timestamp,
                      Role: l.actorRole,
                      Action: l.action,
                      Entity: l.entity,
                      Detail: redactAuditDetail(l.detail, l.entity, activeRole),
                    }))
                  )
                }
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-teal-500 dark:border-slate-700 dark:text-slate-200"
              >
                <Download className="h-3.5 w-3.5" /> CSV
              </button>
            )}
          </div>
        }
      >
        <div className="max-h-72 overflow-y-auto">
          <table className="min-w-full text-start text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900">
                <th className="px-3 py-2 text-start font-semibold">Timestamp</th>
                <th className="px-3 py-2 text-start font-semibold">Role</th>
                <th className="px-3 py-2 text-start font-semibold">Action</th>
                <th className="px-3 py-2 text-start font-semibold">Module</th>
                <th className="px-3 py-2 text-start font-semibold">Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {visibleLogs.map((log) => (
                <tr key={log.id}>
                  <td className="whitespace-nowrap px-3 py-2 font-mono text-[11px] text-slate-500">
                    {new Date(log.timestamp).toLocaleString()}
                  </td>
                  <td className="px-3 py-2 font-semibold capitalize text-teal-700 dark:text-teal-400">
                    {log.actorRole}
                  </td>
                  <td className="px-3 py-2 font-medium text-slate-900 dark:text-white">{log.action}</td>
                  <td className="px-3 py-2 text-slate-500">{log.entity}</td>
                  <td className="px-3 py-2 text-slate-600 dark:text-slate-300">
                    {redactAuditDetail(log.detail, log.entity, activeRole)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
