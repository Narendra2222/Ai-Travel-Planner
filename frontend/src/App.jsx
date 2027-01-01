import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import ProtectedRoute from './components/ProtectedRoute';
import InstallAppBanner from './components/InstallAppBanner';
import { PlaceGalleryProvider } from './context/PlaceGalleryContext';

const HomePage = lazy(() => import('./pages/HomePage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const TravelPreferencesPage = lazy(() => import('./pages/TravelPreferencesPage'));
const DestinationExplorerPage = lazy(() => import('./pages/DestinationExplorerPage'));
const RecommendationsPage = lazy(() => import('./pages/RecommendationsPage'));
const ItineraryPlannerPage = lazy(() => import('./pages/ItineraryPlannerPage'));
const BudgetPlannerPage = lazy(() => import('./pages/BudgetPlannerPage'));
const MapsWeatherPage = lazy(() => import('./pages/MapsWeatherPage'));
const ChatbotPage = lazy(() => import('./pages/ChatbotPage'));
const ImageRecognitionPage = lazy(() => import('./pages/ImageRecognitionPage'));
const AdminDashboardPage = lazy(() => import('./pages/AdminDashboardPage'));
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const TripDetailPage = lazy(() => import('./pages/TripDetailPage'));
const SharedTripPage = lazy(() => import('./pages/SharedTripPage'));

function PageLoader() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#FAF9F6] text-[#0D5C54]">
      <Loader2 className="mr-2 h-5 w-5 animate-spin" />
      <span className="text-sm font-medium">Loading...</span>
    </div>
  );
}

export default function App() {
  return (
    <PlaceGalleryProvider>
      <Suspense fallback={<PageLoader />}>
        <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />

        <Route path="/dashboard" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
        <Route path="/preferences" element={<ProtectedRoute><TravelPreferencesPage /></ProtectedRoute>} />
        <Route path="/destinations" element={<DestinationExplorerPage />} />
        <Route path="/explore" element={<Navigate to="/destinations" replace />} />
        <Route path="/recommendations" element={<ProtectedRoute><RecommendationsPage /></ProtectedRoute>} />
        <Route path="/itinerary" element={<ProtectedRoute><ItineraryPlannerPage /></ProtectedRoute>} />
        <Route path="/planner" element={<Navigate to="/itinerary" replace />} />
        <Route path="/budget" element={<BudgetPlannerPage />} />
        <Route path="/maps-weather" element={<MapsWeatherPage />} />
        <Route path="/chatbot" element={<ProtectedRoute><ChatbotPage /></ProtectedRoute>} />
        <Route path="/image-recognition" element={<ImageRecognitionPage />} />
        <Route path="/photo-finder" element={<Navigate to="/image-recognition" replace />} />
        <Route path="/analytics" element={<AnalyticsPage />} />
        <Route path="/insights" element={<Navigate to="/analytics" replace />} />
        <Route path="/admin" element={<ProtectedRoute requireAdmin><AdminDashboardPage /></ProtectedRoute>} />
        <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
        <Route path="/trips/:tripId" element={<ProtectedRoute><TripDetailPage /></ProtectedRoute>} />
        <Route path="/shared-trip" element={<SharedTripPage />} />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <InstallAppBanner />
    </Suspense>
    </PlaceGalleryProvider>
  );
}
