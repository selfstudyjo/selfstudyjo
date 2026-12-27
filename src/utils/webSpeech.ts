/**
 * The browser's own speech recogniser, or null where it cannot work.
 *
 * Electron (the desktop app) has the constructor and no recogniser behind it: every session
 * starts, hears nothing and ends with 'network'. There the recording goes to Whisper instead.
 */
export function browserRecognizer(win: any = typeof window === 'undefined' ? null : window): any {
    if (!win || /Electron/i.test(String(win.navigator?.userAgent || ''))) return null;
    return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}
