/// <reference types="chrome" />

export type PageAccessResult =
  | { ok: true; tabId: number }
  | { ok: false; reason: 'no-tab' | 'restricted' | 'permission-denied' | 'injection-failed'; message: string };

export const isExtension = typeof chrome !== 'undefined' && !!chrome.runtime?.id;

export async function activeTab(): Promise<chrome.tabs.Tab | undefined> {
  if (!isExtension) return undefined;
  // Use the last focused normal browser window, so DevToolkit opened in its own window
  // still works on the website tab instead of on itself.
  try {
    const win = await chrome.windows.getLastFocused({ windowTypes: ['normal'] });
    if (win?.id !== undefined) {
      const [tab] = await chrome.tabs.query({ active: true, windowId: win.id });
      if (tab) return tab;
    }
  } catch {}
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  return tab;
}

export async function getPageAccess(tab?: chrome.tabs.Tab): Promise<PageAccessResult> {
  const current = tab || await activeTab();
  if (!current?.id || !current.url) {
    return { ok: false, reason: 'no-tab', message: 'No active browser tab was found. Open a website and try again.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(current.url);
  } catch {
    return { ok: false, reason: 'restricted', message: 'This tab does not have a supported website address. Open a normal http:// or https:// website.' };
  }

  if (!['http:', 'https:'].includes(parsed.protocol)) {
    const restricted = parsed.protocol === 'chrome:' || parsed.protocol === 'edge:' || parsed.protocol === 'about:'
      ? 'Chrome and browser internal pages cannot be inspected. Open a regular website (for example, https://example.com).'
      : parsed.protocol === 'chrome-extension:'
        ? 'Extensions cannot inject into another extension page. Open a regular website instead.'
        : 'This page type does not allow extension inspection. Open a regular http:// or https:// website.';
    return { ok: false, reason: 'restricted', message: restricted };
  }

  const originPattern = `${parsed.origin}/*`;
  const granted = await chrome.permissions.contains({ origins: [originPattern] });
  if (!granted) {
    const approved = await chrome.permissions.request({ origins: [originPattern] });
    if (!approved) {
      return { ok: false, reason: 'permission-denied', message: `Site access was not granted for ${parsed.origin}. Allow access and try again.` };
    }
  }

  try {
    // Preserve the current content-script instance (and its undo/redo stacks).
    try {
      await chrome.tabs.sendMessage(current.id, { type: 'DEVTOOLKIT_PING' });
      return { ok: true, tabId: current.id };
    } catch {
      await chrome.scripting.executeScript({ target: { tabId: current.id }, files: ['content.js'] });
      await chrome.tabs.sendMessage(current.id, { type: 'DEVTOOLKIT_PING' });
      return { ok: true, tabId: current.id };
    }
  } catch (error) {
    return {
      ok: false,
      reason: 'injection-failed',
      message: `Could not start DevToolkit on this page. Reload the website and try again. ${String(error)}`
    };
  }
}

export async function sendToPage<T = unknown>(message: unknown): Promise<T> {
  const access = await getPageAccess();
  if (!access.ok) throw new Error(access.message);
  return chrome.tabs.sendMessage(access.tabId, message) as Promise<T>;
}

/** Opens DevToolkit in a separate window on the given tool page. */
export async function openInWindow(page: string) {
  const url = chrome.runtime.getURL(`index.html?tool=${encodeURIComponent(page)}&window=1`);
  await chrome.windows.create({ url, type: 'popup', width: 1280, height: 860, focused: true });
}

/** Opens DevToolkit as a normal browser tab on the given tool page. */
export async function openInTab(page: string) {
  const url = chrome.runtime.getURL(`index.html?tool=${encodeURIComponent(page)}&window=1`);
  await chrome.tabs.create({ url, active: true });
}

export type DockPosition = 'left' | 'right' | 'bottom' | 'float';
/** Shows DevToolkit inside the current website, docked to one edge of the page. */
export async function dockInPage(position: DockPosition, page: string) {
  const access = await getPageAccess();
  if (!access.ok) throw new Error(access.message);
  const url = chrome.runtime.getURL(`index.html?tool=${encodeURIComponent(page)}&dock=${position}`);
  await chrome.tabs.sendMessage(access.tabId, { type: 'DEVTOOLKIT_DOCK', position, url });
}
