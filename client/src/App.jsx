import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { warmUpServer } from './api/axios.js';
import Navbar from './components/Navbar.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import HomePage from './pages/HomePage.jsx';
import JoinPage from './pages/student/JoinPage.jsx';
import StudentQuizPage from './pages/student/StudentQuizPage.jsx';
import DashboardPage from './pages/teacher/DashboardPage.jsx';
import LiveSessionPage from './pages/teacher/LiveSessionPage.jsx';
import LoginPage from './pages/teacher/LoginPage.jsx';
import PastSessionsPage from './pages/teacher/PastSessionsPage.jsx';
import QuizEditorPage from './pages/teacher/QuizEditorPage.jsx';
import RegisterPage from './pages/teacher/RegisterPage.jsx';
import ResultsPage from './pages/teacher/ResultsPage.jsx';

export default function App() {
  useEffect(() => {
    warmUpServer();
  }, []);

  return (
    <BrowserRouter>
      <AuthProvider>
        <div className="app-shell">
          <Navbar />
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/join" element={<JoinPage />} />
            <Route path="/play" element={<StudentQuizPage />} />

            <Route path="/teacher/login" element={<LoginPage />} />
            <Route path="/teacher/register" element={<RegisterPage />} />
            <Route
              path="/teacher/dashboard"
              element={
                <ProtectedRoute>
                  <DashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/teacher/quizzes/:quizId/edit"
              element={
                <ProtectedRoute>
                  <QuizEditorPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/teacher/sessions"
              element={
                <ProtectedRoute>
                  <PastSessionsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/teacher/sessions/:sessionId"
              element={
                <ProtectedRoute>
                  <LiveSessionPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/teacher/sessions/:sessionId/results"
              element={
                <ProtectedRoute>
                  <ResultsPage />
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </div>
      </AuthProvider>
    </BrowserRouter>
  );
}
