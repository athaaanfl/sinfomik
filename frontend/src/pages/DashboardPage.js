import React, { useState, useEffect, useRef } from 'react';
import './DashboardPage.css'; // Impor CSS yang baru

// Import semua komponen fitur
import TASemester from '../features/admin/TASemester';
import Student from '../features/admin/student';
import Teacher from '../features/admin/teacher';
import ClassManagement from '../features/admin/classManagement';
import Course from '../features/admin/course';
// import GradeType from '../features/admin/grade'; // DISABLED - Fitur manajemen tipe nilai dihilangkan
import StudentClassEnroll from '../features/admin/studentClassEnroll';
import TeacherClassEnroll from '../features/admin/teacherClassEnroll';
import ClassPromote from '../features/admin/classPromote';
import CapaianPembelajaranManagement from '../features/admin/capaianPembelajaranManagement';
import AdminAnalytics from '../features/admin/analytics';
import InputNilai from '../features/guru/inputNilai';
import RekapNilai from '../features/guru/rekapNilai';
// import PenilaianCapaianPembelajaran from '../features/guru/cp'; // DISABLED - Fitur dihilangkan
import WaliKelasGradeView from '../features/guru/WaliKelasGradeView';
// import GuruAnalytics from '../features/guru/analytics'; // DISABLED - Merged into WaliKelasGradeView
import ChangePassword from '../features/guru/changePassword';
import Settings from '../features/admin/settings';
import AnnouncementPopup from '../components/AnnouncementPopup';
import AnnouncementBanner from '../components/AnnouncementBanner';
import { useSettings, getSettingImageUrl } from '../context/SettingsContext';

import * as adminApi from '../api/admin';
import * as guruApi from '../api/guru';

function DashboardPage({ userRole, username, userId, onLogout, isSuperAdmin }) {
    const { settings, loading: settingsLoading } = useSettings();
    const sidebarLogoSrc = getSettingImageUrl(settings?.school_logo) || '/logo-binekas.svg';
    const [activeMenuItem, setActiveMenuItem] = useState('');
    const [activeTASemester, setActiveTASemester] = useState(null);
    const [loadingTAS, setLoadingTAS] = useState(true);
    const [errorTAS, setErrorTAS] = useState(null);
    
    // ✅ FIX: Deteksi mobile yang lebih akurat - PRIORITASKAN SCREEN WIDTH
    const [isMobile, setIsMobile] = useState(() => {
        if (typeof window !== 'undefined') {
            const screenWidth = window.innerWidth;
            
            // PRIORITAS 1: Screen width < 768px = selalu mobile
            if (screenWidth < 768) {
                return true;
            }
            
            // PRIORITAS 2: Screen width >= 768px = desktop/tablet
            // Hanya cek user-agent untuk smartphone, bukan tablet atau laptop touchscreen
            const isSmartphone = /iPhone|iPod|Android.*Mobile|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
            
            // Jika width >= 768px tapi smartphone, tetap anggap mobile (rare case)
            // Tapi biasanya smartphone max width 428px, jadi ini edge case
            return isSmartphone && screenWidth < 768;
        }
        return false;
    });
    
    // ✅ FIX: Sidebar default open di laptop (width >= 768px) dengan localStorage persistence
    const [isSidebarOpen, setSidebarOpen] = useState(() => {
        if (typeof window !== 'undefined') {
            try {
                const screenWidth = window.innerWidth;
                const savedPreference = localStorage.getItem('sidebar-open-preference');
                
                // SIMPLE: Screen width < 768px = mobile (closed), >= 768px = desktop (use preference)
                const isMobileNow = screenWidth < 768;
                
                if (isMobileNow) {
                    return false; // Mobile: always closed by default
                } else {
                    return savedPreference !== null ? savedPreference === 'true' : true; // Desktop: preference or default open
                }
            } catch (e) {
                console.warn('localStorage not available:', e);
                // Fallback: width check only
                return window.innerWidth >= 768;
            }
        }
        return true;
    });
    
    const [isSidebarCollapsed, setSidebarCollapsed] = useState(() => {
        if (typeof window !== 'undefined') {
            try {
                const savedCollapsed = localStorage.getItem('sidebar-collapsed');
                return savedCollapsed === 'true';
            } catch (e) {
                return false;
            }
        }
        return false;
    });

    // ✅ Persist sidebar state ke localStorage
    useEffect(() => {
        try {
            if (!isMobile) {
                // Hanya simpan preference di desktop mode
                localStorage.setItem('sidebar-open-preference', String(isSidebarOpen));
            }
        } catch (e) {
            console.warn('Cannot save sidebar preference:', e);
        }
    }, [isSidebarOpen, isMobile]);
    
    useEffect(() => {
        try {
            localStorage.setItem('sidebar-collapsed', String(isSidebarCollapsed));
        } catch (e) {
            console.warn('Cannot save collapsed state:', e);
        }
    }, [isSidebarCollapsed]);
    
    const prevIsMobileRef = useRef(isMobile);

    // ✅ FIX: Handle resize dengan breakpoint yang tepat (768px)
    useEffect(() => {
        const handleResize = () => {
            const screenWidth = window.innerWidth;
            const mobile = screenWidth < 768;
            const wasMobile = prevIsMobileRef.current;

            setIsMobile(mobile);

            if (!wasMobile && mobile) {
                setSidebarOpen(false);
            } else if (wasMobile && !mobile && !isSidebarCollapsed) {
                setSidebarOpen(true);
            } else if (!mobile && !isSidebarOpen && !isSidebarCollapsed) {
                setSidebarOpen(true);
            }

            prevIsMobileRef.current = mobile;
        };

        window.addEventListener('resize', handleResize);
        handleResize(); // Call once on mount

        return () => window.removeEventListener('resize', handleResize);
    }, [isSidebarOpen, isSidebarCollapsed]);

    useEffect(() => {
        const fetchActiveTASemester = async () => {
            setLoadingTAS(true);
            try {
                // Use appropriate API based on user role
                const data = userRole === 'admin' 
                    ? await adminApi.getTASemester()
                    : await guruApi.getTASemester();
                    
                const active = data.find(ta => ta.is_aktif);
                setActiveTASemester(active || null);
            } catch (error) {
                console.error("Error fetching active TA/Semester:", error);
                setErrorTAS(error.message);
            } finally {
                setLoadingTAS(false);
            }
        };
        fetchActiveTASemester();
    }, [userRole]);

    // Tambahkan ikon & kategori ke item menu
    const adminMenuItems = [
        { name: "Tahun Ajaran & Semester", key: "ta-semester", component: TASemester, icon: "fas fa-calendar", group: "Master Data" },
        { name: "Manajemen Siswa", key: "manajemen-siswa", component: Student, icon: "fas fa-users", group: "Master Data" },
        { name: "Manajemen Guru", key: "manajemen-guru", component: Teacher, icon: "fas fa-chalkboard-teacher", group: "Master Data" },
        { name: "Manajemen Kelas", key: "manajemen-kelas", component: ClassManagement, icon: "fas fa-door-open", group: "Master Data" },
        { name: "Manajemen Mata Pelajaran", key: "manajemen-mapel", component: Course, icon: "fas fa-book", group: "Master Data" },
        // { name: "Manajemen Tipe Nilai", key: "manajemen-tipe-nilai", component: GradeType, icon: "fas fa-star" }, // DISABLED - Fitur dihilangkan
        { name: "Manajemen Capaian Pembelajaran", key: "manajemen-cp", component: CapaianPembelajaranManagement, icon: "fas fa-bullseye", group: "Akademik & Penugasan" },
        { name: "Penugasan Siswa ke Kelas", key: "penugasan-siswa-kelas", component: StudentClassEnroll, icon: "fas fa-user-graduate", group: "Akademik & Penugasan" },
        { name: "Penugasan Guru ke Mapel & Kelas", key: "penugasan-guru-mapel-kelas", component: TeacherClassEnroll, icon: "fas fa-tasks", group: "Akademik & Penugasan" },
        { name: "Pindah Semester Kelas", key: "pindah-semester-kelas", component: ClassPromote, icon: "fas fa-level-up-alt", group: "Akademik & Penugasan" },
        { name: "Analytics & Laporan", key: "analytics", component: AdminAnalytics, icon: "fas fa-chart-line", group: "Analitik & Sistem" },
        { name: "Pengaturan Sistem", key: "settings", component: Settings, icon: "fas fa-cog", group: "Analitik & Sistem", superAdminOnly: true },
    ];

    const guruMenuItems = [
        { name: "Input Nilai", key: "input-nilai", component: InputNilai, icon: "fas fa-edit" },
        { name: "Rekap Nilai", key: "rekap-nilai", component: RekapNilai, icon: "fas fa-chart-bar" },
        // { name: "Penilaian CP", key: "penilaian-cp", component: PenilaianCapaianPembelajaran, icon: "fas fa-check-circle" }, // DISABLED
        { name: "Nilai Wali Kelas", key: "nilai-wali-kelas", component: WaliKelasGradeView, icon: "fas fa-eye" },
        // { name: "Analytics Kelas", key: "analytics-guru", component: () => <GuruAnalytics idGuru={userId} />, icon: "fas fa-chart-line" }, // DISABLED - Use Nilai Kelas Wali instead
        { name: "Ganti Password", key: "ganti-password", component: ChangePassword, icon: "fas fa-key" },
    ];

    const siswaMenuItems = [
        { name: "Lihat Nilai", key: "lihat-nilai", component: () => <p>Fitur Lihat Nilai untuk Siswa akan segera hadir.</p>, icon: "fas fa-poll" },
    ];

    useEffect(() => {
        // Choose initial menu item based on role and superadmin flag (avoid showing hidden items to non-superadmin admins)
        let initialKey = '';
        if (userRole === 'admin') {
            // ✅ Admin non-superadmin dapat akses: analytics, CP, penugasan siswa & guru ke kelas
            const visible = isSuperAdmin ? adminMenuItems : adminMenuItems.filter(item => 
                ['analytics', 'manajemen-cp', 'penugasan-siswa-kelas', 'penugasan-guru-mapel-kelas'].includes(item.key)
            );
            initialKey = visible[0]?.key || '';
        } else if (userRole === 'guru') {
            initialKey = guruMenuItems[0]?.key;
        } else if (userRole === 'siswa') {
            initialKey = siswaMenuItems[0]?.key;
        }
        setActiveMenuItem(initialKey);
    }, [userRole, isSuperAdmin]);

    const handleMenuClick = (menuKey) => {
        setActiveMenuItem(menuKey);
        // Close sidebar on mobile after menu selection
        if (isMobile) {
            setSidebarOpen(false);
        }
    };

    // Close mobile drawer on Escape key
    useEffect(() => {
        if (!isMobile || !isSidebarOpen) return;
        const onKeyDown = (e) => {
            if (e.key === 'Escape') setSidebarOpen(false);
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [isMobile, isSidebarOpen]);    const renderContentComponent = () => {
        // Determine visible items for the current user (same logic as sidebar)
        // ✅ Admin non-superadmin dapat akses: analytics, CP, penugasan siswa & guru ke kelas
        const visibleItems = userRole === 'admin' ? (isSuperAdmin ? adminMenuItems : adminMenuItems.filter(item => 
            ['analytics', 'manajemen-cp', 'penugasan-siswa-kelas', 'penugasan-guru-mapel-kelas'].includes(item.key)
        )) : userRole === 'guru' ? guruMenuItems : siswaMenuItems;

        // Find selected item among visible items; fall back to first visible item if needed
        let selectedItem = visibleItems.find(item => item.key === activeMenuItem);
        if (!selectedItem && visibleItems.length > 0) selectedItem = visibleItems[0];

        const ActiveComponent = selectedItem ? selectedItem.component : null;

        if (!ActiveComponent) {
            return <p>Pilih menu di sidebar.</p>;
        }

        let componentProps = { userId, isSuperAdmin };
        if (activeTASemester) {
            componentProps.activeTASemester = activeTASemester;
        }
        
        // Khusus untuk TASemester component, tambahkan setActiveTASemester
        if (selectedItem.key === 'ta-semester') {
            componentProps.setActiveTASemester = setActiveTASemester;
        }

        return <ActiveComponent {...componentProps} />;
    };

    // If user is admin but NOT superadmin, show limited admin menu (analytics, CP, penugasan siswa & guru)
    // ✅ Admin non-superadmin dapat akses: analytics, CP, penugasan siswa & guru ke kelas
    const adminVisibleItems = isSuperAdmin ? adminMenuItems : adminMenuItems.filter(item => 
        ['analytics', 'manajemen-cp', 'penugasan-siswa-kelas', 'penugasan-guru-mapel-kelas'].includes(item.key)
    );
    const menuItems = userRole === 'admin' ? adminVisibleItems : userRole === 'guru' ? guruMenuItems : siswaMenuItems;
    const activeItemObj = menuItems.find(item => item.key === activeMenuItem) || menuItems[0] || null;

    const handleSidebarToggle = () => {
        if (isMobile) {
            setSidebarOpen(prev => !prev);
        } else {
            setSidebarCollapsed(prev => !prev);
        }
    };

    const isSidebarExpanded = isMobile ? isSidebarOpen : !isSidebarCollapsed;

    // Group menu items by category if present (Admin)
    const groupedMenuSections = (() => {
        const hasGroups = menuItems.some(item => item.group);
        if (!hasGroups) return [{ label: null, items: menuItems }];
        const order = [];
        const map = {};
        menuItems.forEach(item => {
            const g = item.group || 'Lainnya';
            if (!map[g]) {
                map[g] = [];
                order.push(g);
            }
            map[g].push(item);
        });
        return order.map(label => ({ label, items: map[label] }));
    })();

    return (
        <div className="dashboard-container">
            {/* Overlay untuk menutup sidebar - aktif di mode mobile */}
            {isMobile && isSidebarOpen && (
                <div 
                    className="sidebar-overlay active" 
                    onClick={() => setSidebarOpen(false)}
                ></div>
            )}

            <div className={`app-sidebar ${isSidebarOpen ? 'open' : ''} ${!isMobile && isSidebarCollapsed ? 'collapsed' : ''}`}
                 data-sidebar-open={isSidebarOpen ? 'true' : 'false'}
                 style={isMobile ? { 
                     transform: isSidebarOpen ? 'translateX(0)' : 'translateX(-100%)',
                     transition: 'transform 0.25s cubic-bezier(0.4, 0, 0.2, 1)'
                 } : {}}>
                <div className="sidebar-header">
                    <div 
                        className={`school-logo ${!isMobile && isSidebarCollapsed ? 'clickable' : ''}`}
                        onClick={!isMobile && isSidebarCollapsed ? () => setSidebarCollapsed(false) : undefined}
                        title={!isMobile && isSidebarCollapsed ? "Buka sidebar" : ""}
                    >
                        {settingsLoading ? (
                            <div
                                className="logo-image animate-pulse"
                                style={{ width: !isMobile && isSidebarCollapsed ? 38 : 96, height: !isMobile && isSidebarCollapsed ? 38 : 56 }}
                                aria-label="Memuat logo..."
                            />
                        ) : (
                            <>
                                <img 
                                    key={sidebarLogoSrc}
                                    src={sidebarLogoSrc} 
                                    alt={settings?.school_name || 'Sekolah Binekas'} 
                                    className="logo-image"
                                    onError={(e) => {
                                        const img = e.currentTarget;
                                        if (!img.dataset.fallbackApplied && img.getAttribute('src') !== '/logo-binekas.svg') {
                                            img.dataset.fallbackApplied = '1';
                                            img.src = '/logo-binekas.svg';
                                            return;
                                        }
                                        img.style.display = 'none';
                                        if (img.nextElementSibling) {
                                            img.nextElementSibling.style.display = 'block';
                                        }
                                    }}
                                />
                                <div className="logo-fallback" style={{display: 'none'}}>
                                    <i className="fas fa-graduation-cap"></i>
                                </div>
                            </>
                        )}
                    </div>
                    {(!isSidebarCollapsed || isMobile) && (
                        <p className="sidebar-brand-title truncate">
                            {settings?.school_name || 'Sekolah Binekas'}
                        </p>
                    )}
                    {/* Mobile close button inside drawer */}
                    {isMobile && isSidebarOpen && (
                        <button
                            type="button"
                            className="sidebar-mobile-close-btn"
                            onClick={() => setSidebarOpen(false)}
                            aria-label="Tutup menu"
                            title="Tutup menu"
                        >
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <line x1="18" y1="6" x2="6" y2="18" />
                                <line x1="6" y1="6" x2="18" y2="18" />
                            </svg>
                        </button>
                    )}
                </div>

                <div className="sidebar-content">
                    <nav className="flex-grow" aria-label="Navigasi utama">
                        {groupedMenuSections.map((section, sIdx) => (
                            <div key={section.label || `sec-${sIdx}`} className={sIdx > 0 ? 'mt-4' : ''}>
                                {section.label && (
                                    <div className="sidebar-group-label">
                                        {section.label}
                                    </div>
                                )}
                                {section.items.map(item => (
                                    <button
                                        key={item.key}
                                        type="button"
                                        className={`app-nav-button ${activeMenuItem === item.key ? 'active' : ''}`}
                                        onClick={() => handleMenuClick(item.key)}
                                        title={item.name}
                                        aria-current={activeMenuItem === item.key ? 'page' : undefined}
                                    >
                                        <i className={item.icon} aria-hidden="true"></i>
                                        <span>{item.name}</span>
                                    </button>
                                ))}
                            </div>
                        ))}
                    </nav>
                </div>

                {isMobile && (
                    <button type="button" onClick={onLogout} className="logout-btn">
                        <i className="fas fa-sign-out-alt" aria-hidden="true"></i>
                        <span>Keluar</span>
                    </button>
                )}
            </div>

            {/* Main content area */}
            <div className={`main-content-area ${!isMobile && isSidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
                <AnnouncementBanner variant="dashboard" />
                <header className="dashboard-header">
                    <div className="flex items-center justify-between gap-3">
                        {/* Left: Integrated Sidebar Toggle + Active Module Title */}
                        <div className="flex items-center gap-3 min-w-0">
                            <button
                                id="sidebarToggleBtn"
                                type="button"
                                onClick={handleSidebarToggle}
                                className="sidebar-toggle-btn"
                                aria-label={isSidebarExpanded ? 'Ciutkan sidebar' : 'Buka sidebar'}
                                aria-expanded={isSidebarExpanded}
                                title={isSidebarExpanded ? 'Ciutkan sidebar' : 'Buka sidebar'}
                            >
                                {isMobile ? (
                                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                        <line x1="3" y1="6" x2="21" y2="6" />
                                        <line x1="3" y1="12" x2="21" y2="12" />
                                        <line x1="3" y1="18" x2="21" y2="18" />
                                    </svg>
                                ) : (
                                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                        <rect x="3" y="4" width="18" height="16" rx="2.5" />
                                        <line x1="9" y1="4" x2="9" y2="20" />
                                        {isSidebarCollapsed ? (
                                            <polyline points="13 9.5 16 12 13 14.5" />
                                        ) : (
                                            <polyline points="15 9.5 12 12 15 14.5" />
                                        )}
                                    </svg>
                                )}
                            </button>

                            <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                    <h1 className="text-base sm:text-lg font-bold text-slate-800 truncate m-0 leading-tight">
                                        {activeItemObj?.name || `Dasbor ${userRole.charAt(0).toUpperCase() + userRole.slice(1)}`}
                                    </h1>
                                    <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200/80 capitalize flex-shrink-0">
                                        {userRole}
                                    </span>
                                </div>
                                <p className="text-xs text-slate-500 truncate sm:hidden m-0 mt-0.5">
                                    {activeTASemester
                                        ? `${activeTASemester.tahun_ajaran} · Sem ${activeTASemester.semester}`
                                        : 'TA Belum Aktif'}
                                </p>
                            </div>
                        </div>

                        {/* Right: Active TA Pill + Compact User Chip + Logout */}
                        <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0">
                            <div className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-indigo-50 to-purple-50 text-indigo-700 border border-indigo-200/80 text-xs font-semibold">
                                <i className="fas fa-calendar-alt text-indigo-500" aria-hidden="true"></i>
                                {loadingTAS ? (
                                    <span>Memuat TA...</span>
                                ) : errorTAS ? (
                                    <span className="text-red-600">TA Error</span>
                                ) : (
                                    <span>
                                        {activeTASemester
                                            ? `${activeTASemester.tahun_ajaran} · ${activeTASemester.semester}`
                                            : 'TA Belum Aktif'}
                                    </span>
                                )}
                            </div>

                            <div className="hidden md:flex items-center gap-2.5 pl-1.5 pr-3 py-1 rounded-xl bg-slate-50 border border-slate-200/80">
                                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white font-bold text-sm shadow-sm">
                                    {username.charAt(0).toUpperCase()}
                                </div>
                                <div className="leading-tight">
                                    <p className="text-xs font-semibold text-slate-800 max-w-[130px] truncate m-0">{username}</p>
                                    <p className="text-[11px] text-slate-500 capitalize m-0">{userRole}</p>
                                </div>
                            </div>

                            <button
                                type="button"
                                onClick={onLogout}
                                className="inline-flex items-center gap-1.5 px-3 py-2 bg-red-50 text-red-600 hover:bg-red-100 rounded-xl transition-colors text-xs sm:text-sm font-semibold border border-red-200/80 cursor-pointer"
                                title="Keluar"
                                aria-label="Keluar"
                            >
                                <i className="fas fa-sign-out-alt" aria-hidden="true"></i>
                                <span className="hidden sm:inline">Keluar</span>
                            </button>
                        </div>
                    </div>
                </header>

                <div className="feature-container">
                    {renderContentComponent()}
                </div>
                
                {/* 🐛 Debug Indicator (untuk testing - bisa dihapus di production) */}
                {process.env.NODE_ENV === 'development' && (
                    <div 
                        style={{
                            position: 'fixed',
                            bottom: '1rem',
                            right: '1rem',
                            backgroundColor: 'rgba(0, 0, 0, 0.85)',
                            color: 'white',
                            padding: '0.75rem 1rem',
                            borderRadius: '0.5rem',
                            fontSize: '0.75rem',
                            fontFamily: 'monospace',
                            zIndex: 9999,
                            boxShadow: '0 4px 6px rgba(0, 0, 0, 0.1)',
                            lineHeight: '1.5'
                        }}
                    >
                        <div>🖥️ Width: {typeof window !== 'undefined' ? window.innerWidth : 0}px</div>
                        <div>📱 Mobile: {isMobile ? 'Yes' : 'No'}</div>
                        <div>📂 Sidebar: {isSidebarOpen ? 'Open' : 'Closed'}</div>
                        <div>↔️ Collapsed: {isSidebarCollapsed ? 'Yes' : 'No'}</div>
                    </div>
                )}
            </div>
            
            {/* Announcement Popup */}
            <AnnouncementPopup />
        </div>
    );
}

export default DashboardPage;