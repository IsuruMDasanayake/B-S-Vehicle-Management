import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { OmSidebar } from './OmSidebar';
import { OmNavbar } from './OmNavbar';

const OmLayout = () => {
  const [isMobileOpen, setIsMobileOpen] = useState(false);

  const toggleMobileOpen = () => setIsMobileOpen(prev => !prev);
  const closeMobileOpen = () => setIsMobileOpen(false);

  return (
    <div
      className="app-container"
      style={{
        '--primary': '#7c3aed',
        '--primary-light': '#ddd6fe',
        '--primary-dark': '#5b21b6',
        '--primary-alpha': 'rgba(124, 58, 237, 0.1)',
      }}
    >
      <OmSidebar isMobileOpen={isMobileOpen} closeMobileOpen={closeMobileOpen} />
      <div className={`sidebar-overlay ${isMobileOpen ? 'active' : ''}`} onClick={closeMobileOpen} />
      <div className="main-content">
        <OmNavbar toggleMobileOpen={toggleMobileOpen} />
        <main className="page-container" onClick={() => isMobileOpen && closeMobileOpen()}>
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default OmLayout;
