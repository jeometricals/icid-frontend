import { BrowserRouter as Router, Routes, Route, Navigate, useParams } from 'react-router-dom'
import { AuthProvider } from './contexts/AuthContext'
import { ProjectRolesProvider } from './contexts/ProjectRolesContext'
import { TaskCountProvider } from './contexts/TaskCountContext'
import { EditModeProvider } from './contexts/RedlineContext'
import ProtectedRoute from './components/ProtectedRoute'
import AppLayout from './components/AppLayout'

// Pages
import LoginPage from './pages/LoginPage'
import ProjectSelectionPage from './pages/ProjectSelectionPage'
import ProjectDashboard from './pages/ProjectDashboard'
import DraftsListPage from './pages/DraftsListPage'
import ReportArchivePage from './pages/ReportArchivePage'
import ProgressPage from './pages/ProgressPage'
import AssessmentsPage from './pages/AssessmentsPage'
import PropertiesPage from './pages/PropertiesPage'
import PropertyPage from './pages/PropertyPage'
import PirPage from './pages/PirPage'
import PedRampInspectionPage from './pages/PedRampInspectionPage'
import PedRampTifPage from './pages/PedRampTifPage'
import TaskOrderPage from './pages/TaskOrderPage'
import TaskOrdersPage from './pages/TaskOrdersPage'
import IDRPage from './pages/IDRPage'
import ReviewQueuePage from './pages/ReviewQueuePage'
import ProjectRolesPage from './pages/ProjectRolesPage'
import AdminIdrsPage from './pages/AdminIdrsPage'
import AdminUsersPage from './pages/AdminUsersPage'
import AdminProjectsPage from './pages/AdminProjectsPage'
import AdminFlagTemplatesPage from './pages/AdminFlagTemplatesPage'
import AdminPayItemsPage from './pages/AdminPayItemsPage'
import AdminImportSmartPirsPage from './pages/AdminImportSmartPirsPage'
import GeneralReportPage from './pages/reports/GeneralReportPage'
import SWCBReportPage from './pages/reports/SWCBReportPage'
import ConcMixReportPage from './pages/reports/ConcMixReportPage'
import ConcCylReportPage from './pages/reports/ConcCylReportPage'
import DSPReportPage from './pages/reports/DSPReportPage'
import ACReportPage from './pages/reports/ACReportPage'

// Report pages used to live at .../report/:reportId, and every one of them was a General
function LegacyReportRedirect() {
  const { projectId, idrId, reportId } = useParams()
  return <Navigate to={`/project/${projectId}/idr/${idrId}/general/${reportId}`} replace />
}

function AppRoutes() {
  return (
    <Routes>
      {/* The only page open to someone who isn't signed in */}
      <Route path="/login" element={<LoginPage />} />

      <Route element={<ProtectedRoute />}>
        {/* Every signed-in page sits under the app header */}
        <Route element={<AppLayout />}>
          <Route path="/projects" element={<ProjectSelectionPage />} />
          <Route path="/review" element={<ReviewQueuePage />} />
          <Route path="/admin/projects/:projectId/roles" element={<ProjectRolesPage />} />
          <Route path="/admin/idrs" element={<AdminIdrsPage />} />
          <Route path="/admin/users" element={<AdminUsersPage />} />
          <Route path="/admin/projects" element={<AdminProjectsPage />} />
          <Route path="/admin/projects/:projectId/pay-items" element={<AdminPayItemsPage />} />
          <Route path="/admin/projects/:projectId/templates" element={<AdminFlagTemplatesPage />} />
          <Route path="/admin/import-smart-pirs" element={<AdminImportSmartPirsPage />} />
          <Route path="/project/:projectId" element={<ProjectDashboard />} />
          <Route path="/project/:projectId/drafts" element={<DraftsListPage />} />
          <Route path="/project/:projectId/archive" element={<ReportArchivePage />} />
          <Route path="/project/:projectId/progress" element={<ProgressPage />} />
          <Route path="/project/:projectId/assessments" element={<AssessmentsPage />} />
          <Route path="/project/:projectId/properties" element={<PropertiesPage />} />
          <Route path="/project/:projectId/properties/:propertyId" element={<PropertyPage />} />
          <Route path="/project/:projectId/properties/:propertyId/pir" element={<PirPage />} />
          <Route path="/project/:projectId/ped-ramp-corners/:cornerId/inspection" element={<PedRampInspectionPage />} />
          <Route path="/project/:projectId/ped-ramp-tifs/:tifId" element={<PedRampTifPage />} />
          <Route path="/project/:projectId/task-orders" element={<TaskOrdersPage />} />
          <Route path="/project/:projectId/task-orders/:taskOrderId" element={<TaskOrderPage />} />
          <Route path="/project/:projectId/idr/:idrId" element={<IDRPage />} />
          <Route path="/project/:projectId/idr/:idrId/general/:reportId" element={<GeneralReportPage />} />
          <Route path="/project/:projectId/idr/:idrId/swcb/:reportId" element={<SWCBReportPage />} />
          <Route path="/project/:projectId/idr/:idrId/ac/:reportId" element={<ACReportPage />} />
          <Route path="/project/:projectId/idr/:idrId/conc-mix/:reportId" element={<ConcMixReportPage />} />
          <Route path="/project/:projectId/idr/:idrId/conc-cyl/:reportId" element={<ConcCylReportPage />} />
          <Route path="/project/:projectId/idr/:idrId/dsp/:reportId" element={<DSPReportPage />} />
        </Route>
        <Route path="/project/:projectId/idr/:idrId/report/:reportId" element={<LegacyReportRedirect />} />
        <Route path="/" element={<Navigate to="/projects" replace />} />
        <Route path="*" element={<Navigate to="/projects" replace />} />
      </Route>
    </Routes>
  )
}

function App() {
  return (
    <Router>
      <AuthProvider>
        <ProjectRolesProvider>
          <TaskCountProvider>
            <EditModeProvider>
              <AppRoutes />
            </EditModeProvider>
          </TaskCountProvider>
        </ProjectRolesProvider>
      </AuthProvider>
    </Router>
  )
}

export default App
