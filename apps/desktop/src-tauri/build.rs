fn main() {
    // Declaring the app commands puts them under the ACL: only the capabilities that list
    // `allow-<command>` can call them. A new command must be added here too.
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(
        tauri_build::AppManifest::new().commands(&[
            "local_server",
            "discover_servers",
            "install_update",
        ]),
    ))
    .expect("failed to run tauri-build");
}
