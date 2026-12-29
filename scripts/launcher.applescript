on run
  set homePath to POSIX path of ((path to me) as text)
  try
    set parentPath to do shell script "/bin/zsh -c 'p=$1; print -r -- ${p:A:h}' -- " & quoted form of homePath
    set commandPath to parentPath & "/启动懿世界.command"
    set launcher to "/bin/zsh " & quoted form of commandPath
    set serviceState to do shell script launcher & " --version-state"
    if serviceState is "legacy" then
      set choice to display dialog "懿世界还开着旧版。切换前请先收好临时对话和草稿。切换会重启本机服务，原有手帐和岛屿会保留。未完成的委托会阻止切换。" buttons {"稍后再来", "继续旧版", "切换新版"} default button "继续旧版" cancel button "稍后再来" with title "Qworld · 懿世界" with icon caution
      if button returned of choice is "切换新版" then set launcher to launcher & " --switch"
    end if
    do shell script launcher
  on error errorText number errorCode
    if errorCode is -128 then return
    display dialog errorText buttons {"好"} default button "好" with title "Qworld · 懿世界" with icon caution
  end try
end run
