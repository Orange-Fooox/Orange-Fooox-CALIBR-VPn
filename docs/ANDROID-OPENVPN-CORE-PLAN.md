# Android embedded OpenVPN Core integration plan

The current Android app is a WebView shell and does not own a VPN tunnel. It exports an .ovpn profile to an external app. Do not describe it as a one-tap VPN until all steps below pass.

## Selected direction

Evaluate OpenVPN 3 Core (official OpenVPN C++ client library) with a native Kotlin/Java Android VpnService adapter. Android VpnService owns the TUN file descriptor and routing; OpenVPN Core handles the OpenVPN protocol. The application must protect the transport socket from being routed into its own tunnel and must process negotiated addresses, routes, DNS, MTU, reconnect and revoke events.

Official references:
- https://github.com/OpenVPN/openvpn3
- https://github.com/OpenVPN/openvpn/blob/master/doc/android.txt
- https://developer.android.com/develop/connectivity/vpn
- https://developer.android.com/reference/android/net/VpnService

## Required implementation

1. Pin an exact OpenVPN 3 Core commit and initialize its native dependencies in CI.
2. Build native libraries for arm64-v8a, armeabi-v7a, x86_64 and x86 (or explicitly document supported ABIs).
3. Add a JNI bridge around the supported OpenVPN 3 client API; do not use the demo CLI as a production tunnel.
4. Implement a foreground Android VpnService, notification controls, VpnService.prepare() consent, TUN creation, socket protection, route/DNS configuration and graceful stop.
5. Connect the existing UI button to a service command and stream native connection state back to the WebView.
6. Validate all server-provided profiles using the existing allowlist sanitizer before passing them to native code.
7. Add lifecycle handling for process death, Android 8+ foreground-service rules, Always-on VPN, network changes, reconnect, user revoke and disconnect.
8. Add source/license notices and publish the exact corresponding source for OpenVPN 3 Core and any modifications under the chosen MPL-2.0 or AGPL-3.0 terms.
9. Run Android unit/instrumentation tests, then test on physical Android devices and verify routes, DNS, IPv4/IPv6 leak behavior, external IP change and disconnect restoration.

## Acceptance criteria

- A clean install of the CALIBR VPN APK is the only app installation required.
- First connection triggers the Android system VPN consent dialog once.
- Subsequent connections can be started and stopped from CALIBR VPN without opening another VPN app.
- The app displays connected only after the native core reports a successful tunnel.
- Disconnect closes the TUN descriptor and restores normal networking.
- A real VPN Gate endpoint is tested on physical hardware; build success alone is not acceptance.
