import { useState, useEffect, useCallback } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Sun,
  Factory,
  Cpu,
  Wrench,
  Smartphone,
  ShieldCheck,
  LogOut,
  ExternalLink,
  Calendar,
  ClipboardList,
  Droplets,
  BarChart3,
  Package,
  Shield,
  ScanEye,
  FileSignature,
  FileBarChart2,
} from 'lucide-react';
import useAuthStore from '../../../store/authStore';
import api from '../../../services/api';

const OM_VIOLET = '#7c3aed';

export const OmSidebar = ({ isMobileOpen, closeMobileOpen }) => {
  const location = useLocation();
  const user = useAuthStore(state => state.user);
  const logout = useAuthStore(state => state.logout);

  const [openWoCount, setOpenWoCount] = useState(0);

  const fetchCounts = useCallback(async () => {
    try {
      const res = await api.get('/solar/om/dashboard/stats');
      setOpenWoCount(res.data?.kpis?.open_work_orders ?? 0);
    } catch {
      // silent
    }
  }, []);

  useEffect(() => {
    fetchCounts();
    const interval = setInterval(fetchCounts, 30000);
    return () => clearInterval(interval);
  }, [fetchCounts]);

  const handleLogout = async () => {
    await logout();
    window.location.href = '/solar/om/login';
  };

  const canManageRoles =
    user?.role === 'super_admin' ||
    user?.roles?.includes('super_admin') ||
    user?.roles?.includes('solar_om_manager');

  const roleLabel = (() => {
    if (user?.role === 'super_admin' || user?.roles?.includes('super_admin')) return 'System Admin';
    if (user?.roles?.includes('solar_om_manager')) return 'O&M Manager';
    if (user?.roles?.includes('solar_om_engineer')) return 'O&M Engineer';
    if (user?.roles?.includes('solar_om_viewer')) return 'Management Viewer';
    return 'O&M Team';
  })();

  const menuGroups = [
    {
      title: 'Overview',
      items: [
        { name: 'O&M Dashboard', path: '/solar/om/admin/dashboard', icon: LayoutDashboard },
      ],
    },
    {
      title: 'Plants & Assets',
      items: [
        { name: 'Solar Plants', path: '/solar/om/admin/plants', icon: Factory },
        { name: 'Asset Register', path: '/solar/om/admin/assets', icon: Cpu },
      ],
    },
    {
      title: 'Performance',
      items: [
        { name: 'Generation & KPIs', path: '/solar/om/admin/generation', icon: BarChart3 },
        { name: 'Cleaning & Soiling', path: '/solar/om/admin/cleaning', icon: Droplets },
      ],
    },
    {
      title: 'Maintenance & Field',
      items: [
        { name: 'Work Orders', path: '/solar/om/admin/work-orders', icon: Wrench, badge: openWoCount },
        { name: 'PM Planner & Calendar', path: '/solar/om/admin/pm-planner', icon: Calendar },
        { name: 'PM Templates', path: '/solar/om/admin/pm-templates', icon: ClipboardList },
        { name: 'Inspections & Tests', path: '/solar/om/admin/inspections', icon: ScanEye },
        { name: 'Technician Links', path: '/solar/om/admin/technicians', icon: Smartphone },
      ],
    },
    {
      title: 'Spares, Contracts & Reports',
      items: [
        { name: 'Spare Parts Store', path: '/solar/om/admin/spares', icon: Package },
        { name: 'Warranty & RMA', path: '/solar/om/admin/warranty-rma', icon: Shield },
        { name: 'Contracts & Billing', path: '/solar/om/admin/contracts', icon: FileSignature },
        { name: 'Monthly O&M Reports', path: '/solar/om/admin/reports', icon: FileBarChart2 },
      ],
    },
    ...(canManageRoles ? [{
      title: 'Administration',
      items: [
        { name: 'O&M Roles', path: '/solar/om/admin/roles', icon: ShieldCheck },
      ],
    }] : []),
  ];

  return (
    <aside
      className={`sidebar no-scrollbar ${isMobileOpen ? 'mobile-open' : ''}`}
      style={{
        display: 'flex',
        flexDirection: 'column',
        borderRight: '1px solid var(--dark-2)',
        height: '100%',
      }}
    >
      {/* Brand Header */}
      <div style={{
        padding: '1.5rem',
        display: 'flex', alignItems: 'center', gap: '0.75rem',
        borderBottom: '1px solid var(--dark-2)',
        flexShrink: 0,
      }}>
        <div style={{
          background: OM_VIOLET, color: 'white',
          padding: '0.5rem', borderRadius: 'var(--radius-md)', display: 'flex',
        }}>
          <Wrench size={24} />
        </div>
        <div>
          <h2 style={{ fontSize: '1rem', color: 'var(--white)', marginBottom: 0 }}>Circle Engineering</h2>
          <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Solar O&M System</span>
        </div>
      </div>

      {/* Nav Menu */}
      <nav className="no-scrollbar" style={{ padding: '1rem 0', flex: 1, overflowY: 'auto' }}>
        {menuGroups.map((group, idx) => (
          <div key={idx} style={{ marginBottom: '1.5rem' }}>
            <h3 style={{
              fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em',
              color: 'var(--text-muted)', padding: '0 1.5rem', marginBottom: '0.5rem',
            }}>
              {group.title}
            </h3>
            <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
              {group.items.map(item => {
                const isActive = location.pathname === item.path || location.pathname.startsWith(item.path + '/');
                const Icon = item.icon;
                return (
                  <li key={item.path} style={{ padding: '0.15rem 1rem' }}>
                    <Link
                      to={item.path}
                      onClick={() => isMobileOpen && closeMobileOpen()}
                      style={{
                        display: 'flex', alignItems: 'center', gap: '0.75rem',
                        padding: '0.6rem 1rem', borderRadius: 'var(--radius-md)',
                        color: isActive ? 'var(--white)' : 'var(--text-muted)',
                        backgroundColor: isActive ? 'rgba(124, 58, 237, 0.18)' : 'transparent',
                        borderLeft: isActive ? `3px solid ${OM_VIOLET}` : '3px solid transparent',
                        textDecoration: 'none', transition: 'all 0.2s',
                        fontWeight: isActive ? 600 : 500, fontSize: '0.9rem',
                      }}
                    >
                      <Icon size={18} color={isActive ? '#a78bfa' : 'currentColor'} />
                      <span style={{ flex: 1 }}>{item.name}</span>
                      {item.badge !== undefined && item.badge > 0 && (
                        <span style={{
                          background: '#ef4444',
                          color: '#ffffff',
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          padding: '0.1rem 0.45rem',
                          borderRadius: '999px',
                          minWidth: '18px',
                          textAlign: 'center',
                          lineHeight: 1.25,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          boxShadow: '0 2px 4px rgba(239, 68, 68, 0.4)',
                        }}>
                          {item.badge > 99 ? '99+' : item.badge}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}

        {/* Portal Switcher */}
        <div style={{ padding: '0 1.25rem', marginTop: '1rem' }}>
          <div style={{
            padding: '0.85rem',
            borderRadius: 'var(--radius-md)',
            backgroundColor: 'rgba(255, 255, 255, 0.04)',
            border: '1px solid var(--dark-2)',
            fontSize: '0.8rem',
          }}>
            <div style={{ fontWeight: 600, marginBottom: '0.4rem', color: 'var(--white)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <Sun size={14} color="#f59e0b" /> Solar Portals
            </div>
            <Link
              to="/solar/portal"
              style={{ color: '#a78bfa', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.78rem' }}
            >
              Switch Sub-Division <ExternalLink size={12} />
            </Link>
          </div>
        </div>
      </nav>

      {/* User Info + Logout */}
      <div style={{ padding: '1rem 1.5rem', borderTop: '1px solid var(--dark-2)' }}>
        <div style={{
          display: 'flex', alignItems: 'center', gap: '0.75rem',
          marginBottom: '0.75rem', padding: '0.5rem',
          background: 'rgba(124, 58, 237, 0.12)', borderRadius: 'var(--radius-md)',
        }}>
          <div style={{
            width: '32px', height: '32px', borderRadius: '50%',
            background: OM_VIOLET, color: 'white',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: '0.85rem', fontWeight: 700, flexShrink: 0,
          }}>
            {user?.name?.charAt(0)?.toUpperCase() || 'O'}
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--white)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {user?.name || 'O&M Admin'}
            </div>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
              {roleLabel}
            </div>
          </div>
        </div>
        <button
          onClick={handleLogout}
          style={{
            display: 'flex', alignItems: 'center', gap: '0.75rem',
            width: '100%', padding: '0.65rem 1rem',
            background: 'transparent', border: 'none',
            color: 'var(--danger)', cursor: 'pointer',
            fontSize: '0.875rem', fontWeight: 500,
            borderRadius: 'var(--radius-md)', transition: 'background 0.2s',
          }}
          onMouseEnter={e => e.currentTarget.style.backgroundColor = 'var(--danger-alpha)'}
          onMouseLeave={e => e.currentTarget.style.backgroundColor = 'transparent'}
        >
          <LogOut size={18} />
          Logout
        </button>
      </div>
    </aside>
  );
};
