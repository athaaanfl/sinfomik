// frontend/src/pages/LoginPage.js
import React, { useState, useEffect } from 'react';
import { loginUser } from '../api/auth'; // Import fungsi login dari API
import './LoginPage.css';
import { useSettings, getSettingImageUrl } from '../context/SettingsContext';
import AnnouncementBanner from '../components/AnnouncementBanner';
import AnnouncementPopup from '../components/AnnouncementPopup';

const IconAward = ({ className = 'w-4 h-4' }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="8" r="7" />
    <polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88" />
  </svg>
);

const IconBookOpen = ({ className = 'w-4 h-4' }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
    <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
  </svg>
);

const IconShield = ({ className = 'w-5 h-5' }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
  </svg>
);

const IconUser = ({ className = 'w-5 h-5' }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
    <circle cx="12" cy="7" r="4" />
  </svg>
);

const IconLock = ({ className = 'w-4 h-4' }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
  </svg>
);

const IconEye = ({ className = 'w-5 h-5' }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

const IconEyeOff = ({ className = 'w-5 h-5' }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
    <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
    <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
    <line x1="1" y1="1" x2="23" y2="23" />
  </svg>
);

const IconLogIn = ({ className = 'w-5 h-5' }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
    <polyline points="10 17 15 12 10 7" />
    <line x1="15" y1="12" x2="3" y2="12" />
  </svg>
);

const IconSpinner = ({ className = 'w-5 h-5 animate-spin' }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
  </svg>
);

const IconCheckCircle = ({ className = 'w-5 h-5' }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
    <polyline points="22 4 12 14.01 9 11.01" />
  </svg>
);

const IconAlertCircle = ({ className = 'w-5 h-5' }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="10" />
    <line x1="12" y1="8" x2="12" y2="12" />
    <line x1="12" y1="16" x2="12.01" y2="16" />
  </svg>
);

function LoginPage({ onLogin }) {
  const { settings, loading: settingsLoading } = useSettings();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [userType, setUserType] = useState('admin'); // Default ke admin
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState(''); // 'success' | 'error' | 'warning' | 'info'
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const currentYear = new Date().getFullYear();

  useEffect(() => {
    // Check for session invalidation or expiry messages from previous logout
    const sessionInvalidatedMsg = sessionStorage.getItem('sessionInvalidatedMessage');
    const sessionExpiredMsg = sessionStorage.getItem('sessionExpiredMessage');
    
    if (sessionInvalidatedMsg) {
      setMessage(sessionInvalidatedMsg);
      setMessageType('warning');
      sessionStorage.removeItem('sessionInvalidatedMessage');
    } else if (sessionExpiredMsg) {
      setMessage(sessionExpiredMsg);
      setMessageType('info');
      sessionStorage.removeItem('sessionExpiredMessage');
    }
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault(); // Mencegah refresh halaman
    if (isSubmitting) return;

    setMessage(''); // Reset pesan
    setMessageType('');
    setIsSubmitting(true);

    try {
      const response = await loginUser(username, password, userType);
      console.log('🔍 Login response:', response);
      
      if (response.success) {
        console.log('✅ Login success, user data:', response.user);
        setMessage(response.message);
        setMessageType('success');
        
        // Validate user data before calling onLogin
        if (!response.user || !response.user.type || !response.user.username || !response.user.id) {
          console.error('❌ Invalid user data in response:', response.user);
          setMessage('Error: Data pengguna tidak valid. Silakan hubungi admin.');
          setMessageType('error');
          return;
        }
        
        // Save isSuperAdmin in localStorage and pass role info to App
        localStorage.setItem('isSuperAdmin', response.user && response.user.role === 'superadmin' ? 'true' : 'false');
        console.log('🔄 Calling onLogin with:', response.user.type, response.user.username, response.user.id, response.user.role);
        onLogin(response.user.type, response.user.username, response.user.id, response.user.role);
        // Navigasi akan ditangani oleh App.js melalui Navigate component
      } else {
        console.log('❌ Login failed:', response.message);
        setMessage(response.message);
        setMessageType('error');
      }
    } catch (error) {
      console.error('❌ Login error:', error);
      setMessage('Tidak dapat terhubung ke server.');
      setMessageType('error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRoleChange = (role) => {
    if (isSubmitting) return;
    setUserType(role);
  };

  const togglePasswordVisibility = () => {
    setShowPassword((prev) => !prev);
  };

  const getMessageBoxClass = () => {
    if (messageType === 'success') {
      return 'bg-emerald-50 text-emerald-800 border border-emerald-200';
    }
    if (messageType === 'warning') {
      return 'bg-amber-50 text-amber-900 border border-amber-300';
    }
    if (messageType === 'info') {
      return 'bg-sky-50 text-sky-900 border border-sky-200';
    }
    return 'bg-red-50 text-red-800 border border-red-200';
  };

  return (
    <div className="login-page-wrapper min-h-screen flex flex-col justify-center overflow-x-hidden animate-fadeIn">
      <div className="flex p-4 py-8 sm:py-10 w-full">
        <div className="container mx-auto px-2 sm:px-4 w-full min-w-[320px]">
          <div className="max-w-5xl mx-auto">
            <AnnouncementBanner variant="login" />

            {/* Unified Split-Card Container */}
            <div className="grid md:grid-cols-2 rounded-3xl overflow-hidden bg-white border border-slate-200/90 shadow-xl">
              {/* Left Side - Full-Height School Hero */}
              <div className="hidden md:flex relative min-h-[560px] bg-[#1E3A5F] flex-col justify-end overflow-hidden">
                {settingsLoading ? (
                  <div className="absolute inset-0 bg-[#1E3A5F]/85 animate-pulse" aria-label="Memuat latar sekolah..." />
                ) : (
                  <img
                    src={getSettingImageUrl(settings.login_background) || "/bglogin.jpg"}
                    alt={settings.school_name || "Sekolah Binekas"}
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-[#0F172A]/90 via-[#1E3A5F]/50 to-[#1E3A5F]/15" />

                <div className="relative z-10 p-8 lg:p-10 text-white">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-200 text-xs font-semibold tracking-wide uppercase mb-4">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400" aria-hidden="true" />
                    Sinfomik Portal Akademik
                  </div>
                  <h2 className="text-3xl font-bold tracking-tight text-white mb-2">
                    {settings.school_name || 'Sekolah Binekas'}
                  </h2>
                  <p className="text-base text-slate-200 leading-relaxed max-w-sm">
                    {settings.login_tagline || 'Membangun Generasi Cerdas dan Berkarakter'}
                  </p>

                  <div className="flex flex-wrap gap-3 mt-6 pt-5 border-t border-white/15">
                    <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/10 backdrop-blur-sm border border-white/15 text-xs font-medium text-white">
                      <IconAward className="w-4 h-4 text-amber-300" />
                      <span>Akreditasi A</span>
                    </div>
                    <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/10 backdrop-blur-sm border border-white/15 text-xs font-medium text-white">
                      <IconBookOpen className="w-4 h-4 text-sky-300" />
                      <span>Kurikulum Merdeka</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Side - Clean Scholarly Login Form */}
              <div className="p-8 sm:p-10 lg:p-12 flex flex-col justify-center bg-white relative">
                {/* Subtle Amber-Navy Top Accent Bar (mobile & desktop polish) */}
                <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#1E3A5F] via-[#2563EB] to-[#D97706]" aria-hidden="true" />

                <div className="text-center mb-7">
                  <div className="flex items-center justify-center min-h-[72px] mb-4">
                    {settingsLoading ? (
                      <div className="w-24 h-16 rounded-xl bg-slate-100 animate-pulse" aria-label="Memuat logo..." />
                    ) : (
                      <img
                        src={getSettingImageUrl(settings.school_logo) || "/logo-binekas.png"}
                        alt={`${settings.school_name || 'School'} Logo`}
                        className="h-16 sm:h-[72px] w-auto max-w-[200px] object-contain"
                      />
                    )}
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                    Portal Login
                  </h1>
                  <p className="text-slate-500 mt-1.5 text-sm sm:text-[15px] font-medium">
                    {settings.login_subtitle || 'Sistem Informasi Akademik'}
                  </p>
                </div>

                <div
                  role="group"
                  aria-label="Pilih peran login"
                  className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 border border-slate-200/80 rounded-xl mb-6"
                >
                  <button
                    type="button"
                    onClick={() => handleRoleChange('admin')}
                    aria-pressed={userType === 'admin'}
                    disabled={isSubmitting}
                    className={`role-btn min-h-[44px] px-4 py-2.5 rounded-lg text-sm font-semibold flex items-center justify-center transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-[#1E3A5F] focus:ring-offset-1 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                      userType === 'admin'
                        ? 'bg-[#1E3A5F] text-white shadow-sm'
                        : 'bg-transparent text-slate-600 hover:text-slate-900 hover:bg-white/70'
                    }`}
                  >
                    <IconShield className="mr-2 w-4 h-4" /> Admin
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRoleChange('guru')}
                    aria-pressed={userType === 'guru'}
                    disabled={isSubmitting}
                    className={`role-btn min-h-[44px] px-4 py-2.5 rounded-lg text-sm font-semibold flex items-center justify-center transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-[#1E3A5F] focus:ring-offset-1 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                      userType === 'guru'
                        ? 'bg-[#1E3A5F] text-white shadow-sm'
                        : 'bg-transparent text-slate-600 hover:text-slate-900 hover:bg-white/70'
                    }`}
                  >
                    <IconUser className="mr-2 w-4 h-4" /> Guru
                  </button>
                </div>

                <form onSubmit={handleSubmit} className="space-y-5">
                  <div>
                    <label htmlFor="username" className="flex items-center gap-1.5 text-sm font-semibold text-slate-700 mb-1.5">
                      <IconUser className="w-4 h-4 text-slate-500" />
                      <span>Username</span>
                    </label>
                    <input
                      type="text"
                      id="username"
                      name="username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      autoComplete="username"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      disabled={isSubmitting}
                      className="login-input block w-full px-4 py-3 text-slate-900 placeholder-slate-400 bg-white border border-slate-300 rounded-xl transition-colors duration-200 hover:border-slate-400 disabled:bg-slate-50 disabled:cursor-not-allowed"
                      placeholder="Masukkan username"
                      required
                    />
                  </div>

                  <div>
                    <label htmlFor="password" className="flex items-center gap-1.5 text-sm font-semibold text-slate-700 mb-1.5">
                      <IconLock className="w-4 h-4 text-slate-500" />
                      <span>Password</span>
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        id="password"
                        name="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        autoComplete="current-password"
                        disabled={isSubmitting}
                        className="login-input block w-full px-4 py-3 pr-12 text-slate-900 placeholder-slate-400 bg-white border border-slate-300 rounded-xl transition-colors duration-200 hover:border-slate-400 disabled:bg-slate-50 disabled:cursor-not-allowed"
                        placeholder="Masukkan password"
                        required
                      />
                      <button
                        type="button"
                        onClick={togglePasswordVisibility}
                        disabled={isSubmitting}
                        aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                        aria-pressed={showPassword}
                        className="absolute inset-y-0 right-1 my-auto h-11 w-11 flex items-center justify-center text-slate-500 hover:text-[#1E3A5F] rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-[#1E3A5F] cursor-pointer disabled:opacity-50"
                      >
                        {showPassword ? <IconEyeOff className="w-5 h-5" /> : <IconEye className="w-5 h-5" />}
                      </button>
                    </div>
                  </div>

                  <div className="pt-1">
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="w-full min-h-[48px] flex justify-center items-center py-3 px-4 border border-transparent rounded-xl shadow-sm text-white bg-[#1E3A5F] hover:bg-[#162C49] focus:outline-none focus:ring-4 focus:ring-[#1E3A5F]/25 font-semibold text-base transition-colors duration-200 cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed"
                    >
                      {isSubmitting ? (
                        <>
                          <IconSpinner className="mr-2 w-5 h-5 animate-spin" />
                          <span>Memproses...</span>
                        </>
                      ) : (
                        <>
                          <span>Masuk</span>
                          <IconLogIn className="ml-2 w-5 h-5" />
                        </>
                      )}
                    </button>
                  </div>
                </form>

                {message && (
                  <div
                    role="alert"
                    className={`mt-5 p-3.5 rounded-xl text-sm font-medium flex items-center justify-center gap-2 animate-slideInUp ${getMessageBoxClass()}`}
                  >
                    {messageType === 'success' ? (
                      <IconCheckCircle className="w-5 h-5 flex-shrink-0" />
                    ) : (
                      <IconAlertCircle className="w-5 h-5 flex-shrink-0" />
                    )}
                    <span>{message}</span>
                  </div>
                )}

                <div className="mt-7 pt-5 border-t border-slate-100 text-center text-xs text-slate-500">
                  <p className="font-medium text-slate-600">© {currentYear} {settings.school_name || 'Sekolah Binekas'}</p>
                  <p className="mt-0.5">Sistem Informasi Akademik v2.0</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <AnnouncementPopup />
    </div>
  );
}
export default LoginPage;
