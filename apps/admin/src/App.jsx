import { Suspense, lazy } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { AdminShell } from "./components/AdminShell.jsx";
import { RequireAdmin } from "./context/AuthContext.jsx";
import { Login } from "./pages/Login.jsx";
import { adminSections } from "./data/adminSections.js";
import { ToastProvider } from "./components/ToastProvider.jsx";

const Dashboard = lazy(() => import("./pages/Dashboard.jsx").then((m) => ({ default: m.Dashboard })));
const ResourcePage = lazy(() => import("./pages/ResourcePage.jsx").then((m) => ({ default: m.ResourcePage })));
const ProductManagementPage = lazy(() => import("./pages/ProductManagementPage.jsx").then((m) => ({ default: m.ProductManagementPage })));
const CategoryManagementPage = lazy(() => import("./pages/CategoryManagementPage.jsx").then((m) => ({ default: m.CategoryManagementPage })));
const ChatDetailAdmin = lazy(() => import("./pages/ChatDetailAdmin.jsx").then((m) => ({ default: m.ChatDetailAdmin })));
const ProductQuestionDetail = lazy(() => import("./pages/ProductQuestionDetail.jsx").then((m) => ({ default: m.ProductQuestionDetail })));
const ComplaintDetail = lazy(() => import("./pages/ComplaintDetail.jsx").then((m) => ({ default: m.ComplaintDetail })));
const ReviewDetail = lazy(() => import("./pages/ReviewDetail.jsx").then((m) => ({ default: m.ReviewDetail })));
const PrescriptionList = lazy(() => import("./pages/PrescriptionList.jsx").then((m) => ({ default: m.PrescriptionList })));
const AnalyticsPage = lazy(() => import("./pages/AnalyticsPage.jsx").then((m) => ({ default: m.AnalyticsPage })));
const UserManagementPage = lazy(() => import("./pages/UserManagementPage.jsx").then((m) => ({ default: m.UserManagementPage })));
const RoleManagementPage = lazy(() => import("./pages/RoleManagementPage.jsx").then((m) => ({ default: m.RoleManagementPage })));
const CouponManagementPage = lazy(() => import("./pages/CouponManagementPage.jsx").then((m) => ({ default: m.CouponManagementPage })));
const SupplierManagementPage = lazy(() => import("./pages/SupplierManagementPage.jsx").then((m) => ({ default: m.SupplierManagementPage })));
const TaskManagementPage = lazy(() => import("./pages/TaskManagementPage.jsx").then((m) => ({ default: m.TaskManagementPage })));
const ConsultationPage = lazy(() => import("./pages/ConsultationPage.jsx").then((m) => ({ default: m.ConsultationPage })));
const NotificationTemplateEditorPage = lazy(() => import("./pages/NotificationTemplateEditorPage.jsx").then((m) => ({ default: m.NotificationTemplateEditorPage })));
const AuditLogsPage = lazy(() => import("./pages/AuditLogsPage.jsx").then((m) => ({ default: m.AuditLogsPage })));
const BackupExportPage = lazy(() => import("./pages/BackupExportPage.jsx").then((m) => ({ default: m.BackupExportPage })));
const InventoryPage = lazy(() => import("./pages/InventoryPage.jsx").then((m) => ({ default: m.InventoryPage })));
const PaymentSettings = lazy(() => import("./pages/PaymentSettings.jsx").then((m) => ({ default: m.PaymentSettings })));
const CrmPage = lazy(() => import("./pages/CrmPage.jsx").then((m) => ({ default: m.CrmPage })));
const ContentCmsPage = lazy(() => import("./pages/ContentCmsPage.jsx").then((m) => ({ default: m.ContentCmsPage })));
const ManualOrderPage = lazy(() => import("./pages/ManualOrderPage.jsx").then((m) => ({ default: m.ManualOrderPage })));
const SettingsPage = lazy(() => import("./pages/SettingsPage.jsx").then((m) => ({ default: m.SettingsPage })));

export function App() {
  return (
    <ToastProvider>
      <Suspense fallback={<div className="admin-page"><div className="skeleton-line" /><div className="skeleton-line" style={{ width: "60%" }} /></div>}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/admin" element={<RequireAdmin><AdminShell /></RequireAdmin>}>
            <Route index element={<Navigate to="/admin/dashboard" replace />} />
            <Route path="dashboard" element={<Dashboard />} />
            {adminSections
              .filter((section) => section.key !== "dashboard")
              .map((section) => {
                const key = section.key;
                if (key === "products") return <Route key={key} path={section.path.replace("/admin/", "")} element={<ProductManagementPage />} />;
                if (key === "categories") return <Route key={key} path={section.path.replace("/admin/", "")} element={<CategoryManagementPage />} />;
                if (key === "prescriptions") return <Route key={key} path={section.path.replace("/admin/", "")} element={<PrescriptionList />} />;
                if (key === "analytics" || key === "revenue" || key === "customer-analytics") {
                  const initialTab = key === "revenue" ? "revenue" : key === "customer-analytics" ? "customers" : "sales";
                  return <Route key={key} path={section.path.replace("/admin/", "")} element={<AnalyticsPage key={key} initialTab={initialTab} />} />;
                }
                if (key === "users") return <Route key={key} path={section.path.replace("/admin/", "")} element={<UserManagementPage />} />;
                if (key === "roles") return <Route key={key} path={section.path.replace("/admin/", "")} element={<RoleManagementPage />} />;
                if (key === "coupons") return <Route key={key} path={section.path.replace("/admin/", "")} element={<CouponManagementPage />} />;
                if (key === "suppliers") return <Route key={key} path={section.path.replace("/admin/", "")} element={<SupplierManagementPage />} />;
                if (key === "tasks") return <Route key={key} path={section.path.replace("/admin/", "")} element={<TaskManagementPage />} />;
                if (key === "consultations") return <Route key={key} path={section.path.replace("/admin/", "")} element={<ConsultationPage />} />;
                if (key === "notification-templates") return <Route key={key} path={section.path.replace("/admin/", "")} element={<NotificationTemplateEditorPage />} />;
                if (key === "audit-logs") return <Route key={key} path={section.path.replace("/admin/", "")} element={<AuditLogsPage />} />;
                if (key === "exports") return <Route key={key} path={section.path.replace("/admin/", "")} element={<BackupExportPage />} />;
                if (key === "inventory") return <Route key={key} path={section.path.replace("/admin/", "")} element={<InventoryPage />} />;
                if (key === "payments") return <Route key={key} path={section.path.replace("/admin/", "")} element={<PaymentSettings />} />;
                if (key === "crm") return <Route key={key} path={section.path.replace("/admin/", "")} element={<CrmPage key={key} section={section} />} />;
                if (key === "content") return <Route key={key} path={section.path.replace("/admin/", "")} element={<ContentCmsPage key={key} section={section} />} />;
                if (key === "manual-orders") return <Route key={key} path={section.path.replace("/admin/", "")} element={<ManualOrderPage key={key} />} />;
                if (key.includes("settings") || key === "loyalty" || key === "upload-policy" || key === "footer") return <Route key={key} path={section.path.replace("/admin/", "")} element={<SettingsPage key={key} section={section} />} />;
                return <Route key={key} path={section.path.replace("/admin/", "")} element={<ResourcePage key={key} section={section} />} />;
              })}
            <Route path="chat/:id" element={<ChatDetailAdmin />} />
            <Route path="product-questions/:id" element={<ProductQuestionDetail />} />
            <Route path="complaints/:id" element={<ComplaintDetail />} />
            <Route path="reviews/:id" element={<ReviewDetail />} />
          </Route>
          <Route path="*" element={<Navigate to="/admin/dashboard" replace />} />
        </Routes>
      </Suspense>
    </ToastProvider>
  );
}
