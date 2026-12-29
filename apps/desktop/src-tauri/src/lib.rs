mod local_server;
mod mdns;
mod update;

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

/// JSON shape of `DiscoveredServer` of `@kilo/core` (K-PLT-171).
#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct DiscoveredServerReply {
    instance: String,
    store_name: String,
    version: String,
    port: u16,
    addresses: Vec<String>,
}

/// The Kilo servers announced on the store network. Takes `timeoutMs` (clamped to 200-5000), on a
/// blocking thread so that the UI stays responsive.
#[tauri::command]
async fn discover_servers(timeout_ms: f64) -> Vec<DiscoveredServerReply> {
    tauri::async_runtime::spawn_blocking(move || mdns::discover(timeout_ms))
        .await
        .unwrap_or_default()
        .into_iter()
        .map(|s| DiscoveredServerReply {
            instance: s.instance,
            store_name: s.store_name,
            version: s.version,
            port: s.port,
            addresses: s.addresses,
        })
        .collect()
}

/// Installs a newer release (K-PLT-175). Returns only by failing, with a French message: on success
/// the installer runs on its own and the app quits.
#[tauri::command]
async fn install_update(app: tauri::AppHandle, url: String, sha256: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || update::install(&url, &sha256))
        .await
        .unwrap_or_else(|_| Err(update::ERR_START.to_string()))?;
    app.exit(0);
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            local_server,
            discover_servers,
            install_update
        ])
        .run(tauri::generate_context!())
        .expect("error while running Kilo");
}
