import React from 'react';
import { Menu, ArrowLeft } from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import Notification from './Notification';

const Header = ({ toggleSidebar }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const isIhlr = location.pathname.startsWith('/ihlr');
  const isTryOut = location.pathname.startsWith('/tryout-status');

  // Match exact screenshot subtitles
  let pageTitle = isTryOut
    ? 'Try Out Status Overview'
    : (isIhlr ? 'IHLR Analytics & Overview' : 'Creator Dashboard');
  if (location.pathname.includes('/create-tryout')) {
    pageTitle = 'Create Tryout';
  } else if (location.pathname.includes('/all-tryouts')) {
    pageTitle = 'All Tryouts';
  } else if (location.pathname.includes('/create-request')) {
    pageTitle = isIhlr ? 'Create IHLR Analysis Request' : 'Create Production Request';
  } else if (location.pathname.includes('/my-requests') || location.pathname.includes('/all-requests')) {
    pageTitle = isIhlr ? 'IHLR Request Tracking' : 'Request Tracking';
  } else if (location.pathname.includes('/notifications')) {
    pageTitle = 'Notifications Centre';
  } else if (location.pathname.includes('/profile') || location.pathname.includes('/users')) {
    pageTitle = 'User Profile & Team Management';
  }

  const userDept = (user?.department || (() => {
    try {
      const u = sessionStorage.getItem('todo_user') || localStorage.getItem('todo_user');
      return u ? JSON.parse(u)?.department : '';
    } catch {
      return '';
    }
  })() || '').trim().toUpperCase();

  const isQad = userDept === 'QAD';
  const isAdmin = user?.role?.toUpperCase() === 'ADMIN' || isQad;

  const currentUserName = user?.name || (() => {
    try {
      const u = sessionStorage.getItem('todo_user') || localStorage.getItem('todo_user');
      return u ? JSON.parse(u)?.name : '';
    } catch {
      return '';
    }
  })() || 'User';

  return (
    <header className="h-16 bg-white border-b border-slate-200/80 sticky top-0 z-30 px-4 sm:px-8 flex items-center justify-between shadow-2xs">
      <div className="flex items-center gap-3 sm:gap-6">
        {/* Mobile Sidebar Toggle */}
        <button
          onClick={toggleSidebar}
          className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-800 lg:hidden cursor-pointer"
        >
          <Menu className="w-5 h-5" />
        </button>

        {/* Back to System Selection Button */}
        <button
          onClick={() => navigate('/system-selection')}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-slate-900 text-xs font-semibold cursor-pointer transition border border-slate-200/70 shadow-2xs"
          title="Back to System Selection"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>
      </div>

      {/* Right User Controls */}
      <div className="flex items-center gap-2 sm:gap-4">
        {/* Notification Bell */}
        <Notification />

        <div className="h-6 w-px bg-slate-200 hidden sm:block" />

        {/* User Info Avatar (Non-clickable) */}
        <div className="flex items-center gap-2.5 select-none">
          <div className="w-8 h-8 rounded-full bg-[#2563eb] text-white flex items-center justify-center font-bold text-xs shadow-sm">
            {currentUserName.charAt(0).toUpperCase()}
          </div>
          <div className="text-left hidden sm:block leading-tight">
            <span className="block text-xs font-bold text-slate-900">{currentUserName}</span>
            <span className="block text-[10px] text-slate-400 font-medium">
              {userDept ? userDept.toLowerCase().split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ') : 'Production'}
            </span>
          </div>
        </div>
      </div>
    </header>
  );
};

export default Header;
