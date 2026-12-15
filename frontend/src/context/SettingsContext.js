// frontend/src/context/SettingsContext.js
import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { getPublicSettings } from '../api/settings';

export const getSettingImageUrl = (imagePath) => {
    if (!imagePath) return '';
    const apiUrl = process.env.REACT_APP_API_BASE_URL || 'http://localhost:5000';
    return imagePath.startsWith('/uploads/') ? `${apiUrl}${imagePath}` : imagePath;
};

const SettingsContext = createContext();

const DEFAULT_SETTINGS = {
    school_name: 'Sekolah Binekas',
    school_logo: '/logo-binekas.png',
    favicon: '/logo-binekas.ico',
    login_background: '/bglogin.jpg',
    login_tagline: 'Membangun Generasi Cerdas dan Berkarakter',
    login_subtitle: 'Sistem Informasi Akademik',
    primary_color: '#4F46E5',
    announcement_text: null,
    announcement_enabled: false,
    maintenance_mode: false,
    maintenance_message: 'Sistem sedang dalam maintenance. Silakan coba lagi nanti.'
};

const PUBLIC_SETTINGS_CACHE_KEY = 'sinfomik_public_settings_v1';

const readCachedPublicSettings = () => {
    if (typeof window === 'undefined') return null;
    try {
        const raw = window.localStorage.getItem(PUBLIC_SETTINGS_CACHE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
    } catch (e) {
        return null;
    }
};

const writeCachedPublicSettings = (data) => {
    if (typeof window === 'undefined' || !data || typeof data !== 'object') return;
    try {
        window.localStorage.setItem(PUBLIC_SETTINGS_CACHE_KEY, JSON.stringify(data));
    } catch (e) {
        // Ignore storage quota or private-mode failures
    }
};

export const useSettings = () => {
    const context = useContext(SettingsContext);
    if (!context) {
        throw new Error('useSettings must be used within a SettingsProvider');
    }
    return context;
};

export const SettingsProvider = ({ children }) => {
    const [settings, setSettings] = useState(() => {
        const cached = readCachedPublicSettings();
        return cached ? { ...DEFAULT_SETTINGS, ...cached } : DEFAULT_SETTINGS;
    });
    const [loading, setLoading] = useState(() => !readCachedPublicSettings());
    const [error, setError] = useState(null);

    // Apply theme (CSS variables)
    const applyTheme = useCallback((settingsData) => {
        const primaryColor = settingsData.primary_color || '#4F46E5';
        
        // Calculate lighter and darker shades
        const primaryLight = adjustColor(primaryColor, 40);
        const primaryDark = adjustColor(primaryColor, -30);
        
        // Set CSS variables
        document.documentElement.style.setProperty('--color-primary', primaryColor);
        document.documentElement.style.setProperty('--color-primary-light', primaryLight);
        document.documentElement.style.setProperty('--color-primary-dark', primaryDark);
        
        // Update meta theme-color
        const metaThemeColor = document.querySelector('meta[name="theme-color"]');
        if (metaThemeColor) {
            metaThemeColor.setAttribute('content', primaryColor);
        }
    }, []);

    // Helper function to adjust color brightness
    const adjustColor = (color, amount) => {
        // Remove # if present
        const hex = color.replace('#', '');
        
        // Parse RGB
        const r = Math.max(0, Math.min(255, parseInt(hex.substring(0, 2), 16) + amount));
        const g = Math.max(0, Math.min(255, parseInt(hex.substring(2, 4), 16) + amount));
        const b = Math.max(0, Math.min(255, parseInt(hex.substring(4, 6), 16) + amount));
        
        // Convert back to hex
        return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
    };

    // Update favicon dynamically
    const updateFavicon = useCallback((faviconPath) => {
        const link = document.querySelector("link[rel~='icon']");
        if (link && faviconPath) {
            link.href = getSettingImageUrl(faviconPath);
        }
    }, []);

    // Update page title dynamically
    const updateTitle = useCallback((schoolName) => {
        document.title = `Sinfomik ${schoolName || 'Binekas'}`;
    }, []);

    // Fetch settings from API
    const fetchSettings = useCallback(async ({ silent = false } = {}) => {
        try {
            if (!silent) {
                setLoading(true);
            }
            const response = await getPublicSettings();
            
            if (response.success && response.data) {
                const merged = { ...DEFAULT_SETTINGS, ...response.data };
                setSettings(merged);
                writeCachedPublicSettings(merged);
                applyTheme(merged);
                updateFavicon(merged.favicon);
                updateTitle(merged.school_name);
            }
        } catch (err) {
            console.error('Failed to fetch settings:', err);
            setError(err.message);
            if (!readCachedPublicSettings()) {
                applyTheme(DEFAULT_SETTINGS);
            }
        } finally {
            setLoading(false);
        }
    }, [applyTheme, updateFavicon, updateTitle]);

    // Refresh settings silently so UI doesn't flash a skeleton
    const refreshSettings = useCallback(() => {
        return fetchSettings({ silent: true });
    }, [fetchSettings]);

    // Apply cached settings immediately and sync fresh settings on mount
    useEffect(() => {
        const cached = readCachedPublicSettings();
        if (cached) {
            const mergedCached = { ...DEFAULT_SETTINGS, ...cached };
            applyTheme(mergedCached);
            updateFavicon(mergedCached.favicon);
            updateTitle(mergedCached.school_name);
        }
        fetchSettings({ silent: Boolean(cached) });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []); // Empty dependency array - only run once on mount

    const value = {
        settings,
        loading,
        error,
        refreshSettings
    };

    return (
        <SettingsContext.Provider value={value}>
            {children}
        </SettingsContext.Provider>
    );
};
