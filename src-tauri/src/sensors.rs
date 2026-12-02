//! Windows user notification state sensors for fullscreen and presentation detection.

#[cfg(test)]
const QUNS_NOT_PRESENT: i32 = 1;
#[cfg(any(target_os = "windows", test))]
const QUNS_BUSY: i32 = 2;
#[cfg(any(target_os = "windows", test))]
const QUNS_RUNNING_D3D_FULL_SCREEN: i32 = 3;
#[cfg(any(target_os = "windows", test))]
const QUNS_PRESENTATION_MODE: i32 = 4;
#[cfg(test)]
const QUNS_ACCEPTS_NOTIFICATIONS: i32 = 5;
#[cfg(test)]
const QUNS_QUIET_TIME: i32 = 6;
#[cfg(test)]
const QUNS_APP: i32 = 7;

/// Maps a Win32 `QUERY_USER_NOTIFICATION_STATE` value to whether the user
/// is considered to be in a fullscreen app, exclusive D3D game, or presentation.
#[cfg(any(target_os = "windows", test))]
fn is_fullscreen_or_presenting_state(state: i32) -> bool {
    matches!(
        state,
        QUNS_BUSY | QUNS_RUNNING_D3D_FULL_SCREEN | QUNS_PRESENTATION_MODE
    )
}

/// Evaluates the raw `SHQueryUserNotificationState` return code (`HRESULT`) and
/// output state, returning `false` on any failing `HRESULT` (`hr < 0`).
#[cfg(any(target_os = "windows", test))]
fn is_fullscreen_from_query_result(hr: i32, state: i32) -> bool {
    if hr < 0 {
        return false;
    }
    is_fullscreen_or_presenting_state(state)
}

/// Returns `true` when Windows reports the user is in a busy fullscreen state,
/// running a Direct3D fullscreen application, or in presentation mode.
///
/// Uses Win32 `SHQueryUserNotificationState` (`shell32.dll`) and returns
/// `false` if the API call fails.
#[cfg(target_os = "windows")]
pub fn is_fullscreen_or_presenting() -> bool {
    #[link(name = "shell32")]
    unsafe extern "system" {
        fn SHQueryUserNotificationState(pquns: *mut i32) -> i32;
    }

    let mut state: i32 = 0;

    // SAFETY: `state` is a valid, aligned stack-allocated `i32` out-pointer
    // for `SHQueryUserNotificationState`.
    let hr = unsafe { SHQueryUserNotificationState(&mut state) };
    is_fullscreen_from_query_result(hr, state)
}

/// Returns `false` on non-Windows targets where Win32 notification state
/// querying is unavailable.
#[cfg(not(target_os = "windows"))]
pub fn is_fullscreen_or_presenting() -> bool {
    false
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn busy_d3d_and_presentation_states_return_true() {
        assert!(is_fullscreen_or_presenting_state(QUNS_BUSY));
        assert!(is_fullscreen_or_presenting_state(QUNS_RUNNING_D3D_FULL_SCREEN));
        assert!(is_fullscreen_or_presenting_state(QUNS_PRESENTATION_MODE));
    }

    #[test]
    fn non_fullscreen_states_return_false() {
        assert!(!is_fullscreen_or_presenting_state(QUNS_NOT_PRESENT));
        assert!(!is_fullscreen_or_presenting_state(QUNS_ACCEPTS_NOTIFICATIONS));
        assert!(!is_fullscreen_or_presenting_state(QUNS_QUIET_TIME));
        assert!(!is_fullscreen_or_presenting_state(QUNS_APP));
    }

    #[test]
    fn unknown_or_uninitialized_states_return_false() {
        assert!(!is_fullscreen_or_presenting_state(0));
        assert!(!is_fullscreen_or_presenting_state(-1));
        assert!(!is_fullscreen_or_presenting_state(8));
        assert!(!is_fullscreen_or_presenting_state(99));
    }

    #[test]
    fn query_result_respects_hresult_success_and_failure() {
        const S_OK: i32 = 0;
        const S_FALSE: i32 = 1;
        const E_FAIL: i32 = -2147467259; // 0x80004005u32 as i32
        const E_INVALIDARG: i32 = -2147024809; // 0x80070057u32 as i32

        assert!(is_fullscreen_from_query_result(S_OK, QUNS_BUSY));
        assert!(is_fullscreen_from_query_result(S_OK, QUNS_RUNNING_D3D_FULL_SCREEN));
        assert!(is_fullscreen_from_query_result(S_FALSE, QUNS_PRESENTATION_MODE));
        assert!(!is_fullscreen_from_query_result(S_OK, QUNS_ACCEPTS_NOTIFICATIONS));

        assert!(!is_fullscreen_from_query_result(E_FAIL, QUNS_BUSY));
        assert!(!is_fullscreen_from_query_result(E_INVALIDARG, QUNS_PRESENTATION_MODE));
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn live_windows_query_does_not_panic() {
        let _ = is_fullscreen_or_presenting();
    }
}
