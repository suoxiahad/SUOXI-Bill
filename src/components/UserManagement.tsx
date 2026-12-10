import React, { useState, useEffect } from 'react';
import { User, UserRole } from '../types';
import { 
  UserPlus, 
  Shield, 
  Stethoscope, 
  PhoneCall, 
  Trash2, 
  Key, 
  Edit3, 
  CheckCircle, 
  AlertCircle, 
  Receipt, 
  UserCheck, 
  Lock, 
  User as UserIcon,
  FlaskConical,
  Leaf,
  Apple,
  BarChart3,
  ClipboardList
} from 'lucide-react';
import { getUsersLocal, fetchUsersApi, saveUserApi, deleteUserApi, clearDemoDataApi, changePasswordApi } from '../utils/storage';

interface UserManagementProps {
  currentUser: User | null;
}

export const UserManagement: React.FC<UserManagementProps> = ({ currentUser }) => {
  const isAdmin = currentUser?.role === 'System Admin';
  const [subTab, setSubTab] = useState<'profile' | 'admin_manage'>('profile');

  // Password Change state for personal account
  const [currentPasswordInput, setCurrentPasswordInput] = useState('');
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [pwdLoading, setPwdLoading] = useState(false);
  const [pwdMessage, setPwdMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Admin User Management State
  const [users, setUsers] = useState<User[]>(getUsersLocal());
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Admin Form State
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<UserRole>('Doctor');
  const [phone, setPhone] = useState('');
  const [editingUserId, setEditingUserId] = useState<string | null>(null);

  const loadUsers = async () => {
    if (!isAdmin) return;
    setLoading(true);
    try {
      const u = await fetchUsersApi();
      setUsers(u);
    } catch (err) {
      console.error('Failed to load users:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAdmin) {
      loadUsers();
    }
  }, [isAdmin]);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdMessage(null);

    if (!newPasswordInput) {
      setPwdMessage({ type: 'error', text: 'Please enter a new password.' });
      return;
    }
    if (newPasswordInput.length < 4) {
      setPwdMessage({ type: 'error', text: 'New password must be at least 4 characters long.' });
      return;
    }
    if (newPasswordInput !== confirmPasswordInput) {
      setPwdMessage({ type: 'error', text: 'New password and confirm password do not match.' });
      return;
    }

    setPwdLoading(true);
    try {
      await changePasswordApi(currentPasswordInput, newPasswordInput);
      setPwdMessage({ type: 'success', text: 'Your password has been changed successfully!' });
      setCurrentPasswordInput('');
      setNewPasswordInput('');
      setConfirmPasswordInput('');
    } catch (err: any) {
      setPwdMessage({ type: 'error', text: err.message || 'Failed to update password.' });
    } finally {
      setPwdLoading(false);
    }
  };

  const handleClearDemoData = async () => {
    if (!window.confirm('Are you sure you want to purge all demo patients and demo staff accounts? Only the System Admin account will remain.')) {
      return;
    }
    setLoading(true);
    try {
      const result = await clearDemoDataApi();
      setUsers(result.users);
      setStatusMessage({
        type: 'success',
        text: 'All demo patients and non-admin demo staff accounts purged! Only admin credentials remain active.'
      });
    } catch (err: any) {
      setStatusMessage({
        type: 'error',
        text: 'Failed to purge demo data: ' + (err.message || 'Error occurred')
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !name.trim()) {
      setStatusMessage({ type: 'error', text: 'Please fill in all required fields (Username & Full Name)' });
      return;
    }

    try {
      const updatedList = await saveUserApi({
        id: editingUserId || undefined,
        username: username.trim(),
        password,
        name: name.trim(),
        role,
        phone: phone.trim()
      });

      setUsers(updatedList);
      setStatusMessage({ type: 'success', text: `User account "${username}" saved successfully!` });
      resetForm();
    } catch (err: any) {
      setStatusMessage({ type: 'error', text: err.message || 'Failed to save user account' });
    }
  };

  const handleDeleteUser = async (id: string, uname: string) => {
    if (!confirm(`Are you sure you want to delete user account "${uname}"?`)) return;

    try {
      const updatedList = await deleteUserApi(id);
      setUsers(updatedList);
      setStatusMessage({ type: 'success', text: `User "${uname}" deleted successfully` });
    } catch (err) {
      console.error('Delete user error:', err);
    }
  };

  const handleEditClick = (u: User) => {
    setEditingUserId(u.id);
    setUsername(u.username);
    setName(u.name);
    setRole(u.role);
    setPhone(u.phone || '');
    setPassword(''); // leave blank if password unchanged
  };

  const resetForm = () => {
    setEditingUserId(null);
    setUsername('');
    setPassword('');
    setName('');
    setRole('Doctor');
    setPhone('');
  };

  const getRoleBadge = (uRole: UserRole) => {
    if (uRole === 'Doctor') {
      return (
        <span className="bg-blue-100 text-blue-800 text-xs px-2.5 py-1 rounded-full font-semibold flex items-center gap-1 w-fit">
          <Stethoscope className="w-3.5 h-3.5 text-blue-600" /> Doctor
        </span>
      );
    }
    if (uRole === 'Call Center') {
      return (
        <span className="bg-amber-100 text-amber-800 text-xs px-2.5 py-1 rounded-full font-semibold flex items-center gap-1 w-fit">
          <PhoneCall className="w-3.5 h-3.5 text-amber-600" /> Call Center
        </span>
      );
    }
    if (uRole === 'Help Desk') {
      return (
        <span className="bg-sky-100 text-sky-800 text-xs px-2.5 py-1 rounded-full font-semibold flex items-center gap-1 w-fit">
          <ClipboardList className="w-3.5 h-3.5 text-sky-600" /> Help Desk
        </span>
      );
    }
    if (uRole === 'Billing Counter') {
      return (
        <span className="bg-purple-100 text-purple-800 text-xs px-2.5 py-1 rounded-full font-semibold flex items-center gap-1 w-fit">
          <Receipt className="w-3.5 h-3.5 text-purple-600" /> Billing Counter
        </span>
      );
    }
    if (uRole === 'Pathology') {
      return (
        <span className="bg-purple-100 text-purple-900 border border-purple-300 text-xs px-2.5 py-1 rounded-full font-semibold flex items-center gap-1 w-fit">
          <FlaskConical className="w-3.5 h-3.5 text-purple-700" /> Pathology Dept
        </span>
      );
    }
    if (uRole === 'Organic') {
      return (
        <span className="bg-emerald-100 text-emerald-900 border border-emerald-300 text-xs px-2.5 py-1 rounded-full font-semibold flex items-center gap-1 w-fit">
          <Leaf className="w-3.5 h-3.5 text-emerald-700" /> Organic Dept
        </span>
      );
    }
    if (uRole === 'Nutrition') {
      return (
        <span className="bg-amber-100 text-amber-900 border border-amber-300 text-xs px-2.5 py-1 rounded-full font-semibold flex items-center gap-1 w-fit">
          <Apple className="w-3.5 h-3.5 text-amber-700" /> Nutrition Dept
        </span>
      );
    }
    if (uRole === 'SSD') {
      return (
        <span className="bg-teal-100 text-teal-800 text-xs px-2.5 py-1 rounded-full font-semibold flex items-center gap-1 w-fit">
          <BarChart3 className="w-3.5 h-3.5 text-teal-600" /> SSD
        </span>
      );
    }
    return (
      <span className="bg-emerald-100 text-emerald-800 text-xs px-2.5 py-1 rounded-full font-semibold flex items-center gap-1 w-fit">
        <Shield className="w-3.5 h-3.5 text-emerald-600" /> System Admin
      </span>
    );
  };

  return (
    <div className="space-y-6 print:hidden">
      
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 to-emerald-950 text-white p-6 rounded-2xl shadow-md border border-slate-800 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 bg-emerald-800/60 text-emerald-300 text-xs px-3 py-1 rounded-full font-semibold mb-2">
            <UserIcon className="w-3.5 h-3.5" /> User Account & Security
          </div>
          <h2 className="text-2xl font-bold">
            {isAdmin ? 'User Account Management' : (currentUser?.role === 'SSD' ? 'SSD Account — My Profile & Password' : 'My User Account Profile')}
          </h2>
          <p className="text-emerald-200/90 text-xs mt-1">
            {isAdmin
              ? 'View your personal account details, change password, or manage hospital staff accounts.'
              : (currentUser?.role === 'SSD'
                  ? 'View your SSD profile details, assigned reporting permissions, and update your login password.'
                  : 'View your personal account details and update your account login password.')}
          </p>
        </div>

        {isAdmin && subTab === 'admin_manage' && (
          <button
            type="button"
            onClick={handleClearDemoData}
            disabled={loading}
            className="px-4 py-2.5 bg-rose-600/90 hover:bg-rose-600 text-white text-xs font-semibold rounded-xl border border-rose-500 shadow-md transition flex items-center gap-2 cursor-pointer shrink-0"
            title="Purge demo patients and non-admin demo staff accounts for live deployment"
          >
            <Trash2 className="w-4 h-4" />
            Purge Demo Data (Keep Admin Only)
          </button>
        )}
      </div>

      {/* Sub-tabs for System Admin */}
      {isAdmin && (
        <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
          <button
            onClick={() => setSubTab('profile')}
            className={`px-4 py-2 text-xs font-bold rounded-xl transition flex items-center gap-2 cursor-pointer ${
              subTab === 'profile'
                ? 'bg-emerald-600 text-white shadow'
                : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
            }`}
          >
            <UserCheck className="w-4 h-4" />
            My Profile & Password
          </button>
          <button
            onClick={() => setSubTab('admin_manage')}
            className={`px-4 py-2 text-xs font-bold rounded-xl transition flex items-center gap-2 cursor-pointer ${
              subTab === 'admin_manage'
                ? 'bg-emerald-600 text-white shadow'
                : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
            }`}
          >
            <Shield className="w-4 h-4" />
            Manage All Staff Accounts ({users.length})
          </button>
        </div>
      )}

      {/* VIEW 1: Personal Profile & Password Change (Accessible to ALL Users) */}
      {(subTab === 'profile' || !isAdmin) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          
          {/* Card 1: Read-Only Personal Information */}
          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-emerald-600" />
                <span>Personal Account Details</span>
              </h3>
              <span className="bg-emerald-100 text-emerald-800 text-[11px] font-semibold px-2.5 py-0.5 rounded-full flex items-center gap-1">
                <CheckCircle className="w-3 h-3 text-emerald-600" /> Active Account
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200/80 space-y-1">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">Full Name</span>
                <p className="text-sm font-bold text-slate-900">{currentUser?.name || '—'}</p>
              </div>

              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200/80 space-y-1">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">Username / User ID</span>
                <p className="text-sm font-mono font-bold text-slate-800">{currentUser?.username || '—'}</p>
              </div>

              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200/80 space-y-1">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">Assigned Role</span>
                <div>{currentUser?.role ? getRoleBadge(currentUser.role) : '—'}</div>
              </div>

              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200/80 space-y-1">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">Phone Number</span>
                <p className="text-sm font-semibold text-slate-800">{currentUser?.phone || 'Not set'}</p>
              </div>
            </div>

            <div className="p-3 bg-amber-50 border border-amber-200/80 rounded-xl text-amber-900 text-xs flex items-start gap-2.5">
              <Lock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                <strong>Note:</strong> Personal profile details (Full Name, Username, Role Permissions) are read-only. Only the System Administrator can edit these details.
              </span>
            </div>

            {currentUser?.role === 'SSD' && (
              <div className="p-3.5 bg-teal-50 border border-teal-200 rounded-xl space-y-2 text-xs">
                <span className="text-[11px] font-bold text-teal-800 uppercase tracking-wider block">
                  SSD User Access Privileges:
                </span>
                <div className="space-y-1 text-slate-700">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0"></span>
                    <span className="font-semibold text-emerald-900">Reporting & Analytics Dashboard (Granted)</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0"></span>
                    <span className="font-semibold text-emerald-900">My Profile & Change Password (Granted)</span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-500">
                    <span className="w-2 h-2 rounded-full bg-slate-300 shrink-0"></span>
                    <span>Patient Consultation, Appointments & Billing Modules (Restricted)</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Card 2: Password Change Form */}
          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <Key className="w-4 h-4 text-emerald-600" />
                <span>Change Account Password</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Update your login password securely below.
              </p>
            </div>

            {pwdMessage && (
              <div className={`p-3.5 rounded-xl text-xs flex items-center gap-2 ${
                pwdMessage.type === 'success' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-rose-50 text-rose-800 border border-rose-200'
              }`}>
                {pwdMessage.type === 'success' ? <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" /> : <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />}
                <span>{pwdMessage.text}</span>
              </div>
            )}

            <form onSubmit={handleChangePassword} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Current Password (Optional verification):
                </label>
                <input
                  type="password"
                  value={currentPasswordInput}
                  onChange={(e) => setCurrentPasswordInput(e.target.value)}
                  placeholder="Enter current password if set"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  New Password <span className="text-rose-500">*</span>:
                </label>
                <input
                  type="password"
                  value={newPasswordInput}
                  onChange={(e) => setNewPasswordInput(e.target.value)}
                  placeholder="•••••••• (Min 4 characters)"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none font-mono"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Confirm New Password <span className="text-rose-500">*</span>:
                </label>
                <input
                  type="password"
                  value={confirmPasswordInput}
                  onChange={(e) => setConfirmPasswordInput(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none font-mono"
                  required
                />
              </div>

              <button
                type="submit"
                disabled={pwdLoading}
                className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl transition duration-150 shadow cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Key className="w-4 h-4" />
                <span>{pwdLoading ? 'Updating Password...' : 'Change Password'}</span>
              </button>
            </form>
          </div>

        </div>
      )}

      {/* VIEW 2: Admin System Accounts Management (System Admin ONLY) */}
      {isAdmin && subTab === 'admin_manage' && (
        <div className="space-y-6">
          {statusMessage && (
            <div className={`p-4 rounded-xl text-xs flex items-center gap-2 ${
              statusMessage.type === 'success' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-rose-50 text-rose-800 border border-rose-200'
            }`}>
              {statusMessage.type === 'success' ? <CheckCircle className="w-4 h-4 text-emerald-600" /> : <AlertCircle className="w-4 h-4 text-rose-600" />}
              <span>{statusMessage.text}</span>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            
            {/* Create / Edit Form */}
            <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-emerald-600" />
                  <span>{editingUserId ? 'Edit User Account' : 'Create New User Account'}</span>
                </h3>
                {editingUserId && (
                  <button
                    onClick={resetForm}
                    className="text-xs text-slate-500 hover:text-slate-800 underline"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>

              <form onSubmit={handleSaveUser} className="space-y-3.5 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Role / Access Level:
                  </label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as UserRole)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none font-semibold text-slate-800"
                  >
                    <option value="Doctor">Doctor (Consultation, Quotation & History)</option>
                    <option value="Help Desk">Help Desk (Appointments Import & User Account)</option>
                    <option value="Call Center">Call Center (CRM & User Account)</option>
                    <option value="Billing Counter">Billing Counter (Consultation View & Quotation History)</option>
                    <option value="Pathology">Pathology (Pathology Dept. Clearance)</option>
                    <option value="Organic">Organic (Organic Products Clearance)</option>
                    <option value="Nutrition">Nutrition (Nutrition Advice Clearance)</option>
                    <option value="SSD">SSD (Reporting Dashboard Only)</option>
                    <option value="System Admin">System Admin (Full System Access)</option>
                  </select>
                </div>

                {/* Role Permissions Box */}
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
                  <span className="text-[11px] font-bold text-slate-700 block uppercase tracking-wider">
                    Assigned Module Permissions:
                  </span>
                  <div className="space-y-1 text-[11px] text-slate-600">
                    <div className="flex items-center gap-1.5">
                      <span className={`w-2 h-2 rounded-full ${role === 'System Admin' || role === 'Help Desk' ? 'bg-emerald-500' : 'bg-slate-300'}`}></span>
                      <span>Appointments Import ({role === 'System Admin' || role === 'Help Desk' ? 'Granted' : 'Denied'})</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className={`w-2 h-2 rounded-full ${role === 'System Admin' || role === 'Call Center' ? 'bg-emerald-500' : 'bg-slate-300'}`}></span>
                      <span>CRM ({role === 'System Admin' || role === 'Call Center' ? 'Granted' : 'Denied'})</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className={`w-2 h-2 rounded-full ${role === 'System Admin' || role === 'Doctor' || role === 'Billing Counter' ? 'bg-emerald-500' : 'bg-slate-300'}`}></span>
                      <span>Consultation ({role === 'System Admin' || role === 'Doctor' ? 'Granted' : (role === 'Billing Counter' ? 'View Only' : 'Denied')})</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className={`w-2 h-2 rounded-full ${role === 'System Admin' || role === 'Doctor' ? 'bg-emerald-500' : 'bg-slate-300'}`}></span>
                      <span>Quotation Builder ({role === 'System Admin' || role === 'Doctor' ? 'Granted' : 'Denied'})</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className={`w-2 h-2 rounded-full ${role === 'System Admin' || role === 'Doctor' || role === 'Billing Counter' ? 'bg-emerald-500' : 'bg-slate-300'}`}></span>
                      <span>Quotation History ({role === 'System Admin' || role === 'Doctor' || role === 'Billing Counter' ? 'Granted' : 'Denied'})</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className={`w-2 h-2 rounded-full ${role === 'System Admin' || role === 'Pathology' || role === 'Organic' || role === 'Nutrition' ? 'bg-emerald-500' : 'bg-slate-300'}`}></span>
                      <span>Department Updates ({role === 'System Admin' || role === 'Pathology' || role === 'Organic' || role === 'Nutrition' ? 'Granted' : 'Denied'})</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className={`w-2 h-2 rounded-full ${role === 'System Admin' || role === 'SSD' ? 'bg-emerald-500' : 'bg-slate-300'}`}></span>
                      <span>Reporting & Analytics ({role === 'System Admin' || role === 'SSD' ? 'Granted' : 'Denied'})</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className={`w-2 h-2 rounded-full ${role === 'System Admin' ? 'bg-emerald-500' : 'bg-slate-300'}`}></span>
                      <span>Settings & Rates ({role === 'System Admin' ? 'Granted' : 'Denied'})</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className={`w-2 h-2 rounded-full ${role === 'System Admin' ? 'bg-emerald-500' : 'bg-slate-300'}`}></span>
                      <span>Staff Accounts Management ({role === 'System Admin' ? 'Granted' : 'Denied'})</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                      <span>My Profile & Password (Granted to all users)</span>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Full Name / Doctor Name:
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Dr. Sharmin Akter"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    required
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Username / User ID:
                  </label>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. dr_sharmin or callcenter_desk"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    required
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Password {editingUserId ? '(Leave blank to keep unchanged)' : ''}:
                  </label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    required={!editingUserId}
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Phone Number (Optional):
                  </label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="017xxxxxxxx"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl transition duration-150 shadow cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{editingUserId ? 'Update User Account' : 'Create User Account'}</span>
                </button>
              </form>
            </div>

            {/* Existing Users Table */}
            <div className="lg:col-span-2 bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
              <h3 className="font-bold text-slate-900 text-sm border-b border-slate-100 pb-3 flex items-center justify-between">
                <span>System User Accounts ({users.length})</span>
                <button onClick={loadUsers} className="text-xs text-emerald-600 hover:underline">Refresh List</button>
              </h3>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 uppercase text-[10px] tracking-wider border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-2.5 font-bold">User</th>
                      <th className="px-3 py-2.5 font-bold">Username</th>
                      <th className="px-3 py-2.5 font-bold">Role</th>
                      <th className="px-3 py-2.5 font-bold">Phone</th>
                      <th className="px-3 py-2.5 font-bold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {users.map((u) => (
                      <tr key={u.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="px-3 py-3 font-semibold text-slate-900">
                          {u.name}
                        </td>
                        <td className="px-3 py-3 font-mono text-slate-600">
                          {u.username}
                        </td>
                        <td className="px-3 py-3">
                          {getRoleBadge(u.role)}
                        </td>
                        <td className="px-3 py-3 text-slate-500">
                          {u.phone || '—'}
                        </td>
                        <td className="px-3 py-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => handleEditClick(u)}
                              className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg transition"
                              title="Edit User"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            {u.username !== 'admin' && (
                              <button
                                onClick={() => handleDeleteUser(u.id, u.username)}
                                className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg transition"
                                title="Delete User"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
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

    </div>
  );
};
