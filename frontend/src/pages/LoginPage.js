// frontend/src/pages/LoginPage.js
import React, { useState, useEffect } from 'react';
import { loginUser } from '../api/auth'; // Import fungsi login dari API
import './LoginPage.css';
import { useSettings, getSettingImageUrl } from '../context/SettingsContext';
import AnnouncementBanner from '../components/AnnouncementBanner';
import AnnouncementPopup from '../components/AnnouncementPopup';

const IconAward = ({ className = 'w-5 h-5' }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="8" r="7" />
    <polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88" />
  </svg>
);

const IconUsers = ({ className = 'w-5 h-5' }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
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
  const [messageType, setMessageType] = useState(''); // 'success' atau 'error'
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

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

  return (
    <div className="login-page-wrapper bg-gradient-to-br from-indigo-100 via-purple-50 to-pink-100 min-h-screen flex flex-col justify-center overflow-x-hidden animate-fadeIn">
      <div className="flex p-4 py-8 w-full">
        <div className="container mx-auto px-4 w-full min-w-[320px]">
          <div className="max-w-5xl mx-auto">
            <AnnouncementBanner variant="login" />
            <div className="grid md:grid-cols-2 gap-8 items-center">
              {/* Left Side - Hero Image */}
              <div className="hidden md:block rounded-3xl overflow-hidden shadow-2xl relative transform hover:scale-[1.02] transition-transform duration-500">
                {settingsLoading ? (
                  <div className="w-full h-[500px] bg-indigo-900/70 animate-pulse" aria-label="Memuat latar sekolah..." />
                ) : (
                  <img 
                    src={getSettingImageUrl(settings.login_background) || "/bglogin.jpg"} 
                    alt={settings.school_name || "Sekolah Binekas"} 
                    className="w-full h-[500px] object-cover" 
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-indigo-900/80 via-indigo-600/40 to-transparent"></div>
                <div className="absolute bottom-0 left-0 right-0 p-8 text-white">
                  <div className="backdrop-blur-sm bg-white/10 rounded-2xl p-6">
                    <h2 className="text-3xl font-bold mb-2">{settings.school_name || 'Sekolah Binekas'}</h2>
                    <p className="text-lg opacity-90">{settings.login_tagline || 'Membangun Generasi Cerdas dan Berkarakter'}</p>
                    <div className="flex gap-4 mt-4">
                      <div className="flex items-center gap-2">
                        <IconAward className="w-5 h-5" />
                        <span className="text-sm">Akreditasi A</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <IconUsers className="w-5 h-5" />
                        <span className="text-sm">1000+ Siswa</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

            {/* Right Side - Login Form */}
            <div className="bg-white/95 backdrop-blur-md p-10 rounded-3xl shadow-2xl login-card border border-white/20">
              <div className="text-center mb-8">
                <div className="inline-flex items-center justify-center p-2.5 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-2xl mb-4 shadow-lg">
                  <div className="bg-white/95 rounded-xl p-1.5 flex items-center justify-center min-w-[76px] min-h-[76px]">
                    {settingsLoading ? (
                      <div className="w-16 h-16 rounded-lg bg-gray-200 animate-pulse" aria-label="Memuat logo..." />
                    ) : (
                      <img 
                        src={getSettingImageUrl(settings.school_logo) || "/logo-binekas.png"} 
                        alt={`${settings.school_name || 'School'} Logo`} 
                        className="h-16 w-auto max-w-[180px] object-contain rounded-lg" 
                      />
                    )}
                  </div>
                </div>
                <h1 className="text-3xl font-bold bg-gradient-to-r from-indigo-600 to-purple-600 bg-clip-text text-transparent mt-4">
                  Portal Login
                </h1>
                <p className="text-gray-600 mt-2 font-medium">{settings.login_subtitle || 'Sistem Informasi Akademik'}</p>
              </div>

              <div
                role="group"
                aria-label="Pilih peran login"
                className="grid grid-cols-2 gap-2 p-1.5 bg-gray-100 rounded-xl mb-8"
              >
                <button
                  type="button"
                  onClick={() => handleRoleChange('admin')}
                  aria-pressed={userType === 'admin'}
                  disabled={isSubmitting}
                  className={`role-btn min-h-[44px] px-4 py-2.5 rounded-lg font-semibold flex items-center justify-center transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-1 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                    userType === 'admin'
                      ? 'bg-gradient-to-r from-indigo-600 to-indigo-700 text-white shadow-md'
                      : 'bg-transparent text-gray-700 hover:bg-white/70'
                  }`}
                >
                  <IconShield className="mr-2 w-5 h-5" /> Admin
                </button>
                <button
                  type="button"
                  onClick={() => handleRoleChange('guru')}
                  aria-pressed={userType === 'guru'}
                  disabled={isSubmitting}
                  className={`role-btn min-h-[44px] px-4 py-2.5 rounded-lg font-semibold flex items-center justify-center transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-1 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                    userType === 'guru'
                      ? 'bg-gradient-to-r from-indigo-600 to-indigo-700 text-white shadow-md'
                      : 'bg-transparent text-gray-700 hover:bg-white/70'
                  }`}
                >
                  <IconUser className="mr-2 w-5 h-5" /> Guru
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-6">
                <div>
                  <label htmlFor="username" className="flex items-center gap-1.5 text-sm font-semibold text-gray-700 mb-2">
                    <IconUser className="w-4 h-4" />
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
                    className="block w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500 transition-all duration-200 hover:border-gray-300 disabled:bg-gray-50 disabled:cursor-not-allowed"
                    placeholder="Masukkan username"
                    required
                  />
                </div>

                <div>
                  <label htmlFor="password" className="flex items-center gap-1.5 text-sm font-semibold text-gray-700 mb-2">
                    <IconLock className="w-4 h-4" />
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
                      className="block w-full px-4 py-3 pr-12 border-2 border-gray-200 rounded-xl focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500 transition-all duration-200 hover:border-gray-300 disabled:bg-gray-50 disabled:cursor-not-allowed"
                      placeholder="Masukkan password"
                      required
                    />
                    <button
                      type="button"
                      onClick={togglePasswordVisibility}
                      disabled={isSubmitting}
                      aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                      aria-pressed={showPassword}
                      className="absolute inset-y-0 right-1 my-auto h-11 w-11 flex items-center justify-center text-gray-500 hover:text-indigo-600 rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer disabled:opacity-50"
                    >
                      {showPassword ? <IconEyeOff className="w-5 h-5" /> : <IconEye className="w-5 h-5" />}
                    </button>
                  </div>
                </div>

                <div>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full min-h-[52px] flex justify-center items-center py-3.5 px-4 border border-transparent rounded-xl shadow-lg text-white bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 focus:outline-none focus:ring-4 focus:ring-indigo-300 font-semibold text-lg transition-all duration-200 cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed"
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
                  className={`mt-6 p-4 rounded-xl text-center font-semibold flex items-center justify-center gap-2 animate-slideInUp ${
                    messageType === 'success'
                      ? 'bg-green-50 text-green-800 border-2 border-green-200'
                      : 'bg-red-50 text-red-800 border-2 border-red-200'
                  }`}
                >
                  {messageType === 'success' ? (
                    <IconCheckCircle className="w-5 h-5 flex-shrink-0" />
                  ) : (
                    <IconAlertCircle className="w-5 h-5 flex-shrink-0" />
                  )}
                  <span>{message}</span>
                </div>
              )}

              <div className="mt-8 text-center text-sm text-gray-500">
                <p className="font-medium">© 2025 Sekolah Binekas</p>
                <p className="mt-1">Sistem Informasi Akademik v2.0</p>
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
