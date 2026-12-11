import React from 'react';
import { Link } from 'react-router-dom';
import { Target } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { usePageTitle } from '../utils/usePageTitle'

export default function DashboardPage() {
  const { user } = useAuth();
  usePageTitle('Dashboard');

  const getDisplayName = (user) => {
    if (user.first_name || user.last_name) {
      return `${user.first_name || ''} ${user.last_name || ''}`.trim();
    }
    return user.username;
  };

  return (
    <div className="bg-canvas">
      <div className="container-custom py-8">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-4xl font-medium tracking-tight text-strong mb-3">
            Welcome back, {getDisplayName(user)}!
          </h1>
          <p className="text-lg text-default">
            Choose what to learn next.
          </p>
        </div>

        {/* Quick Actions */}
        <div className="max-w-md">
          <div className="bg-panel rounded-lg border border-edge">
            <div className="px-6 py-4 border-b border-edge">
              <h2 className="text-lg font-semibold text-strong flex items-center space-x-2">
                <Target className="w-5 h-5" />
                <span>Quick Actions</span>
              </h2>
            </div>
            <div className="p-6 space-y-4">
              <Link
                to="/courses"
                className="block w-full bg-wash text-strong rounded-lg px-4 py-3 text-center font-medium hover:bg-wash-strong transition-colors"
              >
                Explore Courses
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
