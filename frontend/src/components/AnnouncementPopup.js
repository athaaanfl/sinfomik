// frontend/src/components/AnnouncementPopup.js
import React, { useState, useEffect } from 'react';
import { useSettings } from '../context/SettingsContext';
import {
    hasActiveAnnouncement,
    tokenizeAnnouncementText,
    isAnnouncementDismissedInSession,
    dismissAnnouncementInSession,
    clearDismissedAnnouncement
} from '../utils/announcementUtils';

function AnnouncementPopup() {
    const { settings } = useSettings();
    const [isVisible, setIsVisible] = useState(false);

    useEffect(() => {
        if (!hasActiveAnnouncement(settings)) {
            clearDismissedAnnouncement();
            setIsVisible(false);
            return;
        }

        if (!isAnnouncementDismissedInSession(settings.announcement_text)) {
            const timer = setTimeout(() => {
                setIsVisible(true);
            }, 350);

            return () => clearTimeout(timer);
        }

        setIsVisible(false);
    }, [settings]);

    const handleClose = () => {
        setIsVisible(false);
        dismissAnnouncementInSession(settings.announcement_text);
    };

    if (!isVisible || !hasActiveAnnouncement(settings)) {
        return null;
    }

    const tokens = tokenizeAnnouncementText(settings.announcement_text);

    return (
        <>
            <div className="announcement-overlay" onClick={handleClose}></div>
            <div className="announcement-popup animate-slide-in" role="dialog" aria-modal="true" aria-labelledby="announcement-popup-title">
                <div className="announcement-header">
                    <div className="announcement-icon" aria-hidden="true">
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M3 11l18-5v12L3 14v-3z" />
                            <path d="M11.6 16.8a3 3 0 1 1-5.8-1.6" />
                        </svg>
                    </div>
                    <h3 id="announcement-popup-title">Pengumuman Penting</h3>
                    <button type="button" className="close-btn" onClick={handleClose} aria-label="Tutup pengumuman">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                            <line x1="18" y1="6" x2="6" y2="18" />
                            <line x1="6" y1="6" x2="18" y2="18" />
                        </svg>
                    </button>
                </div>
                <div className="announcement-body">
                    <p>
                        {tokens.map((token, idx) =>
                            token.type === 'link' ? (
                                <a
                                    key={idx}
                                    href={token.href}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="announcement-link"
                                >
                                    {token.value}
                                </a>
                            ) : (
                                <React.Fragment key={idx}>{token.value}</React.Fragment>
                            )
                        )}
                    </p>
                </div>
                <div className="announcement-footer">
                    <button type="button" className="btn-understood" onClick={handleClose}>
                        Mengerti
                    </button>
                </div>
            </div>

            <style>{`
                .announcement-overlay {
                    position: fixed;
                    top: 0;
                    left: 0;
                    right: 0;
                    bottom: 0;
                    background: rgba(0, 0, 0, 0.5);
                    backdrop-filter: blur(4px);
                    z-index: 9998;
                    animation: announcementFadeIn 0.3s ease-out;
                }

                .announcement-popup {
                    position: fixed;
                    top: 50%;
                    left: 50%;
                    transform: translate(-50%, -50%);
                    background: white;
                    border-radius: 12px;
                    box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
                    z-index: 9999;
                    width: 90%;
                    max-width: 520px;
                    max-height: 80vh;
                    overflow: hidden;
                    display: flex;
                    flex-direction: column;
                }

                .animate-slide-in {
                    animation: announcementSlideIn 0.35s cubic-bezier(0.16, 1, 0.3, 1);
                }

                @keyframes announcementFadeIn {
                    from { opacity: 0; }
                    to { opacity: 1; }
                }

                @keyframes announcementSlideIn {
                    from {
                        transform: translate(-50%, -60%);
                        opacity: 0;
                    }
                    to {
                        transform: translate(-50%, -50%);
                        opacity: 1;
                    }
                }

                .announcement-header {
                    display: flex;
                    align-items: center;
                    gap: 12px;
                    padding: 20px;
                    background: linear-gradient(135deg, #4f46e5 0%, #6366f1 100%);
                    color: white;
                    position: relative;
                }

                .announcement-icon {
                    display: flex;
                    align-items: center;
                    justify-content: center;
                }

                .announcement-header h3 {
                    flex: 1;
                    margin: 0;
                    font-size: 18px;
                    font-weight: 600;
                }

                .close-btn {
                    background: rgba(255, 255, 255, 0.2);
                    border: none;
                    width: 32px;
                    height: 32px;
                    border-radius: 50%;
                    color: white;
                    cursor: pointer;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    transition: background 0.2s;
                }

                .close-btn:hover {
                    background: rgba(255, 255, 255, 0.3);
                }

                .announcement-body {
                    padding: 24px;
                    overflow-y: auto;
                    flex: 1;
                }

                .announcement-body p {
                    margin: 0;
                    line-height: 1.6;
                    color: #374151;
                    font-size: 15px;
                    white-space: pre-wrap;
                    word-break: break-word;
                }

                .announcement-link {
                    color: #4f46e5;
                    font-weight: 600;
                    text-decoration: underline;
                    word-break: break-all;
                }

                .announcement-link:hover {
                    color: #3730a3;
                }

                .announcement-footer {
                    padding: 16px 20px;
                    border-top: 1px solid #e5e7eb;
                    display: flex;
                    justify-content: flex-end;
                }

                .btn-understood {
                    background: #4f46e5;
                    color: white;
                    border: none;
                    padding: 10px 24px;
                    border-radius: 8px;
                    font-size: 14px;
                    font-weight: 500;
                    cursor: pointer;
                    display: flex;
                    align-items: center;
                    gap: 8px;
                    transition: background 0.2s;
                }

                .btn-understood:hover {
                    background: #4338ca;
                }

                @media (max-width: 640px) {
                    .announcement-popup {
                        width: 95%;
                        max-height: 85vh;
                    }

                    .announcement-header {
                        padding: 16px;
                    }

                    .announcement-header h3 {
                        font-size: 16px;
                    }

                    .announcement-body {
                        padding: 20px;
                    }

                    .announcement-body p {
                        font-size: 14px;
                    }
                }
            `}</style>
        </>
    );
}

export default AnnouncementPopup;
