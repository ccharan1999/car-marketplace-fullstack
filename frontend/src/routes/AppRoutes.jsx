import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import { Spinner } from '../components/common/Feedback';
import { AdminLayout, MainLayout } from '../components/layout/Layouts';
import AdminActivityPage from '../features/admin/AdminActivityPage';
import AdminEnquiriesPage, { AdminEnquiryDetailPage } from '../features/admin/AdminEnquiriesPage';
import AdminListingDetailPage from '../features/admin/AdminListingDetailPage';
import AdminListingsPage from '../features/admin/AdminListingsPage';
import AdminMasterDataPage from '../features/admin/AdminMasterDataPage';
import AdminOverviewPage from '../features/admin/AdminOverviewPage';
import AdminReportsPage from '../features/admin/AdminReportsPage';
import AdminUsersPage from '../features/admin/AdminUsersPage';
import LoginPage from '../features/auth/LoginPage';
import { ForgotPasswordPage, ResetPasswordPage, VerifyEmailPage } from '../features/auth/RecoveryPages';
import RegisterPage from '../features/auth/RegisterPage';
import BrowsePage from '../features/cars/BrowsePage';
import CarDetailPage from '../features/cars/CarDetailPage';
import ComparePage from '../features/compare/ComparePage';
import DashboardPage from '../features/dashboard/DashboardPage';
import EnquiriesPage from '../features/enquiries/EnquiriesPage';
import EnquiryThreadPage from '../features/enquiries/EnquiryThreadPage';
import FavoritesPage from '../features/favorites/FavoritesPage';
import HomePage from '../features/home/HomePage';
import MyListingsPage from '../features/listings/MyListingsPage';
import NotificationsPage from '../features/notifications/NotificationsPage';
import ProfilePage from '../features/profile/ProfilePage';
import SellCarPage from '../features/sell/SellCarPage';
import {
  HelpPage,
  HowItWorksPage,
  NotFoundPage,
  PrivacyPage,
  TermsPage,
} from '../features/static/StaticPages';
import { AdminRoute, GuestOnlyRoute, MemberRoute, ProtectedRoute } from './guards';

// Charts (Recharts) are only needed by admins on this page, so load them on demand.
const AdminAnalyticsPage = lazy(() => import('../features/admin/AdminAnalyticsPage'));

/** Route map (spec §10.1). */
export default function AppRoutes() {
  return (
    <Routes>
      <Route element={<MainLayout />}>
        {/* public */}
        <Route index element={<HomePage />} />
        <Route path="cars" element={<BrowsePage />} />
        <Route path="compare" element={<ComparePage />} />
        <Route path="verify-email" element={<VerifyEmailPage />} />
        <Route path="how-it-works" element={<HowItWorksPage />} />
        <Route path="help" element={<HelpPage />} />
        <Route path="terms" element={<TermsPage />} />
        <Route path="privacy" element={<PrivacyPage />} />

        {/* guests only */}
        <Route element={<GuestOnlyRoute />}>
          <Route path="login" element={<LoginPage />} />
          <Route path="register" element={<RegisterPage />} />
          <Route path="forgot-password" element={<ForgotPasswordPage />} />
          <Route path="reset-password" element={<ResetPasswordPage />} />
        </Route>

        {/* logged-in users */}
        <Route element={<ProtectedRoute />}>
          <Route path="cars/:id" element={<CarDetailPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route element={<MemberRoute />}>
            <Route path="sell-car/:id?" element={<SellCarPage />} />
            <Route path="dashboard" element={<DashboardPage />} />
            <Route path="my-listings" element={<MyListingsPage />} />
            <Route path="favorites" element={<FavoritesPage />} />
            <Route path="my-enquiries" element={<EnquiriesPage />} />
            <Route path="my-enquiries/:id" element={<EnquiryThreadPage />} />
          </Route>
        </Route>

        {/* admins */}
        <Route path="admin" element={<AdminRoute />}>
          <Route element={<AdminLayout />}>
            <Route index element={<AdminOverviewPage />} />
            <Route path="listings" element={<AdminListingsPage />} />
            <Route path="listings/:id" element={<AdminListingDetailPage />} />
            <Route path="users" element={<AdminUsersPage />} />
            <Route path="master-data" element={<AdminMasterDataPage />} />
            <Route
              path="analytics"
              element={
                <Suspense fallback={<Spinner label="Loading charts…" />}>
                  <AdminAnalyticsPage />
                </Suspense>
              }
            />
            <Route path="reports" element={<AdminReportsPage />} />
            <Route path="enquiries" element={<AdminEnquiriesPage />} />
            <Route path="enquiries/:id" element={<AdminEnquiryDetailPage />} />
            <Route path="activity" element={<AdminActivityPage />} />
          </Route>
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
