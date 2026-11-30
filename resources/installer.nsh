!macro RemoveOwnedToastActivators CLSID_ROOT EXE_PATH
  Push $0
  Push $1
  Push $2
  Push $3

  StrCpy $0 0
  ${Do}
    ClearErrors
    EnumRegKey $1 HKCU "${CLSID_ROOT}" $0
    ${If} ${Errors}
    ${OrIf} $1 == ""
      ${ExitDo}
    ${EndIf}
    IntOp $0 $0 + 1
  ${Loop}

  ${While} $0 > 0
    IntOp $0 $0 - 1
    ClearErrors
    EnumRegKey $1 HKCU "${CLSID_ROOT}" $0
    ${If} ${Errors}
    ${OrIf} $1 == ""
      ${Continue}
    ${EndIf}
    StrCpy $2 "${CLSID_ROOT}\$1"
    ReadRegStr $3 HKCU "$2\LocalServer32" ""
    ${If} $3 != "${EXE_PATH}"
      ${Continue}
    ${EndIf}
    ReadRegStr $3 HKCU "$2" ""
    ${If} $3 S!= "Electron Notification Activator"
      ${Continue}
    ${EndIf}
    ClearErrors
    ReadRegDWORD $3 HKCU "$2" "CustomActivator"
    ${If} ${Errors}
    ${OrIf} $3 != 1
      ${Continue}
    ${EndIf}

    ClearErrors
    EnumRegValue $3 HKCU "$2" 2
    ${IfNot} ${Errors}
      ${Continue}
    ${EndIf}
    ClearErrors
    EnumRegKey $3 HKCU "$2" 1
    ${If} $3 != ""
      ${Continue}
    ${EndIf}
    ClearErrors
    EnumRegValue $3 HKCU "$2\LocalServer32" 1
    ${IfNot} ${Errors}
      ${Continue}
    ${EndIf}
    ClearErrors
    EnumRegKey $3 HKCU "$2\LocalServer32" 0
    ${If} $3 != ""
      ${Continue}
    ${EndIf}

    ClearErrors
    DeleteRegValue HKCU "$2\LocalServer32" ""
    ${IfNot} ${Errors}
      DeleteRegKey /ifempty HKCU "$2\LocalServer32"
      ${IfNot} ${Errors}
        DeleteRegValue HKCU "$2" "CustomActivator"
        DeleteRegValue HKCU "$2" ""
        DeleteRegKey /ifempty HKCU "$2"
      ${EndIf}
    ${EndIf}
  ${EndWhile}

  Pop $3
  Pop $2
  Pop $1
  Pop $0
  ClearErrors
!macroend

!macro customUnInstall
  !insertmacro RemoveOwnedToastActivators "Software\Classes\CLSID" "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
!macroend
