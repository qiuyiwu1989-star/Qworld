on run
  set homePath to POSIX path of ((path to me) as text)
  try
    set parentPath to do shell script "/usr/bin/dirname " & quoted form of homePath
    set commandPath to parentPath & "/启动懿世界.command"
    do shell script "/bin/zsh " & quoted form of commandPath
  on error errorText
    display dialog errorText buttons {"好"} default button "好" with title "懿世界" with icon caution
  end try
end run
