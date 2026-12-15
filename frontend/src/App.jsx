import { lazy, Suspense, useEffect } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';

const CircleGroupWebsite = lazy(() => import('./pages/Website/CircleGroupWebsite'));
import Layout from './components/layout/Layout';
import Dashboard from './pages/Vehicle/Dashboard/Dashboard';
import VehiclesList from './pages/Vehicle/Vehicles/VehiclesList';
import HiringDetailsList from './pages/Vehicle/Vehicles/HiringDetailsList';
import VehiclePaymentsList from './pages/Vehicle/Vehicles/VehiclePaymentsList';
import DriversList from './pages/Vehicle/Drivers/DriversList';
import AssignmentsList from './pages/Vehicle/Assignments/AssignmentsList';
import FuelList from './pages/Vehicle/Fuel/FuelList';
import MaintenanceList from './pages/Vehicle/Maintenance/MaintenanceList';
import BreakdownsList from './pages/Vehicle/Breakdowns/BreakdownsList';
import GpsTracking from './pages/Vehicle/Gps/GpsTracking';
import GpsHistory from './pages/Vehicle/Gps/GpsHistory';
import GpsGeofencing from './pages/Vehicle/Gps/GpsGeofencing';
import GpsSettings from './pages/Vehicle/Gps/GpsSettings';
import GpsLayout from './pages/Vehicle/Gps/GpsLayout';
import ReportsDashboard from './pages/Vehicle/Reports/ReportsDashboard';
import SettingsPage from './pages/Vehicle/Settings/SettingsPage';
import Login from './pages/Auth/Login';
import Portal from './pages/Portal/Portal';
import ComingSoon from './pages/Portal/ComingSoon';
import PerformanceDashboard from './pages/Vehicle/Performance/PerformanceDashboard';
import PerformanceLayout from './pages/Vehicle/Performance/PerformanceLayout';
import DriverAnalytics from './pages/Vehicle/Performance/DriverAnalytics';
import VehicleAnalytics from './pages/Vehicle/Performance/VehicleAnalytics';
import ManageLogs from './pages/Vehicle/Performance/ManageLogs';
import PerformanceIntelligence from './pages/Vehicle/Performance/PerformanceIntelligence';

// Phase 1 New Imports
import TripsList from './pages/Vehicle/Trips/TripsList';
import RoutesList from './pages/Vehicle/Routes/RoutesList';
import ExpensesList from './pages/Vehicle/Expenses/ExpensesList';
import VendorsList from './pages/Vehicle/Vendors/VendorsList';
import SparePartsList from './pages/Vehicle/SpareParts/SparePartsList';
import TiresList from './pages/Vehicle/Tires/TiresList';
import AccidentsList from './pages/Vehicle/Accidents/AccidentsList';
import InspectionsList from './pages/Vehicle/Inspections/InspectionsList';
import VehicleDepartmentsList from './pages/Vehicle/Departments/DepartmentsList';
import UsersList from './pages/Vehicle/Users/UsersList';
import VehicleRequestsList from './pages/Vehicle/VehicleRequests/VehicleRequestsList';
import AuditLogsList from './pages/Vehicle/AuditLogs/AuditLogsList';
import RideLogsList from './pages/Vehicle/RideLogs/RideLogsList';
import DepositReview from './pages/Vehicle/Deposits/DepositReview';
import Alerts from './pages/Vehicle/Alerts/Alerts';
import useAuthStore from './store/authStore';

// CircleGroup Divisions
import CircleGroupLanding from './pages/Home/CircleGroupLanding';
import SolarLogin from './pages/Solar/SolarLogin';
import SolarPortal from './pages/Solar/SolarPortal';
import SolarFinanceLogin from './pages/Solar/Finance/SolarFinanceLogin';
import FinanceLayout from './pages/Solar/Finance/FinanceLayout';
import SolarFinanceDashboard from './pages/Solar/Finance/SolarFinanceDashboard';
import FinanceRoles from './pages/Solar/Finance/Roles/FinanceRoles';
import CashRequestsList from './pages/Solar/Finance/Requests/CashRequestsList';
import PettyCashList from './pages/Solar/Finance/PettyCash/PettyCashList';
import PettyCashAnalytics from './pages/Solar/Finance/PettyCash/PettyCashAnalytics';
import SolarFinanceMobileRequest from './pages/Solar/Finance/Mobile/SolarFinanceMobileRequest';
import ProjectsPnlReport from './pages/Solar/Finance/Pnl/ProjectsPnlReport';
import VoucherVerificationPage from './pages/Solar/Finance/Vouchers/VoucherVerificationPage';
import SolarFinanceActivityLogs from './pages/Solar/Finance/ActivityLogs/SolarFinanceActivityLogs';

// Solar Admin
import SolarLayout from './pages/Solar/Admin/SolarLayout';
import SolarHRLogin from './pages/Solar/HR/SolarHRLogin';

// Solar HR System
import HRLayout from './pages/Solar/HR/HRLayout';
import HRDashboard from './pages/Solar/HR/SolarHRDashboard';
import EmployeesList from './pages/Solar/HR/Employees/EmployeesList';
import EmployeeForm from './pages/Solar/HR/Employees/EmployeeForm';
import EmployeeProfile from './pages/Solar/HR/Employees/EmployeeProfile';
import HRDepartmentsList from './pages/Solar/HR/Departments/DepartmentsList';
import HRDesignationsList from './pages/Solar/HR/Departments/DesignationsList';
import AttendanceList from './pages/Solar/HR/Attendance/AttendanceList';
import LocationsList from './pages/Solar/HR/Attendance/LocationsList';
import LeaveManagement from './pages/Solar/HR/Leave/LeaveManagement';
import AttendanceCalendar from './pages/Solar/HR/Attendance/AttendanceCalendar';
import AttendanceReport from './pages/Solar/HR/Attendance/AttendanceReport';
// Employee Portal
import PortalLogin from './pages/Solar/HR/Portal/PortalLogin';
import PortalLayout from './pages/Solar/HR/Portal/PortalLayout';
import PortalHome from './pages/Solar/HR/Portal/PortalHome';
import PortalAttendance from './pages/Solar/HR/Portal/PortalAttendance';
import PortalLeave from './pages/Solar/HR/Portal/PortalLeave';
import PortalProfile from './pages/Solar/HR/Portal/PortalProfile';
import PortalAnnouncements from './pages/Solar/HR/Portal/PortalAnnouncements';
import PortalAppraisal from './pages/Solar/HR/Portal/PortalAppraisal';
import PortalProbation from './pages/Solar/HR/Portal/PortalProbation';
import PortalTraining from './pages/Solar/HR/Portal/PortalTraining';
import AppraisalManagement from './pages/Solar/HR/Appraisals/AppraisalManagement';
import ProbationManagement from './pages/Solar/HR/Probation/ProbationManagement';
import ProbationDetail from './pages/Solar/HR/Probation/ProbationDetail';
import TrainingManagement from './pages/Solar/HR/Training/TrainingManagement';
import HRSettings from './pages/Solar/HR/Settings/HRSettings';
import SolarDashboard from './pages/Solar/Admin/SolarDashboard';
import SolarSites from './pages/Solar/Admin/SolarSites';
import SolarProjects from './pages/Solar/Admin/SolarProjects';
import SolarProjectDetail from './pages/Solar/Admin/SolarProjectDetail';
import SolarSupervisors from './pages/Solar/Admin/SolarSupervisors';
import SolarReports from './pages/Solar/Admin/SolarReports';
import SolarMilestoneTemplates from './pages/Solar/Admin/SolarMilestoneTemplates';
import SolarNotifications from './pages/Solar/Admin/SolarNotifications';

// Solar Public
import SupervisorUpload from './pages/Solar/Upload/SupervisorUpload';

// Solar O&M Division
import SolarOmLogin from './pages/Solar/OM/SolarOmLogin';
import OmLayout from './pages/Solar/OM/OmLayout';
import OmDashboard from './pages/Solar/OM/OmDashboard';
import OmPlants from './pages/Solar/OM/OmPlants';
import OmPlantDetail from './pages/Solar/OM/OmPlantDetail';
import OmAssets from './pages/Solar/OM/OmAssets';
import OmWorkOrders from './pages/Solar/OM/OmWorkOrders';
import OmWorkOrderDetail from './pages/Solar/OM/OmWorkOrderDetail';
import OmTechnicianLinks from './pages/Solar/OM/OmTechnicianLinks';
import OmTechnicianPortal from './pages/Solar/OM/OmTechnicianPortal';
import OmRoles from './pages/Solar/OM/OmRoles';
import OmPmTemplates from './pages/Solar/OM/OmPmTemplates';
import OmPmPlanner from './pages/Solar/OM/OmPmPlanner';
import OmGeneration from './pages/Solar/OM/OmGeneration';
import OmCleaning from './pages/Solar/OM/OmCleaning';
import OmSpares from './pages/Solar/OM/OmSpares';
import OmWarrantyRma from './pages/Solar/OM/OmWarrantyRma';
import OmInspections from './pages/Solar/OM/OmInspections';
import OmContracts from './pages/Solar/OM/OmContracts';
import OmReports from './pages/Solar/OM/OmReports';

const ProtectedRoute = ({ children }) => {
  const isAuthenticated = useAuthStore(state => state.isAuthenticated);
  return isAuthenticated ? children : <Navigate to="/vehicle/login" replace />;
};

const RoleProtectedRoute = ({ children, allowedRoles, fallbackLogin = "/vehicle/login", fallbackUnauthorized = "/vehicle/portal" }) => {
  const user = useAuthStore(state => state.user);
  if (!user) return <Navigate to={fallbackLogin} replace />;
  
  const hasRole = allowedRoles.some(role => 
    user?.roles?.includes(role) || 
    user?.role === role || 
    user?.finance_role === role
  );
  return hasRole ? children : <Navigate to={fallbackUnauthorized} replace />;
};

function App() {
  const isAuthenticated = useAuthStore(state => state.isAuthenticated);
  const user = useAuthStore(state => state.user);
  const fetchUser = useAuthStore(state => state.fetchUser);

  useEffect(() => {
    if (isAuthenticated && !user) {
      fetchUser();
    }
  }, [isAuthenticated, user, fetchUser]);

  if (isAuthenticated && !user) {
    return <div style={{display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh'}}>Loading...</div>;
  }

  return (
    <Routes>
      {/* ── Circle Engineering Official Public Website ───────────────────────── */}
      <Route
        path="/"
        element={
          <Suspense
            fallback={
              <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: '#071A3D', color: '#FFFFFF', fontFamily: 'sans-serif' }}>
                Loading Circle Engineering...
              </div>
            }
          >
            <CircleGroupWebsite />
          </Suspense>
        }
      />

      {/* ── CircleGroup Division Portal ─────────────────────────────────────── */}
      <Route path="/portal" element={<CircleGroupLanding />} />

      {/* ── Vehicle Division ─────────────────────────────────────────── */}
      <Route path="/vehicle/login" element={<Login />} />
      <Route path="/vehicle/portal" element={<RoleProtectedRoute allowedRoles={['super_admin', 'vehicle_admin', 'fleet_manager', 'driver', 'mechanic', 'department_manager']}><Portal /></RoleProtectedRoute>} />

      <Route path="/vehicle/admin" element={<RoleProtectedRoute allowedRoles={['super_admin', 'vehicle_admin', 'fleet_manager', 'driver', 'mechanic', 'department_manager', 'dept_manager']}><Layout /></RoleProtectedRoute>}>
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<Dashboard />} />
        
        {/* Fleet */}
        <Route path="vehicles" element={<RoleProtectedRoute allowedRoles={['super_admin', 'fleet_manager', 'vehicle_admin']}><VehiclesList /></RoleProtectedRoute>} />
        <Route path="hiring-details" element={<RoleProtectedRoute allowedRoles={['super_admin', 'fleet_manager', 'vehicle_admin']}><HiringDetailsList /></RoleProtectedRoute>} />
        <Route path="vehicle-payments" element={<RoleProtectedRoute allowedRoles={['super_admin', 'fleet_manager', 'vehicle_admin']}><VehiclePaymentsList /></RoleProtectedRoute>} />
        <Route path="drivers" element={<RoleProtectedRoute allowedRoles={['super_admin', 'fleet_manager', 'vehicle_admin']}><DriversList /></RoleProtectedRoute>} />
        <Route path="assignments" element={<RoleProtectedRoute allowedRoles={['super_admin', 'fleet_manager', 'driver', 'department_manager', 'dept_manager', 'vehicle_admin']}><AssignmentsList /></RoleProtectedRoute>} />
        <Route path="vehicle-requests" element={<RoleProtectedRoute allowedRoles={['super_admin', 'fleet_manager', 'department_manager', 'dept_manager', 'vehicle_admin']}><VehicleRequestsList /></RoleProtectedRoute>} />
        
        {/* Operations */}
        <Route path="trips" element={<RoleProtectedRoute allowedRoles={['super_admin', 'fleet_manager', 'vehicle_admin']}><TripsList /></RoleProtectedRoute>} />
        <Route path="routes" element={<RoleProtectedRoute allowedRoles={['super_admin', 'fleet_manager', 'vehicle_admin']}><RoutesList /></RoleProtectedRoute>} />
        <Route path="ride-logs" element={<RoleProtectedRoute allowedRoles={['super_admin', 'fleet_manager', 'vehicle_admin']}><RideLogsList /></RoleProtectedRoute>} />
        <Route path="fuel" element={<RoleProtectedRoute allowedRoles={['super_admin', 'fleet_manager', 'driver', 'vehicle_admin']}><FuelList /></RoleProtectedRoute>} />
        
        {/* Maintenance & Safety */}
        <Route path="maintenance" element={<RoleProtectedRoute allowedRoles={['super_admin', 'fleet_manager', 'mechanic', 'vehicle_admin']}><MaintenanceList /></RoleProtectedRoute>} />
        <Route path="breakdowns" element={<RoleProtectedRoute allowedRoles={['super_admin', 'fleet_manager', 'driver', 'mechanic', 'vehicle_admin']}><BreakdownsList /></RoleProtectedRoute>} />
        <Route path="accidents" element={<RoleProtectedRoute allowedRoles={['super_admin', 'fleet_manager', 'vehicle_admin']}><AccidentsList /></RoleProtectedRoute>} />
        <Route path="inspections" element={<RoleProtectedRoute allowedRoles={['super_admin', 'fleet_manager', 'mechanic', 'vehicle_admin']}><InspectionsList /></RoleProtectedRoute>} />
        <Route path="tires" element={<RoleProtectedRoute allowedRoles={['super_admin', 'fleet_manager', 'mechanic', 'vehicle_admin']}><TiresList /></RoleProtectedRoute>} />
        <Route path="spare-parts" element={<RoleProtectedRoute allowedRoles={['super_admin', 'fleet_manager', 'mechanic', 'vehicle_admin']}><SparePartsList /></RoleProtectedRoute>} />

        {/* Finances & Vendors */}
        <Route path="expenses" element={<RoleProtectedRoute allowedRoles={['super_admin', 'vehicle_admin', 'fleet_manager']}><ExpensesList /></RoleProtectedRoute>} />
        <Route path="vendors" element={<RoleProtectedRoute allowedRoles={['super_admin', 'vehicle_admin', 'fleet_manager']}><VendorsList /></RoleProtectedRoute>} />
        
        {/* Organization */}
        <Route path="departments" element={<RoleProtectedRoute allowedRoles={['super_admin', 'vehicle_admin', 'fleet_manager']}><VehicleDepartmentsList /></RoleProtectedRoute>} />
        <Route path="users" element={<RoleProtectedRoute allowedRoles={['super_admin']}><UsersList /></RoleProtectedRoute>} />
        <Route path="audit-logs" element={<RoleProtectedRoute allowedRoles={['super_admin']}><AuditLogsList /></RoleProtectedRoute>} />
        <Route path="alerts" element={<RoleProtectedRoute allowedRoles={['super_admin', 'vehicle_admin', 'fleet_manager']}><Alerts /></RoleProtectedRoute>} />
        
        {/* Reports & Settings */}
        <Route path="reports" element={<RoleProtectedRoute allowedRoles={['super_admin', 'vehicle_admin', 'fleet_manager', 'department_manager', 'dept_manager']}><ReportsDashboard /></RoleProtectedRoute>} />
        <Route path="settings" element={<RoleProtectedRoute allowedRoles={['super_admin']}><SettingsPage /></RoleProtectedRoute>} />
      </Route>

      {/* Dedicated GPS Dashboard */}
      <Route path="/vehicle/admin/gps" element={<RoleProtectedRoute allowedRoles={['super_admin', 'vehicle_admin', 'fleet_manager']}><GpsLayout /></RoleProtectedRoute>}>
        <Route index element={<GpsTracking />} />
        <Route path="history" element={<GpsHistory />} />
        <Route path="geofences" element={<RoleProtectedRoute allowedRoles={['super_admin', 'fleet_manager', 'vehicle_admin']}><GpsGeofencing /></RoleProtectedRoute>} />
        <Route path="settings" element={<RoleProtectedRoute allowedRoles={['super_admin', 'vehicle_admin']}><GpsSettings /></RoleProtectedRoute>} />
      </Route>

      {/* Dedicated Performance Dashboard */}
      <Route path="/vehicle/admin/performance" element={<RoleProtectedRoute allowedRoles={['super_admin', 'vehicle_admin', 'fleet_manager']}><PerformanceLayout /></RoleProtectedRoute>}>
        <Route index element={<PerformanceDashboard />} />
        <Route path="drivers" element={<DriverAnalytics />} />
        <Route path="vehicles" element={<VehicleAnalytics />} />
        <Route path="deposits" element={<DepositReview />} />
        <Route path="manage" element={<ManageLogs />} />
        <Route path="intelligence" element={<PerformanceIntelligence />} />
      </Route>

      {/* ── Solar Division ─────────────────────────────────── */}
      <Route path="/solar/login" element={<SolarLogin />} />
      <Route path="/solar/portal" element={<SolarPortal />} />
      
      {/* ── Solar Finance Sub-Division ────────────────────────────── */}
      <Route path="/solar/finance/login" element={<SolarFinanceLogin />} />
      <Route path="/solar/finance/request/:token" element={<SolarFinanceMobileRequest />} />
      <Route path="/solar/finance/vouchers/verify" element={<VoucherVerificationPage />} />
      <Route path="/solar/finance/vouchers/verify/:ref" element={<VoucherVerificationPage />} />
      <Route path="/solar/finance/dashboard" element={<Navigate to="/solar/finance/admin/dashboard" replace />} />
      <Route path="/solar/finance" element={<Navigate to="/solar/finance/admin/dashboard" replace />} />

      <Route path="/solar/finance/admin" element={<RoleProtectedRoute allowedRoles={['super_admin', 'solar_admin', 'solar_finance_admin', 'finance_admin', 'director', 'project_director', 'project_manager', 'accountant']} fallbackLogin="/solar/finance/login" fallbackUnauthorized="/solar/finance/login"><FinanceLayout /></RoleProtectedRoute>}>
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<SolarFinanceDashboard />} />
        <Route path="roles" element={<FinanceRoles />} />
        <Route path="requests" element={<CashRequestsList />} />
        <Route path="petty-cash" element={<PettyCashList />} />
        <Route path="petty-cash-analytics" element={<PettyCashAnalytics />} />
        <Route path="projects-pnl" element={<ProjectsPnlReport />} />
        <Route path="activity-logs" element={<SolarFinanceActivityLogs />} />
      </Route>
      
      {/* ── Solar HR Sub-Division ─────────────────────────────────── */}
      <Route path="/solar/hr/login" element={<SolarHRLogin />} />
      {/* Legacy redirect — old route before layout refactor */}
      <Route path="/solar/hr/dashboard" element={<Navigate to="/solar/hr/admin/dashboard" replace />} />

      <Route path="/solar/hr/admin" element={<RoleProtectedRoute allowedRoles={['super_admin', 'solar_hr_admin']}><HRLayout /></RoleProtectedRoute>}>
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<HRDashboard />} />

        {/* Employees */}
        <Route path="employees" element={<EmployeesList />} />
        <Route path="employees/new" element={<EmployeeForm />} />
        <Route path="employees/:id" element={<EmployeeProfile />} />
        <Route path="employees/:id/edit" element={<EmployeeForm />} />

        {/* Departments & Designations */}
        <Route path="departments" element={<HRDepartmentsList />} />
        <Route path="designations" element={<HRDesignationsList />} />
        
        {/* Attendance */}
        <Route path="attendance" element={<AttendanceList />} />
        <Route path="attendance/calendar" element={<AttendanceCalendar />} />
        <Route path="attendance/report" element={<AttendanceReport />} />
        <Route path="locations" element={<LocationsList />} />
        <Route path="leave" element={<LeaveManagement />} />
        <Route path="appraisals" element={<AppraisalManagement />} />
        <Route path="probation" element={<ProbationManagement />} />
        <Route path="probation/:id" element={<ProbationDetail />} />
        <Route path="training" element={<TrainingManagement />} />
        <Route path="reports" element={<AttendanceReport />} />
        <Route path="settings" element={<RoleProtectedRoute allowedRoles={['super_admin']} fallbackUnauthorized="/solar/hr/admin/dashboard"><HRSettings /></RoleProtectedRoute>} />
      </Route>

      {/* ── HR Employee Portal ──────────────────────────────────────────── */}
      <Route path="/solar/hr/portal/login" element={<PortalLogin />} />
      <Route path="/solar/hr/portal" element={<RoleProtectedRoute allowedRoles={['super_admin', 'solar_hr_admin', 'solar_employee']} fallbackLogin="/solar/hr/portal/login" fallbackUnauthorized="/solar/hr/portal/login"><PortalLayout /></RoleProtectedRoute>}>
        <Route index element={<Navigate to="home" replace />} />
        <Route path="home" element={<PortalHome />} />
        <Route path="attendance" element={<PortalAttendance />} />
        <Route path="leaves" element={<PortalLeave />} />
        <Route path="appraisals" element={<PortalAppraisal />} />
        <Route path="probation" element={<PortalProbation />} />
        <Route path="training" element={<PortalTraining />} />
        <Route path="profile" element={<PortalProfile />} />
        <Route path="announcements" element={<PortalAnnouncements />} />
      </Route>
      
      <Route path="/solar/admin" element={<RoleProtectedRoute allowedRoles={['super_admin', 'solar_admin']}><SolarLayout /></RoleProtectedRoute>}>
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<SolarDashboard />} />
        <Route path="sites" element={<SolarSites />} />
        <Route path="projects" element={<SolarProjects />} />
        <Route path="projects/:id" element={<SolarProjectDetail />} />
        <Route path="supervisors" element={<SolarSupervisors />} />
        <Route path="reports" element={<SolarReports />} />
        <Route path="templates" element={
          <RoleProtectedRoute allowedRoles={['super_admin']}>
            <SolarMilestoneTemplates />
          </RoleProtectedRoute>
        } />
        <Route path="notifications" element={
          <RoleProtectedRoute allowedRoles={['super_admin', 'solar_admin']}>
            <SolarNotifications />
          </RoleProtectedRoute>
        } />
      </Route>

      {/* ── Solar Public Upload (No auth) ─────────────────────────────────── */}
      <Route path="/upload/:token" element={<SupervisorUpload />} />

      {/* ── Solar O&M Sub-Division (Separate Portal) ──────────────────────── */}
      <Route path="/solar/om/login" element={<SolarOmLogin />} />
      <Route path="/solar/om/tech/:token" element={<OmTechnicianPortal />} />
      <Route path="/solar/om/dashboard" element={<Navigate to="/solar/om/admin/dashboard" replace />} />
      <Route path="/solar/om" element={<Navigate to="/solar/om/admin/dashboard" replace />} />

      <Route
        path="/solar/om/admin"
        element={
          <RoleProtectedRoute
            allowedRoles={['super_admin', 'solar_admin', 'solar_om_manager', 'solar_om_engineer', 'solar_om_viewer']}
            fallbackLogin="/solar/om/login"
            fallbackUnauthorized="/solar/om/login"
          >
            <OmLayout />
          </RoleProtectedRoute>
        }
      >
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<OmDashboard />} />
        <Route path="plants" element={<OmPlants />} />
        <Route path="plants/:id" element={<OmPlantDetail />} />
        <Route path="assets" element={<OmAssets />} />
        <Route path="work-orders" element={<OmWorkOrders />} />
        <Route path="work-orders/:id" element={<OmWorkOrderDetail />} />
        <Route path="pm-templates" element={<OmPmTemplates />} />
        <Route path="pm-planner" element={<OmPmPlanner />} />
        <Route path="generation" element={<OmGeneration />} />
        <Route path="cleaning" element={<OmCleaning />} />
        <Route path="spares" element={<OmSpares />} />
        <Route path="warranty-rma" element={<OmWarrantyRma />} />
        <Route path="inspections" element={<OmInspections />} />
        <Route path="contracts" element={<OmContracts />} />
        <Route path="reports" element={<OmReports />} />
        <Route path="technicians" element={<OmTechnicianLinks />} />
        <Route
          path="roles"
          element={
            <RoleProtectedRoute
              allowedRoles={['super_admin', 'solar_om_manager']}
              fallbackLogin="/solar/om/login"
              fallbackUnauthorized="/solar/om/admin/dashboard"
            >
              <OmRoles />
            </RoleProtectedRoute>
          }
        />
      </Route>

      {/* ── Legacy redirect — old /login path ────────────────────────── */}
      <Route path="/login" element={<Navigate to="/vehicle/login" replace />} />
      <Route path="/portal" element={<Navigate to="/vehicle/portal" replace />} />
      <Route path="/vehicle/admin/*" element={<Navigate to="/vehicle/admin" replace />} />
    </Routes>
  );
}

export default App;



