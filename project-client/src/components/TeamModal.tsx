import React, { useEffect, useState } from 'react';
import { Pencil } from 'lucide-react';
import api from '../api/client';

interface TeamMember {
  id: number;
  name: string;
  email: string;
  role: 'owner' | 'admin' | 'member';
}

interface TeamModalProps {
  isOpen: boolean;
  onClose: () => void;
  userRole?: 'owner' | 'admin' | 'member';
  currentOrgName?: string;
  /** notifies the Dashboard when the team/organization is renamed */
  onOrganizationUpdated?: (name: string) => void;
}

export const TeamModal: React.FC<TeamModalProps> = ({
  isOpen,
  onClose,
  userRole = 'member',
  currentOrgName = 'Team',
  onOrganizationUpdated,
}) => {
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'member' | 'admin'>('member');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [updatingRole, setUpdatingRole] = useState<number | null>(null);
  const [editingOrg, setEditingOrg] = useState(false);
  const [orgDraft, setOrgDraft] = useState('');
  const [savingOrg, setSavingOrg] = useState(false);
  const [editingMemberId, setEditingMemberId] = useState<number | null>(null);

  const canManageRoles = userRole === 'owner';
  const isLeadOrOwner = userRole === 'owner' || userRole === 'admin';

  const fetchMembers = async () => {
    try {
      const { data } = await api.get<TeamMember[]>('/organization/members');
      setMembers(data);
    } catch {
      setError('Failed to fetch team members.');
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchMembers();
      setError('');
      setSuccess('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);

    try {
      const { data } = await api.post('/organization/invitations', { email, role });
      setSuccess(data.message || 'Invitation sent successfully!');
      setEmail('');
      fetchMembers();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to send invitation.');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveOrgName = async (e: React.FormEvent) => {
    e.preventDefault();
    const newName = orgDraft.trim();
    if (!newName || newName === currentOrgName) {
      setEditingOrg(false);
      return;
    }
    setSavingOrg(true);
    setError('');
    try {
      const { data } = await api.patch<{ message: string; organization: { name: string } }>('/organization', {
        name: newName,
      });
      setSuccess(data.message || 'Team renamed.');
      setEditingOrg(false);
      onOrganizationUpdated?.(data.organization.name);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to rename the team.');
    } finally {
      setSavingOrg(false);
    }
  };

  const handleSaveMemberName = async (memberId: number, rawName: string) => {
    const newName = rawName.trim();
    const original = members.find((m) => m.id === memberId)?.name;
    setEditingMemberId(null);
    if (!newName || newName === original) return;
    setError('');
    setSuccess('');
    try {
      const { data } = await api.patch<{ message: string; member: TeamMember }>(
        `/organization/members/${memberId}/name`,
        { name: newName },
      );
      setMembers((prev) => prev.map((m) => (m.id === memberId ? { ...m, name: data.member.name } : m)));
      setSuccess(data.message || 'Member name updated.');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to update member name.');
    }
  };

  const handleRoleChange = async (member: TeamMember, newRole: 'admin' | 'member') => {
    if (newRole === member.role) return;
    setError('');
    setSuccess('');
    setUpdatingRole(member.id);
    const previous = members;
    setMembers((prev) => prev.map((m) => (m.id === member.id ? { ...m, role: newRole } : m)));
    try {
      const { data } = await api.patch<{ message: string }>(`/organization/members/${member.id}/role`, {
        role: newRole,
      });
      setSuccess(data.message || `Role updated for ${member.name}.`);
    } catch (err: any) {
      setMembers(previous);
      setError(err.response?.data?.message || 'Failed to update role.');
    } finally {
      setUpdatingRole(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-lg overflow-hidden flex flex-col max-h-[85vh]">
        {/* Header — team name editable by owner/admin */}
        <div className="px-6 py-4 border-b border-gray-200 flex justify-between items-center">
          {editingOrg ? (
            <form
              onSubmit={handleSaveOrgName}
              className="flex items-center gap-2 flex-1"
            >
              <input
                autoFocus
                required
                value={orgDraft}
                onChange={(e) => setOrgDraft(e.target.value)}
                placeholder="Team name"
                className="flex-1 px-2.5 py-1.5 border border-gray-300 rounded-md text-sm font-bold focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
              <button
                type="submit"
                disabled={savingOrg}
                className="px-3 py-1.5 bg-blue-600 text-white rounded-md text-xs font-semibold hover:bg-blue-700 disabled:opacity-50"
              >
                {savingOrg ? '...' : 'Save'}
              </button>
              <button
                type="button"
                onClick={() => setEditingOrg(false)}
                disabled={savingOrg}
                className="px-2 py-1.5 text-xs font-semibold text-gray-500 hover:text-gray-800"
              >
                Cancel
              </button>
            </form>
          ) : (
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-gray-900">{currentOrgName}</h2>
              {isLeadOrOwner && (
                <button
                  onClick={() => {
                    setOrgDraft(currentOrgName);
                    setEditingOrg(true);
                  }}
                  title="Rename team"
                  className="text-gray-400 hover:text-blue-600 transition-colors"
                >
                  <Pencil size={14} />
                </button>
              )}
              <span className="text-[10px] text-gray-400 ml-1">Manage Team</span>
            </div>
          )}
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 font-bold px-2">
            ✕
          </button>
        </div>

        {/* Alerts */}
        <div className="px-6 pt-3">
          {error && <div className="p-2.5 bg-red-50 text-red-700 text-xs rounded border border-red-200">{error}</div>}
          {success && <div className="p-2.5 bg-green-50 text-green-700 text-xs rounded border border-green-200">{success}</div>}
        </div>

        {/* Invite Form */}
        {isLeadOrOwner ? (
          <form onSubmit={handleInvite} className="p-6 border-b border-gray-100 space-y-3">
            <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wide">
              Invite New Member
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="colleague@example.com"
                className="flex-1 px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as 'member' | 'admin')}
                className="px-2 py-2 border border-gray-300 rounded-md text-xs font-medium text-gray-700 bg-white"
              >
                <option value="member">Member</option>
                <option value="admin">Admin</option>
              </select>
              <button
                type="submit"
                disabled={loading}
                className="px-4 py-2 bg-blue-600 text-white rounded-md text-xs font-semibold hover:bg-blue-700 disabled:opacity-50"
              >
                {loading ? 'Sending...' : 'Invite'}
              </button>
            </div>
          </form>
        ) : null}

        {/* Current Members List */}
        <div className="flex-1 overflow-y-auto p-6 space-y-3">
          <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
            Team Members ({members.length})
          </h3>
          <div className="divide-y divide-gray-100">
            {members.map((member) => {
              const roleStyles: Record<string, string> = {
                owner: 'bg-purple-100 text-purple-800',
                admin: 'bg-blue-100 text-blue-800',
                member: 'bg-gray-100 text-gray-700',
              };

              return (
                <div key={member.id} className="py-2.5 flex justify-between items-center text-sm">
                  <div className="min-w-0">
                    {editingMemberId === member.id ? (
                      <input
                        autoFocus
                        defaultValue={member.name}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleSaveMemberName(member.id, e.currentTarget.value);
                          }
                          if (e.key === 'Escape') setEditingMemberId(null);
                        }}
                        onBlur={(e) => handleSaveMemberName(member.id, e.currentTarget.value)}
                        className="w-full px-2 py-1 border border-gray-300 rounded-md text-sm font-medium focus:outline-none focus:ring-1 focus:ring-blue-500"
                      />
                    ) : (
                      <p className="font-medium text-gray-900 flex items-center gap-1.5">
                        {member.name}
                        {canManageRoles && editingMemberId !== member.id && (
                          <button
                            onClick={() => setEditingMemberId(member.id)}
                            title="Edit member name"
                            className="text-gray-300 hover:text-blue-600 transition-colors"
                          >
                            <Pencil size={12} />
                          </button>
                        )}
                      </p>
                    )}
                    <p className="text-xs text-gray-500">{member.email}</p>
                  </div>

                  {canManageRoles && member.role !== 'owner' ? (
                    <select
                      value={member.role}
                      disabled={updatingRole === member.id}
                      onChange={(e) => handleRoleChange(member, e.target.value as 'admin' | 'member')}
                      title="Change team role"
                      className={`text-xs rounded border px-2 py-1 font-medium cursor-pointer disabled:opacity-50 ${roleStyles[member.role]}`}
                    >
                      <option value="member">Member</option>
                      <option value="admin">Admin</option>
                    </select>
                  ) : (
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded font-semibold uppercase tracking-wide ${roleStyles[member.role]}`}
                    >
                      {member.role}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};