param([string]$folder,[int]$browser,[string]$tag,[long]$previous,[switch]$back,[switch]$resume)
Add-Type @"
using System;
using System.Text;
using System.Runtime.InteropServices;
public class GameWindow {
 [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr h);
 [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
 public delegate bool EnumProc(IntPtr h, IntPtr data);
 [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc cb,IntPtr data);
 [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
 [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
 [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h,out uint p);
 [DllImport("user32.dll",CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr h,StringBuilder s,int n);
 [DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr h,int[] r);
 [DllImport("user32.dll")] public static extern bool ClientToScreen(IntPtr h,int[] p);
 [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
 [DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr h,int attr,int[] r,int n);
 [DllImport("kernel32.dll",CharSet=CharSet.Unicode)] static extern bool QueryFullProcessImageName(IntPtr handle,int flags,StringBuilder name,ref int size);
 [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint access,bool inherit,int id);
 [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
 static string Image(System.Diagnostics.Process proc){
  IntPtr h=OpenProcess(4096,false,proc.Id);
  if(h==IntPtr.Zero)return "";
  try{
   var s=new StringBuilder(1024);
   int n=1024;
   return QueryFullProcessImageName(h,0,s,ref n)?s.ToString():"";
  }
  finally{CloseHandle(h);}
 }
 [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h,int cmd);
 [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
 [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h,IntPtr after,int x,int y,int w,int d,uint flags);
 [DllImport("user32.dll")] public static extern int GetWindowLong(IntPtr h,int i);
 [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h,int msg,int w,int l);
 public static IntPtr menu,wall,target;
 [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern IntPtr SendMessageTimeout(IntPtr h,int msg,IntPtr wp,string lp,int flags,int ms,out IntPtr result);
 [DllImport("user32.dll")] public static extern void mouse_event(uint flags,int x,int y,int data,UIntPtr extra);
 public static string Title(IntPtr h){
  var s=new StringBuilder(1024);
  GetWindowText(h,s,1024);
  return s.ToString();
 }
 public static bool Rename(IntPtr h,string name){
  IntPtr result;
  return SendMessageTimeout(h,12,IntPtr.Zero,name,2,350,out result)!=IntPtr.Zero && Title(h)==name;
 }
 public static System.Threading.Tasks.Task<string> Read(){
  return System.Threading.Tasks.Task.Run<string>(()=>Console.ReadLine());
 }
 public static string Check(string folder,int browser,string tag,long previous){
  string result="";
  int best=0;
  target=IntPtr.Zero;
  EnumWindows(delegate(IntPtr h,IntPtr unused){
   if(!IsWindowVisible(h))return true;
   uint id;GetWindowThreadProcessId(h,out id);
   if(id==browser){
    var title=Title(h);
    if(title.StartsWith(tag+"-Menu"))menu=h;
    if(title.StartsWith(tag+"-Wall"))wall=h;
    return true;
   }
   if(previous!=0 && h.ToInt64()!=previous)return true;
   int[] r=new int[4],c=new int[4],p=new int[2];
   if(!GetClientRect(h,c)||(!IsIconic(h)&&(c[2]<310||c[3]<200)))return true;
   try{
    var image=Image(System.Diagnostics.Process.GetProcessById((int)id));
    if(!image.StartsWith(folder+"\\",StringComparison.OrdinalIgnoreCase))return true;
    if(System.Text.RegularExpressions.Regex.IsMatch(System.IO.Path.GetFileName(image),"crash|reporter|unins|easyanticheat|battleye|beservice|redist|updater",System.Text.RegularExpressions.RegexOptions.IgnoreCase))return true;
   }catch{return true;}
   if(String.IsNullOrWhiteSpace(Title(h)))return true;
   int score=IsIconic(h)?1:c[2]*c[3];
   if(score<=best||DwmGetWindowAttribute(h,9,r,16)!=0||!ClientToScreen(h,p))return true;
   best=score;target=h;
   result=String.Join(",",new int[]{p[0]-r[0],p[1]-r[1],c[2],c[3],r[2]-r[0],r[3]-r[1]});
   return true;
  },IntPtr.Zero);
  return result;
 }
}
"@

[void][GameWindow]::SetProcessDPIAware()
Add-Type -AssemblyName UIAutomationClient
function Set-GameFocus([IntPtr]$handle){
 if(!$handle.ToInt64()){return}
 if([GameWindow]::GetForegroundWindow() -ne $handle){
  # After a click elsewhere Windows only lets the process with the latest input change focus. This move is zero pixels.
  [GameWindow]::mouse_event(1,0,0,0,[UIntPtr]::Zero)
  [void][GameWindow]::SetForegroundWindow($handle)
  if([GameWindow]::GetForegroundWindow() -ne $handle){
   try{[Windows.Automation.AutomationElement]::FromHandle($handle).SetFocus()}catch{}
  }
 }
 Start-Sleep -Milliseconds 150
}

function Find-Window {
 [GameWindow]::Check($folder,$browser,$tag,$previous)
}
if($back){
 [void](Find-Window)
 if($previous -and [GameWindow]::target.ToInt64() -eq $previous){
  $target=[GameWindow]::target
  $menu=[GameWindow]::menu
  if($menu.ToInt64()){[void][GameWindow]::SetWindowPos($menu,$target,0,0,0,0,19)}
  # Let the owning UI thread minimize the window and transfer activation.
  [void][GameWindow]::PostMessage($target,0x112,0xf020,0)
  Start-Sleep -Milliseconds 250
  if(![GameWindow]::IsIconic($target)){[void][GameWindow]::ShowWindow($target,6)}
 }
 if([GameWindow]::wall.ToInt64()){[void][GameWindow]::SetWindowPos([GameWindow]::wall,[IntPtr](-2),0,0,0,0,19)}
 Set-GameFocus ([GameWindow]::menu)
 exit
}
$protected=Get-ChildItem -LiteralPath $folder -Directory -Recurse -Depth 4 -Force -ErrorAction SilentlyContinue | Where-Object Name -Match 'EasyAntiCheat|BattlEye' | Select-Object -First 1
$read=[GameWindow]::Read()
$until=[DateTime]::UtcNow.AddSeconds($(if($resume){6}else{120}))
$last=0
$lastRect=''
$patient=$true
$guard=[DateTime]::MinValue
while(!$read.IsCompleted){
 $rect=Find-Window
 $h=[GameWindow]::target
 if(!$rect){
  if($last){
   $last=0
   $until=[DateTime]::UtcNow.AddSeconds(12)
  }
  if([DateTime]::UtcNow -gt $until){
   # The game may still be loading between its launcher and first window.
   if(!$patient -or !(Get-Process | Where-Object {$_.Path -and $_.Path.StartsWith($folder+'\','OrdinalIgnoreCase')})){Write-Output 'missing';exit}
   $patient=$false
   $until=[DateTime]::UtcNow.AddSeconds(60)
  }
 }elseif([GameWindow]::IsIconic($h)){
  if(!$last){[void][GameWindow]::ShowWindow($h,9)}
 }elseif($h.ToInt64() -ne $last){
  $patient=$true
  $last=$h.ToInt64()
  $lastRect=$rect
  if([GameWindow]::wall.ToInt64()){[void][GameWindow]::SetWindowPos([GameWindow]::wall,[IntPtr](-1),0,0,0,0,19)}
  $label=$tag+'-Capture'
  $original=[GameWindow]::Title($h)
  $auto=$false
  try{
   if(!$protected -and !(Get-Process -Name 'EasyAntiCheat*','BEService*','BattlEye*','BELauncher*' -ErrorAction SilentlyContinue)){
    $auto=[GameWindow]::Rename($h,$label)
   }
   $mode=if($auto){'auto'}else{'manual'}
   if(!$auto){Set-GameFocus ([GameWindow]::menu)}
   [Console]::WriteLine("$mode,$h,$rect")
   [void]$read.Wait(1800)
  }finally{
   if($auto -and [GameWindow]::Title($h) -eq $label){[void][GameWindow]::Rename($h,$original)}
  }
  # Chrome did not pick it. Bring its own picker in front of the game.
  if($auto -and !$read.IsCompleted){Set-GameFocus ([GameWindow]::menu)}
  if(!$read.Wait(60000) -or $read.Result -ne 'focus'){exit}
  if([GameWindow]::IsWindow($h)){Set-GameFocus $h;$guard=[DateTime]::UtcNow.AddSeconds(15)}
  $read=[GameWindow]::Read()
 }elseif($rect -ne $lastRect){
  $lastRect=$rect
  [Console]::WriteLine("resize,$h,$rect")
 }elseif([DateTime]::UtcNow -lt $guard){
  # A store that was still starting opens its own window over the game.
  $id=0
  [void][GameWindow]::GetWindowThreadProcessId([GameWindow]::GetForegroundWindow(),[ref]$id)
  if((Get-Process -Id $id -ErrorAction SilentlyContinue).Name -match '^(steam|steamwebhelper|EpicGamesLauncher)$'){Set-GameFocus $h}
 }
 Start-Sleep -Milliseconds 500
}
