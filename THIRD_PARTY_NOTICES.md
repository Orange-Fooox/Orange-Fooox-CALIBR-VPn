# Third-party notices

## OpenVPN Community 2.7.10

The Windows installer bundles the official OpenVPN Community MSI:
- Version: 2.7.10-I001
- Architecture: Windows x64
- Official package: https://swupdate.openvpn.org/community/releases/OpenVPN-2.7.10-I001-amd64.msi
- Official source repository: https://github.com/OpenVPN/openvpn
- Official release/source archive: https://build.openvpn.net/downloads/releases/openvpn-2.7.10.tar.gz
- Build and packaging scripts: https://github.com/OpenVPN/openvpn-build
- License: GNU General Public License version 2 (GPL-2.0)\n- GPL text: https://www.gnu.org/licenses/old-licenses/gpl-2.0.txt

OpenVPN is a separate third-party component. It is not authored by the CALIBR VPN project. Its copyright and license notices are retained by the upstream project. The MSI is downloaded from the official OpenVPN distribution server by the Windows CI workflow and the official OpenVPN GPG signature is checked before packaging.

OpenVPN 2.x is GPL-2.0. Redistribution must comply with the upstream license and the notices/source obligations for the exact binary package and its bundled dependencies. Consult the upstream source and package notices before redistributing modified builds.

## OpenVPN 3 Core (planned Android integration)

OpenVPN 3 Core is dual-licensed under GNU AGPL version 3 or Mozilla Public License version 2.0, with an additional permission concerning OpenSSL. It is not yet bundled in the Android application. Any future integration must retain the relevant notices and provide corresponding source for modified MPL/AGPL components as required by the selected license.

Upstream: https://github.com/OpenVPN/openvpn3
License: https://github.com/OpenVPN/openvpn3/blob/master/LICENSE.md
