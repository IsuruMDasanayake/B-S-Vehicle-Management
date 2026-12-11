import { useState, useEffect, useCallback } from 'react';
import { ShieldCheck, Search } from 'lucide-react';
import api from '../../../services/api';
import toast from 'react-hot-toast';
import { OM_PRIMARY } from './omConstants';

const ROLE_DESCRIPTIONS = {
  solar_om_manager:  'Full O&M access: plants, assets, work orders, technician links & roles',
  solar_om_engineer: 'Manage work orders, assets, handover docs & field dispatch',
  solar_om_viewer:   'Read-only management view of O&M dashboard & plants',
  solar_om_client:   'Future Phase 4: Client portal access to own plant KPIs',
};

const OmRoles = () => {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [savingId, setSavingId] = useState(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/solar/om/roles/users');
      setUsers(res.data?.users || []);
    } catch {
      toast.error('Failed to load O&M user roles');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadUsers(); }, [loadUsers]);

  const handleRoleChange = async (userId, newRole) => {
    setSavingId(userId);
    try {
      await api.post(`/solar/om/roles/users/${userId}`, { om_role: newRole || null });
      toast.success('O&M role updated');
      loadUsers();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update role');
    } finally {
      setSavingId(null);
    }
  };

  const filtered = users.filter(u =>
    !search ||
    u.name?.toLowerCase().includes(search.toLowerCase()) ||
    u.email?.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <div>
        <h1 style={{ fontSize: '1.6rem', marginBottom: '0.2rem' }}>O&M Roles &amp; Access</h1>
        <p style={{ color: 'var(--text-muted)', margin: 0, fontSize: '0.875rem' }}>
          Assign dedicated Solar O&M roles (Manager, Engineer, Management Viewer, Client)
        </p>
      </div>

      {/* Role Legend */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.85rem' }}>
        {Object.entries(ROLE_DESCRIPTIONS).map(([role, desc]) => (
          <div key={role} className="card" style={{ padding: '1rem', borderLeft: `3px solid ${OM_PRIMARY}` }}>
            <div style={{ fontWeight: 700, fontSize: '0.82rem', color: OM_PRIMARY, marginBottom: '0.2rem' }}>{role}</div>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{desc}</div>
          </div>
        ))}
      </div>

      {/* Users Table */}
      <div className="card" style={{ padding: '1.25rem' }}>
        <div style={{ position: 'relative', maxWidth: '340px', marginBottom: '1rem' }}>
          <Search size={16} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
          <input
            type="text"
            className="form-control"
            style={{ paddingLeft: '2.2rem' }}
            placeholder="Search user name or email..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>

        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                <th>User</th>
                <th>Base Role</th>
                <th>Assigned O&M Role</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={3} style={{ textAlign: 'center', padding: '2rem' }}>Loading users...</td></tr>
              ) : filtered.map(u => (
                <tr key={u.id}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{u.name}</div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>{u.email}</div>
                  </td>
                  <td>
                    <span className="badge badge-info">{u.base_role || 'user'}</span>
                  </td>
                  <td style={{ maxWidth: '260px' }}>
                    <select
                      className="form-control"
                      disabled={savingId === u.id}
                      value={u.om_role || ''}
                      onChange={e => handleRoleChange(u.id, e.target.value)}
                    >
                      <option value="">No O&M Role</option>
                      <option value="solar_om_manager">solar_om_manager (O&M Manager)</option>
                      <option value="solar_om_engineer">solar_om_engineer (O&M Engineer)</option>
                      <option value="solar_om_viewer">solar_om_viewer (Management Read-Only)</option>
                      <option value="solar_om_client">solar_om_client (Client Portal)</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default OmRoles;
