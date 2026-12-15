// frontend/src/utils/announcementUtils.js

export const ANNOUNCEMENT_DISMISSED_KEY = 'sinfomik_announcement_dismissed_v1';
export const LEGACY_ANNOUNCEMENT_SEEN_KEY = 'last_announcement_seen';

const URL_PATTERN = /(https?:\/\/[^\s<>"]+)/gi;

function safeGetStorage(type) {
    if (typeof window === 'undefined') return null;
    try {
        return type === 'local' ? window.localStorage : window.sessionStorage;
    } catch (e) {
        return null;
    }
}

/**
 * Determine whether public settings currently have an active non-empty announcement.
 */
export function hasActiveAnnouncement(settings) {
    return Boolean(
        settings &&
        settings.announcement_enabled &&
        typeof settings.announcement_text === 'string' &&
        settings.announcement_text.trim().length > 0
    );
}

/**
 * Split announcement text into plain-text and clickable-URL tokens while stripping
 * trailing sentence punctuation (e.g. '.', ',', '!', ')', ']') from extracted URLs.
 */
export function tokenizeAnnouncementText(text) {
    if (typeof text !== 'string' || !text) {
        return [];
    }

    const tokens = [];
    let lastIndex = 0;
    const regex = new RegExp(URL_PATTERN.source, 'gi');
    let match;

    const pushText = (value) => {
        if (!value) return;
        if (tokens.length > 0 && tokens[tokens.length - 1].type === 'text') {
            tokens[tokens.length - 1].value += value;
        } else {
            tokens.push({ type: 'text', value });
        }
    };

    while ((match = regex.exec(text)) !== null) {
        const matchStart = match.index;
        if (matchStart > lastIndex) {
            pushText(text.slice(lastIndex, matchStart));
        }

        let url = match[0];
        let trailing = '';

        while (url.length > 0) {
            const lastChar = url[url.length - 1];
            if (/[.,!?;:'"]/.test(lastChar)) {
                trailing = lastChar + trailing;
                url = url.slice(0, -1);
                continue;
            }
            if (lastChar === ')') {
                const openCount = (url.match(/\(/g) || []).length;
                const closeCount = (url.match(/\)/g) || []).length;
                if (closeCount > openCount) {
                    trailing = lastChar + trailing;
                    url = url.slice(0, -1);
                    continue;
                }
            }
            if (lastChar === ']') {
                const openCount = (url.match(/\[/g) || []).length;
                const closeCount = (url.match(/\]/g) || []).length;
                if (closeCount > openCount) {
                    trailing = lastChar + trailing;
                    url = url.slice(0, -1);
                    continue;
                }
            }
            break;
        }

        if (url) {
            tokens.push({ type: 'link', value: url, href: url });
        }
        if (trailing) {
            pushText(trailing);
        }

        lastIndex = regex.lastIndex;
    }

    if (lastIndex < text.length) {
        pushText(text.slice(lastIndex));
    }

    return tokens;
}

export function isAnnouncementDismissedInSession(text, storage = safeGetStorage('session')) {
    if (!storage || typeof text !== 'string') return false;
    const normalized = text.trim();
    if (!normalized) return false;
    try {
        return storage.getItem(ANNOUNCEMENT_DISMISSED_KEY) === normalized;
    } catch (e) {
        return false;
    }
}

export function dismissAnnouncementInSession(text, storage = safeGetStorage('session')) {
    if (!storage || typeof text !== 'string') return;
    const normalized = text.trim();
    if (!normalized) return;
    try {
        storage.setItem(ANNOUNCEMENT_DISMISSED_KEY, normalized);
    } catch (e) {
        // Ignore storage quota or private browsing errors
    }
}

export function clearDismissedAnnouncement(
    sessionStore = safeGetStorage('session'),
    localStore = safeGetStorage('local')
) {
    try {
        if (sessionStore) {
            sessionStore.removeItem(ANNOUNCEMENT_DISMISSED_KEY);
        }
    } catch (e) {
        // Ignore storage errors
    }
    try {
        if (localStore) {
            localStore.removeItem(LEGACY_ANNOUNCEMENT_SEEN_KEY);
        }
    } catch (e) {
        // Ignore storage errors
    }
}
