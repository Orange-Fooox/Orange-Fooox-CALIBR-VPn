!macro customInstall
  IfFileExists "$INSTDIR\resources\openvpn\OpenVPN-2.7.10-I001-amd64.msi" openvpn_msi_found openvpn_msi_missing
  openvpn_msi_missing:
    MessageBox MB_ICONSTOP|MB_OK "В установщике отсутствует пакет OpenVPN Community. Установка КАЛИБР VPN будет отменена."
    Abort
  openvpn_msi_found:
    DetailPrint "Установка встроенного OpenVPN Community 2.7.10..."
    ExecWait '"$SYSDIR\msiexec.exe" /i "$INSTDIR\resources\openvpn\OpenVPN-2.7.10-I001-amd64.msi" /qn /norestart' $0
    \${If} $0 == 0
      DetailPrint "OpenVPN Community установлен."
    \${ElseIf} $0 == 3010
      DetailPrint "OpenVPN Community установлен; Windows запросит перезагрузку при необходимости."
    \${Else}
      MessageBox MB_ICONSTOP|MB_OK "Не удалось установить встроенный OpenVPN Community (код $0). Установка КАЛИБР VPN будет отменена."
      Abort
    \${EndIf}
!macroend

!macro customUnInstall
  ; OpenVPN Community intentionally remains installed: other applications may use it.
!macroend
