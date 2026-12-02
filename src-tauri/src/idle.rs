/// Returns the number of whole seconds since the last keyboard or mouse input.
#[cfg(target_os = "windows")]
pub fn system_idle_seconds() -> u32 {
    #[repr(C)]
    struct LastInputInfo {
        cb_size: u32,
        dw_time: u32,
    }

    #[link(name = "user32")]
    unsafe extern "system" {
        fn GetLastInputInfo(plii: *mut LastInputInfo) -> i32;
    }

    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn GetTickCount() -> u32;
    }

    let mut info = LastInputInfo {
        cb_size: std::mem::size_of::<LastInputInfo>() as u32,
        dw_time: 0,
    };

    // SAFETY: `info` is stack-allocated with `cb_size` set to the exact struct size.
    let ok = unsafe { GetLastInputInfo(&mut info) };
    if ok == 0 {
        return 0;
    }

    // SAFETY: `GetTickCount` takes no pointers and returns system uptime ms (u32).
    let now_ticks = unsafe { GetTickCount() };
    now_ticks.wrapping_sub(info.dw_time) / 1000
}

#[cfg(not(target_os = "windows"))]
pub fn system_idle_seconds() -> u32 {
    0
}
