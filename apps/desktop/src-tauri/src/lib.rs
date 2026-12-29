mod local_server;

/// JSON shape of `local_server()` (K-PLT-170).
#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct LocalServerReply {
    url: Option<String>,
    setup_secret: Option<String>,
    local_pair_secret: Option<String>,
}

/// The Kilo Serveur of this computer, read from its data folder at each call. All null when there
/// is none. The reply holds secrets: never log it, never store it in the web view.
#[tauri::command]
fn local_server() -> LocalServerReply {
    let found = local_server::data_dir(std::env::consts::OS, |name| std::env::var_os(name))
        .map(|dir| local_server::read(&dir))
        .unwrap_or_default();
    LocalServerReply {
        url: found.url,
        setup_secret: found.setup_secret,
        local_pair_secret: found.local_pair_secret,
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![local_server])
        .run(tauri::generate_context!())
        .expect("error while running Kilo");
}
