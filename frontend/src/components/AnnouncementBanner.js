// frontend/src/components/AnnouncementBanner.js
import React from 'react';
import { useSettings } from '../context/SettingsContext';
import { hasActiveAnnouncement, tokenizeAnnouncementText } from '../utils/announcementUtils';

function AnnouncementBanner({ variant = 'login' }) {
    const { settings } = useSettings();

    if (!hasActiveAnnouncement(settings)) {
        return null;
    }

    const tokens = tokenizeAnnouncementText(settings.announcement_text);
    const wrapperClass = variant === 'dashboard'
        ? 'mb-4 rounded-xl border border-amber-300 bg-gradient-to-r from-amber-50 via-yellow-50 to-indigo-50 px-4 py-3.5 shadow-sm'
        : 'mb-6 rounded-2xl border-2 border-amber-300 bg-white/95 backdrop-blur-md px-5 py-4 shadow-lg';

    return (
        <div role="status" className={wrapperClass}>
            <div className="flex items-start gap-3">
                <div
                    className="flex-shrink-0 w-9 h-9 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center mt-0.5"
                    aria-hidden="true"
                >
                    <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M3 11l18-5v12L3 14v-3z" />
                        <path d="M11.6 16.8a3 3 0 1 1-5.8-1.6" />
                    </svg>
                </div>
                <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold uppercase tracking-wide bg-amber-100 text-amber-800 border border-amber-200">
                            Pengumuman Penting
                        </span>
                    </div>
                    <p className="text-sm sm:text-[15px] text-gray-800 leading-relaxed whitespace-pre-wrap break-words m-0">
                        {tokens.map((token, idx) =>
                            token.type === 'link' ? (
                                <a
                                    key={idx}
                                    href={token.href}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="underline font-semibold break-all text-indigo-700 hover:text-indigo-900"
                                >
                                    {token.value}
                                </a>
                            ) : (
                                <React.Fragment key={idx}>{token.value}</React.Fragment>
                            )
                        )}
                    </p>
                </div>
            </div>
        </div>
    );
}

export default AnnouncementBanner;
