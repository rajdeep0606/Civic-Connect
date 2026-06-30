/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import AppLayout from './components/layout/AppLayout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import MapView from './pages/MapView';
import ReportIssue from './pages/ReportIssue';
import Insights from './pages/Insights';
import Leaderboard from './pages/Leaderboard';
import Profile from './pages/Profile';
import IssueDetail from './pages/IssueDetail';
import { Toaster } from './components/ui/sonner';
import AchievementPopup from './components/AchievementPopup';

// A simple wrapper to protect routes
function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  
  if (loading) return <div className="h-screen w-screen flex items-center justify-center">Loading...</div>;
  
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  
  return <>{children}</>;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <AppLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<Dashboard />} />
            <Route path="map" element={<MapView />} />
            <Route path="report" element={<ReportIssue />} />
            <Route path="insights" element={<Insights />} />
            <Route path="leaderboard" element={<Leaderboard />} />
            <Route path="profile" element={<Profile />} />
            <Route path="issue/:id" element={<IssueDetail />} />
          </Route>
        </Routes>
      </BrowserRouter>
      <Toaster />
      <AchievementPopup />
    </AuthProvider>
  );
}

