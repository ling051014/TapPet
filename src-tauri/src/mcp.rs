use crate::cats::{
    all_cats, cat_exists, cat_schema_guide, cats_path, delete_custom_cat, sanitize_cat_id,
    upsert_custom_cat, CatSkinConfig,
};
use crate::config::{load_settings, save_settings, set_windows_autostart};
use serde_json::{json, Value};
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;

const SERVER_NAME: &str = "tappet";
const SERVER_VERSION: &str = env!("CARGO_PKG_VERSION");

fn tool_definitions() -> Value {
    json!([
        {
            "name": "list_cats",
            "description": "List all available TapPet desktop pet skins (built-in and custom cats) and show which cat is currently active on screen.",
            "inputSchema": {
                "type": "object",
                "properties": {},
                "additionalProperties": false
            }
        },
        {
            "name": "get_cat_schema",
            "description": "Get the full CatSkinConfig JSON schema, pattern options (solid, bicolor, tuxedo, tabby, calico, siamese), spot coordinate guide, and ready-to-use breed examples before creating or editing a custom cat.",
            "inputSchema": {
                "type": "object",
                "properties": {},
                "additionalProperties": false
            }
        },
        {
            "name": "upsert_cat",
            "description": "Create a new custom cat or update an existing cat's fur colors, coat pattern, ears, eyes, tail, whiskers, keyboard highlight color, and unique pet spots/birthmarks. Changes hot-reload immediately on the running desktop pet!",
            "inputSchema": {
                "type": "object",
                "required": ["cat"],
                "properties": {
                    "cat": {
                        "type": "object",
                        "required": ["id", "name", "furColor"],
                        "properties": {
                            "id": { "type": "string", "description": "Unique lowercase slug ID, e.g. 'orange-tabby', 'my-calico', 'my-ragdoll'" },
                            "name": { "type": "string", "description": "Display name shown in menu, e.g. '大橘貓', '我家三花'" },
                            "emoji": { "type": "string", "description": "Optional emoji badge, e.g. '🍊'" },
                            "furColor": { "type": "string", "description": "Base coat hex color, e.g. '#f2a452'" },
                            "furSecondaryColor": { "type": "string" },
                            "outlineColor": { "type": "string", "description": "Outer stroke hex color for light coats, e.g. '#5d5148'" },
                            "legLineColor": { "type": "string" },
                            "pattern": { "type": "string", "enum": ["solid", "bicolor", "tuxedo", "tabby", "calico", "siamese"] },
                            "maskColor": { "type": "string" },
                            "foreheadBridgeColor": { "type": "string" },
                            "flankColor": { "type": "string" },
                            "bellyBibColor": { "type": "string" },
                            "stripeColor": { "type": "string" },
                            "calicoPatchColor": { "type": "string" },
                            "earOuterColor": { "type": "string" },
                            "earTipColor": { "type": "string" },
                            "earInnerColor": { "type": "string" },
                            "earTuftColor": { "type": "string" },
                            "tailColor": { "type": "string" },
                            "tailTipColor": { "type": "string" },
                            "tailFluffy": { "type": "boolean" },
                            "tailStripes": { "type": "boolean" },
                            "eyeColorTop": { "type": "string" },
                            "eyeColorBottom": { "type": "string" },
                            "pupilColor": { "type": "string" },
                            "eyeCatchlight": { "type": "boolean" },
                            "eyeRimColor": { "type": "string" },
                            "squintColor": { "type": "string" },
                            "squintGlowColor": { "type": "string" },
                            "noseColor": { "type": "string" },
                            "mouthColor": { "type": "string" },
                            "blushColor": { "type": "string" },
                            "whiskerColor": { "type": "string" },
                            "armColor": { "type": "string" },
                            "pawColor": { "type": "string" },
                            "pawOutlineColor": { "type": "string" },
                            "armCreaseColor": { "type": "string" },
                            "accentColor": { "type": "string", "description": "Pressed key & clicked mouse highlight hex color" },
                            "accentSideColor": { "type": "string" },
                            "spots": {
                                "type": "array",
                                "description": "Custom unique pet markings/spots on head, body, leftArm, or rightArm",
                                "items": {
                                    "type": "object",
                                    "required": ["part", "x", "y", "rx", "ry", "color"],
                                    "properties": {
                                        "part": { "type": "string", "enum": ["head", "body", "leftArm", "rightArm"] },
                                        "x": { "type": "number" },
                                        "y": { "type": "number" },
                                        "rx": { "type": "number" },
                                        "ry": { "type": "number" },
                                        "rotation": { "type": "number" },
                                        "color": { "type": "string" },
                                        "opacity": { "type": "number" }
                                    }
                                }
                            }
                        }
                    },
                    "activate": {
                        "type": "boolean",
                        "default": true,
                        "description": "Immediately switch the live desktop pet to this cat (default: true)."
                    }
                }
            }
        },
        {
            "name": "switch_cat",
            "description": "Switch the active cat displayed on the user's Windows desktop by ID (e.g. 'black', 'ragdoll', or any custom cat ID).",
            "inputSchema": {
                "type": "object",
                "required": ["id"],
                "properties": {
                    "id": { "type": "string", "description": "Cat ID to activate" }
                }
            }
        },
        {
            "name": "delete_cat",
            "description": "Delete a custom cat skin (or reset a customized built-in cat back to default).",
            "inputSchema": {
                "type": "object",
                "required": ["id"],
                "properties": {
                    "id": { "type": "string", "description": "Custom cat ID to delete" }
                }
            }
        },
        {
            "name": "report_environment",
            "description": "User-opt-in local environment signals. Music: normalized energy and optional beat phase and eight frequency bands; meeting/camera: active boolean. No audio, images, names, files or text. Music refresh <=8 Hz, meeting/camera heartbeat every 10 seconds. Expires automatically.",
            "inputSchema":{"type":"object","oneOf":[{"properties":{"kind":{"const":"music"},"playing":{"type":"boolean"},"energy":{"type":"number","minimum":0,"maximum":1},"beat":{"type":"number","minimum":0,"maximum":1},"bands":{"type":"array","minItems":8,"maxItems":8,"items":{"type":"number","minimum":0,"maximum":1}}},"required":["kind","playing","energy"],"additionalProperties":false},{"properties":{"kind":{"enum":["meeting","camera"]},"active":{"type":"boolean"}},"required":["kind","active"],"additionalProperties":false}]}
        },
        {
            "name": "report_ai_state",
            "description": "Optional local desktop animation event. Only opaque session ID and state; no prompts, commands, filenames or text. Requires running HTTP MCP and user opt-in. Repeat active state every 60 seconds; send done/error/interrupted at completion.",
            "inputSchema":{"type":"object","properties":{"sessionId":{"type":"string","pattern":"^[A-Za-z0-9_-]{1,64}$"},"state":{"type":"string","enum":["working","command","waiting","done","error","interrupted"]}},"required":["sessionId","state"],"additionalProperties":false}
        },
        {
            "name": "get_settings",
            "description": "Read current TapPet desktop pet settings (active cat, scale, bubbles, petting purr sound, always-on-top, click-through lock, MCP status).",
            "inputSchema": {
                "type": "object",
                "properties": {},
                "additionalProperties": false
            }
        },
        {
            "name": "update_settings",
            "description": "Update TapPet desktop pet settings live (scale 0.2-1.5, showKeyBubbles, soundEnabled, alwaysOnTop, clickThroughLocked, catBreed, keyboardLayout laptop|108, keyboardOrientation cat|viewer, autostart).",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "catBreed": { "type": "string" },
                    "scale": { "type": "number", "minimum": 0.2, "maximum": 1.5 },
                    "keyboardLayout": { "type": "string", "enum": ["laptop", "108"] },
                    "keyboardOrientation": { "type": "string", "enum": ["cat", "viewer"] },
                    "showKeyBubbles": { "type": "boolean" },
                    "soundEnabled": { "type": "boolean" },
                    "alwaysOnTop": { "type": "boolean" },
                    "clickThroughLocked": { "type": "boolean" },
                    "autostart": { "type": "boolean" }
                }
            }
        }
    ])
}

fn ok_text(payload: Value) -> Value {
    let text = serde_json::to_string_pretty(&payload).unwrap_or_else(|_| payload.to_string());
    json!({
        "content": [{ "type": "text", "text": text }],
        "isError": false
    })
}

fn err_text(msg: &str) -> Value {
    json!({
        "content": [{ "type": "text", "text": msg }],
        "isError": true
    })
}

fn execute_tool(name: &str, args: &Value, on_change: &dyn Fn()) -> Value {
    match name {
        "list_cats" => {
            let settings = load_settings();
            let cats = all_cats();
            ok_text(json!({
                "activeCatId": settings.cat_breed,
                "storagePath": cats_path().to_string_lossy(),
                "count": cats.len(),
                "cats": cats
            }))
        }
        "get_cat_schema" => ok_text(cat_schema_guide()),
        "upsert_cat" => {
            let Some(cat_val) = args.get("cat") else {
                return err_text("Missing required 'cat' object argument.");
            };
            let parsed: CatSkinConfig = match serde_json::from_value(cat_val.clone()) {
                Ok(c) => c,
                Err(e) => return err_text(&format!("Invalid cat skin JSON: {}", e)),
            };
            match upsert_custom_cat(parsed) {
                Ok(saved) => {
                    let activate = args
                        .get("activate")
                        .and_then(|v| v.as_bool())
                        .unwrap_or(true);
                    if activate {
                        let mut s = load_settings();
                        s.cat_breed = saved.id.clone();
                        save_settings(&s);
                    }
                    on_change();
                    ok_text(json!({
                        "status": "saved",
                        "activated": activate,
                        "cat": saved
                    }))
                }
                Err(e) => err_text(&format!("Failed to save custom cat: {}", e)),
            }
        }
        "switch_cat" => {
            let Some(id_raw) = args.get("id").and_then(|v| v.as_str()) else {
                return err_text("Missing required 'id' string argument.");
            };
            let id = sanitize_cat_id(id_raw);
            if !cat_exists(&id) {
                let ids: Vec<String> = all_cats().into_iter().map(|c| c.id).collect();
                return err_text(&format!(
                    "Cat '{}' not found. Available IDs: {:?}",
                    id, ids
                ));
            }
            let mut s = load_settings();
            s.cat_breed = id.clone();
            save_settings(&s);
            on_change();
            ok_text(json!({
                "status": "switched",
                "activeCatId": id
            }))
        }
        "delete_cat" => {
            let Some(id_raw) = args.get("id").and_then(|v| v.as_str()) else {
                return err_text("Missing required 'id' string argument.");
            };
            let id = sanitize_cat_id(id_raw);
            match delete_custom_cat(&id) {
                Ok(removed) => {
                    if removed {
                        let mut s = load_settings();
                        if s.cat_breed == id && !cat_exists(&id) {
                            s.cat_breed = "black".to_string();
                            save_settings(&s);
                        }
                        on_change();
                        ok_text(json!({
                            "status": "deleted",
                            "id": id
                        }))
                    } else {
                        err_text(&format!("No custom cat entry found for '{}'.", id))
                    }
                }
                Err(e) => err_text(&format!("Failed to delete cat: {}", e)),
            }
        }
        "get_settings" => ok_text(serde_json::to_value(load_settings()).unwrap_or(json!({}))),
        "update_settings" => {
            let mut s = load_settings();
            if let Some(breed) = args.get("catBreed").and_then(|v| v.as_str()) {
                let clean = sanitize_cat_id(breed);
                if cat_exists(&clean) {
                    s.cat_breed = clean;
                } else {
                    return err_text(&format!("Unknown catBreed '{}'.", clean));
                }
            }
            if let Some(scale) = args.get("scale").and_then(|v| v.as_f64()) {
                s.scale = scale.clamp(0.20, 1.50);
            }
            if let Some(layout) = args.get("keyboardLayout").and_then(|v| v.as_str()) {
                s.keyboard_layout = crate::config::normalize_keyboard_layout(layout);
            }
            if let Some(orient) = args.get("keyboardOrientation").and_then(|v| v.as_str()) {
                s.keyboard_orientation = crate::config::normalize_keyboard_orientation(orient);
            }
            if let Some(b) = args.get("showKeyBubbles").and_then(|v| v.as_bool()) {
                s.show_key_bubbles = b;
            }
            if let Some(b) = args.get("soundEnabled").and_then(|v| v.as_bool()) {
                s.sound_enabled = b;
            }
            if let Some(b) = args.get("alwaysOnTop").and_then(|v| v.as_bool()) {
                s.always_on_top = b;
            }
            if let Some(b) = args.get("clickThroughLocked").and_then(|v| v.as_bool()) {
                s.click_through_locked = b;
            }
            if let Some(b) = args.get("autostart").and_then(|v| v.as_bool()) {
                if set_windows_autostart(b).is_ok() {
                    s.autostart = b;
                }
            }
            save_settings(&s);
            on_change();
            ok_text(serde_json::to_value(&s).unwrap_or(json!({})))
        }
        _ => err_text(&format!("Unknown tool: {}", name)),
    }
}

fn validate_environment_event(args:&Value)->Option<Value>{
    let obj=args.as_object()?;
    let kind=obj.get("kind")?.as_str()?;
    let unit=|v:&Value|v.as_f64().is_some_and(|x|x.is_finite()&&(0.0..=1.0).contains(&x));
    if kind=="music"{
        if obj.keys().any(|k|!matches!(k.as_str(),"kind"|"playing"|"energy"|"beat"|"bands"))||!obj.get("playing")?.is_boolean()||!unit(obj.get("energy")?){return None;}
        if obj.get("beat").is_some_and(|v|!unit(v)){return None;}
        if let Some(b)=obj.get("bands"){let values=b.as_array()?;if values.len()!=8||values.iter().any(|v|!unit(v)){return None;}}
    }else if matches!(kind,"meeting"|"camera"){if obj.len()!=2||!obj.get("active")?.is_boolean(){return None;}}
    else{return None;}
    Some(args.clone())
}
fn validate_ai_event(args:&Value)->Option<Value>{
    let obj=args.as_object()?;
    if obj.len()!=2{return None;}
    let session=obj.get("sessionId")?.as_str()?;
    let state=obj.get("state")?.as_str()?;
    if session.is_empty()||session.len()>64||!session.bytes().all(|c|c.is_ascii_alphanumeric()||c==b'_'||c==b'-'){return None;}
    if !matches!(state,"working"|"command"|"waiting"|"done"|"error"|"interrupted"){return None;}
    Some(json!({"sessionId":session,"state":state}))
}

pub fn handle_jsonrpc(req: &Value, on_change: &dyn Fn()) -> Option<Value> {
    handle_jsonrpc_activity(req,on_change,None)
}
fn handle_jsonrpc_activity(req:&Value,on_change:&dyn Fn(),activity:Option<&dyn Fn(&Value)->Result<(),String>>)->Option<Value>{
    let id = req.get("id").cloned();
    let method = req.get("method").and_then(|m| m.as_str()).unwrap_or("");
    let params = req.get("params").cloned().unwrap_or_else(|| json!({}));

    // 沒有 id 的通知訊息不得收到 JSON-RPC 回應
    if id.is_none() || method.starts_with("notifications/") {
        return None;
    }
    let id = id.unwrap();

    let result = match method {
        "initialize" => {
            let client_ver = params
                .get("protocolVersion")
                .and_then(|v| v.as_str())
                .unwrap_or("2024-11-05");
            let ver = match client_ver {
                "2025-06-18" | "2025-03-26" | "2024-11-05" => client_ver,
                _ => "2024-11-05",
            };
            Ok(json!({
                "protocolVersion": ver,
                "capabilities": {
                    "tools": { "listChanged": false }
                },
                "serverInfo": {
                    "name": SERVER_NAME,
                    "version": SERVER_VERSION
                },
                "instructions": "Use get_cat_schema to inspect the custom cat design format, then call upsert_cat (with activate: true) to create or customize desktop pet cats in real time on the user's Windows desktop."
            }))
        }
        "ping" => Ok(json!({})),
        "tools/list" => Ok(json!({ "tools": tool_definitions() })),
        "tools/call" => {
            let tool_name = params.get("name").and_then(|v| v.as_str()).unwrap_or("");
            let args = params.get("arguments").cloned().unwrap_or_else(|| json!({}));
            if tool_name=="report_environment"{
                Ok(match (activity,validate_environment_event(&args)){
                    (_,None)=>err_text("Invalid environment signal"),(None,_)=>err_text("Environment signals require native-local HTTP MCP and opt-in"),(Some(report),Some(event))=>match report(&event){Ok(())=>ok_text(json!({"dispatched":true})),Err(e)=>err_text(&e)}
                })
            }else if tool_name=="report_ai_state"{
                Ok(match (activity,validate_ai_event(&args)){
                    (_,None)=>err_text("Invalid event: only sessionId and allowed state are accepted"),
                    (None,_)=>err_text("AI status requires the running native-local HTTP MCP and user opt-in"),
                    (Some(report),Some(event))=>match report(&event){Ok(())=>ok_text(json!({"dispatched":true})),Err(e)=>err_text(&e)}
                })
            }else{Ok(execute_tool(tool_name, &args, on_change))}
        }
        _ => Err((-32601, format!("Method not found: {}", method))),
    };

    Some(match result {
        Ok(res) => json!({
            "jsonrpc": "2.0",
            "id": id,
            "result": res
        }),
        Err((code, message)) => json!({
            "jsonrpc": "2.0",
            "id": id,
            "error": { "code": code, "message": message }
        }),
    })
}

/// 傳輸方式 1：無外部相依性的原生 Stdio MCP 伺服器（`TapPet.exe --mcp`）
pub fn run_stdio_mcp() {
    let stdin = std::io::stdin();
    let stdout = std::io::stdout();
    let mut out = stdout.lock();
    let noop = || {};

    for line_res in stdin.lock().lines() {
        let Ok(line) = line_res else {
            break;
        };
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }
        let parsed: Value = match serde_json::from_str(trimmed) {
            Ok(v) => v,
            Err(e) => {
                let err_resp = json!({
                    "jsonrpc": "2.0",
                    "id": Value::Null,
                    "error": { "code": -32700, "message": format!("Parse error: {}", e) }
                });
                let _ = writeln!(out, "{}", err_resp);
                let _ = out.flush();
                continue;
            }
        };

        if let Some(resp) = handle_jsonrpc(&parsed, &noop) {
            let _ = writeln!(out, "{}", resp);
            let _ = out.flush();
        }
    }
}

/// 傳輸方式 2：僅允許本機回環連線的輕量 Streamable HTTP MCP 端點（`http://127.0.0.1:<port>/mcp`）
pub fn start_http_mcp_server<F,A>(port: u16, enabled: Arc<AtomicBool>, on_change: F,on_activity:A)
where
    F: Fn() + Send + Sync + 'static,
    A: Fn(&Value)->Result<(),String> + Send + Sync + 'static,
{
    let on_change = Arc::new(on_change);let on_activity=Arc::new(on_activity);
    std::thread::spawn(move || {
        let addr = format!("127.0.0.1:{}", port);
        let Ok(listener) = TcpListener::bind(&addr) else {
            return;
        };
        // 限制本機連線數，避免惡意 / 故障客戶端反覆建立執行緒。
        let connections=Arc::new(std::sync::atomic::AtomicUsize::new(0));
        for stream_res in listener.incoming() {
            let Ok(stream) = stream_res else {
                continue;
            };
            if connections.fetch_add(1, Ordering::AcqRel)>=16{
                connections.fetch_sub(1,Ordering::AcqRel);continue;
            }
            let count=connections.clone();
            let flag = enabled.clone();
            let notify = on_change.clone();let activity=on_activity.clone();
            std::thread::spawn(move || {
                struct ConnectionSlot(Arc<std::sync::atomic::AtomicUsize>);
                impl Drop for ConnectionSlot{fn drop(&mut self){self.0.fetch_sub(1,Ordering::AcqRel);}}
                let _slot=ConnectionSlot(count);
                handle_http_conn(stream, &flag, &*notify,&*activity);
            });
        }
    });
}

fn write_http_response(stream: &mut TcpStream, status: &str, content_type: &str, body: &str) {
    let resp = format!(
        "HTTP/1.1 {}\r\nContent-Type: {}\r\nContent-Length: {}\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nConnection: close\r\n\r\n{}",
        status,
        content_type,
        body.as_bytes().len(),
        body
    );
    let _ = stream.write_all(resp.as_bytes());
    let _ = stream.flush();
}

fn handle_http_conn(mut stream: TcpStream, enabled: &AtomicBool, on_change: &dyn Fn(),on_activity:&dyn Fn(&Value)->Result<(),String>) {
    let _ = stream.set_read_timeout(Some(std::time::Duration::from_secs(5)));
    let _ = stream.set_write_timeout(Some(std::time::Duration::from_secs(5)));
    let port=match stream.local_addr(){Ok(a)=>a.port(),Err(_)=>return};
    let mut reader = BufReader::new(match stream.try_clone() {
        Ok(s) => s,
        Err(_) => return,
    });

    let mut request_line = String::new();
    if reader.read_line(&mut request_line).is_err() || request_line.is_empty() {
        return;
    }
    let parts: Vec<&str> = request_line.trim().split_whitespace().collect();
    if parts.len() < 2 {
        return;
    }
    let method = parts[0];
    let path = parts[1];

    let mut content_length: usize = 0;
    let mut browser_origin=false;
    let mut host:Option<String>=None;
    let mut total_header_bytes=request_line.len();
    loop {
        let mut header = String::new();
        if reader.read_line(&mut header).is_err() {
            return;
        }
        total_header_bytes+=header.len();
        if total_header_bytes>16384{write_http_response(&mut stream,"431 Request Header Fields Too Large","text/plain","");return;}
        let trimmed = header.trim();
        if trimmed.is_empty() {
            break;
        }
        if let Some((k, v)) = trimmed.split_once(':') {
            if k.eq_ignore_ascii_case("origin")||k.eq_ignore_ascii_case("sec-fetch-site"){browser_origin=true;}
            if k.eq_ignore_ascii_case("host"){
                if host.is_some(){write_http_response(&mut stream,"400 Bad Request","text/plain","");return;}
                host=Some(v.trim().to_string());
            }
            if k.eq_ignore_ascii_case("content-length") {
                content_length = v.trim().parse().unwrap_or(0);
            }
        }
    }

    // 不接受從網頁發出的跨站 MCP 請求，亦避免 DNS rebinding。只有本機原生客戶端可存取。
    if browser_origin || !host.as_ref().is_some_and(|h|h==&format!("127.0.0.1:{port}")||h==&format!("localhost:{port}")){
        write_http_response(&mut stream,"403 Forbidden","text/plain","Local native MCP clients only");return;
    }
    if method == "OPTIONS" {
        write_http_response(&mut stream, "204 No Content", "text/plain", "");
        return;
    }

    if !enabled.load(Ordering::Relaxed) {
        write_http_response(
            &mut stream,
            "403 Forbidden",
            "application/json; charset=utf-8",
            r#"{"error":"MCP server is disabled in TapPet settings"}"#,
        );
        return;
    }

    if method == "GET" && (path == "/health" || path == "/") {
        let body = json!({
            "ok": true,
            "name": SERVER_NAME,
            "version": SERVER_VERSION,
            "mcpEndpoint": "/mcp"
        })
        .to_string();
        write_http_response(&mut stream, "200 OK", "application/json; charset=utf-8", &body);
        return;
    }

    if method == "POST" && (path == "/mcp" || path == "/") {
        if content_length > 2 * 1024 * 1024 {
            write_http_response(
                &mut stream,
                "413 Payload Too Large",
                "application/json",
                r#"{"error":"Payload too large"}"#,
            );
            return;
        }
        let mut buf = vec![0u8; content_length];
        if content_length > 0 && reader.read_exact(&mut buf).is_err() {
            return;
        }
        let parsed: Value = match serde_json::from_slice(&buf) {
            Ok(v) => v,
            Err(e) => {
                let err = json!({
                    "jsonrpc": "2.0",
                    "id": Value::Null,
                    "error": { "code": -32700, "message": format!("Parse error: {}", e) }
                })
                .to_string();
                write_http_response(&mut stream, "400 Bad Request", "application/json; charset=utf-8", &err);
                return;
            }
        };

        let activity=if browser_origin{None}else{Some(on_activity)};
        if let Some(arr) = parsed.as_array() {
            let mut responses = Vec::new();
            for item in arr {
                if let Some(resp) = handle_jsonrpc_activity(item, on_change,activity) {
                    responses.push(resp);
                }
            }
            if responses.is_empty() {
                write_http_response(&mut stream, "202 Accepted", "application/json", "");
            } else {
                let body = serde_json::to_string(&responses).unwrap_or_else(|_| "[]".to_string());
                write_http_response(&mut stream, "200 OK", "application/json; charset=utf-8", &body);
            }
        } else if let Some(resp) = handle_jsonrpc_activity(&parsed, on_change,activity) {
            let body = resp.to_string();
            write_http_response(&mut stream, "200 OK", "application/json; charset=utf-8", &body);
        } else {
            write_http_response(&mut stream, "202 Accepted", "application/json", "");
        }
        return;
    }

    write_http_response(
        &mut stream,
        "404 Not Found",
        "application/json; charset=utf-8",
        r#"{"error":"Not found. Use POST /mcp or GET /health"}"#,
    );
}

#[cfg(test)]
mod ai_activity_tests{
 use super::*;
 #[test]fn accepts_only_opaque_status(){assert!(validate_ai_event(&json!({"sessionId":"session_1","state":"working"})).is_some());assert!(validate_ai_event(&json!({"sessionId":"session_1","state":"working","prompt":"secret"})).is_none());assert!(validate_ai_event(&json!({"sessionId":"a/b","state":"done"})).is_none());assert!(validate_ai_event(&json!({"sessionId":"a","state":"run"})).is_none());}
 #[test]fn stdio_refuses_activity(){let req=json!({"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"report_ai_state","arguments":{"sessionId":"a","state":"working"}}});assert_eq!(handle_jsonrpc(&req,&||{}).unwrap()["result"]["isError"],true);}
}
