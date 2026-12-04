import { getVersion } from "@tauri-apps/api/app";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { relaunch } from "@tauri-apps/plugin-process";
import { check, type DownloadEvent, type Update } from "@tauri-apps/plugin-updater";
import type { AvailableUpdateInfo, UpdateDownloadProgress } from "../types";
import { isTauriRuntime } from "./bridge";

export const FALLBACK_APP_VERSION = "0.3.0";

export interface UpdateCheckResult {
  available: boolean;
  info: AvailableUpdateInfo | null;
  error?: string;
}

let pendingUpdate: Update | null = null;

async function releasePendingUpdate(): Promise<void> {
  if (!pendingUpdate) return;
  const current = pendingUpdate;
  pendingUpdate = null;
  try {
    await current.close();
  } catch {
    // Ignore close errors if the backend already released the resource.
  }
}

/**
 * Returns the running application version from Tauri metadata, or "0.3.0" in browser preview.
 */
export async function getAppVersion(): Promise<string> {
  if (!isTauriRuntime()) {
    return FALLBACK_APP_VERSION;
  }
  try {
    return await getVersion();
  } catch {
    return FALLBACK_APP_VERSION;
  }
}

/**
 * Subscribes to the tray-triggered "check-for-updates" event when running inside Tauri.
 */
export async function subscribeCheckForUpdates(
  onTrigger: () => void,
): Promise<UnlistenFn> {
  if (!isTauriRuntime()) {
    return () => {};
  }
  return listen("check-for-updates", () => {
    onTrigger();
  });
}

/**
 * Checks for an available app update. In silent mode, network/check failures are swallowed.
 */
export async function checkForAppUpdate(options?: {
  silent?: boolean;
}): Promise<UpdateCheckResult> {
  const silent = options?.silent ?? false;

  if (!isTauriRuntime()) {
    return { available: false, info: null };
  }

  try {
    await releasePendingUpdate();
    const update = await check();

    if (!update) {
      return { available: false, info: null };
    }

    pendingUpdate = update;
    return {
      available: true,
      info: {
        version: update.version,
        currentVersion: update.currentVersion,
        body: update.body ?? null,
        date: update.date ?? null,
      },
    };
  } catch (err) {
    if (silent) {
      return { available: false, info: null };
    }
    const message =
      err instanceof Error && err.message.trim()
        ? err.message
        : "Could not reach update server";
    return { available: false, info: null, error: message };
  }
}

/**
 * Downloads and installs the pending update, reporting progress and relaunching when ready.
 */
export async function installPendingUpdate(
  onProgress?: (progress: UpdateDownloadProgress) => void,
  onPhase?: (phase: "downloading" | "installing") => void,
): Promise<void> {
  if (!isTauriRuntime() || !pendingUpdate) {
    return;
  }

  let contentLength: number | null = null;
  let downloadedBytes = 0;

  onPhase?.("downloading");
  const update = pendingUpdate;

  await update.downloadAndInstall((event: DownloadEvent) => {
    if (event.event === "Started") {
      contentLength = event.data.contentLength ?? null;
      downloadedBytes = 0;
      onProgress?.({
        downloadedBytes,
        contentLength,
        percent: contentLength && contentLength > 0 ? 0 : null,
      });
      return;
    }

    if (event.event === "Progress") {
      downloadedBytes += event.data.chunkLength;
      const percent =
        contentLength && contentLength > 0
          ? Math.min(100, Math.round((downloadedBytes / contentLength) * 100))
          : null;
      onProgress?.({ downloadedBytes, contentLength, percent });
      return;
    }

    if (event.event === "Finished") {
      onPhase?.("installing");
      onProgress?.({ downloadedBytes, contentLength, percent: 100 });
    }
  });

  pendingUpdate = null;
  await relaunch();
}

/**
 * Releases any pending update resource when the user dismisses the update banner.
 */
export async function dismissPendingUpdate(): Promise<void> {
  await releasePendingUpdate();
}
