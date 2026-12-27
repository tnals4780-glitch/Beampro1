$ErrorActionPreference="Stop"
Add-Type -TypeDefinition @'
using System; using System.Text; using System.Threading; using System.Runtime.InteropServices; using Microsoft.Win32.SafeHandles; using System.IO;
public static class Bat {
 [DllImport("hid.dll")] static extern void HidD_GetHidGuid(out Guid g);
 [DllImport("hid.dll")] static extern bool HidD_GetFeature(SafeFileHandle h, byte[] b, int n);
 [DllImport("setupapi.dll",CharSet=CharSet.Unicode)] static extern IntPtr SetupDiGetClassDevsW(ref Guid g, IntPtr e, IntPtr w, int f);
 [StructLayout(LayoutKind.Sequential)] struct D { public int cb; public Guid g; public int fl; public IntPtr r; }
 [DllImport("setupapi.dll")] static extern bool SetupDiEnumDeviceInterfaces(IntPtr s, IntPtr d, ref Guid g, int i, ref D o);
 [DllImport("setupapi.dll",CharSet=CharSet.Unicode)] static extern bool SetupDiGetDeviceInterfaceDetailW(IntPtr s, ref D d, IntPtr b, int n, out int need, IntPtr x);
 [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true)] static extern SafeFileHandle CreateFileW(string p, uint a, int sh, IntPtr s, int c, int f, IntPtr t);
 [DllImport("setupapi.dll")] static extern bool SetupDiDestroyDeviceInfoList(IntPtr s);
 static string Sample(string path,string pid){
  using(var h=CreateFileW(path,0x80000000,3,IntPtr.Zero,3,0x40000000,IntPtr.Zero)){
   if(h.IsInvalid)return null;
   using(var f=new FileStream(h,FileAccess.Read,547,true)){
    byte[] b=new byte[547];
    for(int i=0;i<24;i++){
     var t=f.ReadAsync(b,0,b.Length);
     if(!t.Wait(800)||t.Result==0)return null;
     int n=t.Result;
     if(b[0]==1&&n==64 || b[0]==(pid=="0ce6"?49:17)&&n>=78)
      return pid+" "+Convert.ToBase64String(b,0,n);
     if(i==2&&pid!="0ce6"&&b[0]==1&&(n==10||n>=78)){
      byte[] r=new byte[547]; r[0]=2; HidD_GetFeature(h,r,r.Length);
     }
    }
   }
  }
  return null;
 }
 public static string Read(){
  Guid g; HidD_GetHidGuid(out g);
  IntPtr s=SetupDiGetClassDevsW(ref g,IntPtr.Zero,IntPtr.Zero,0x12);
  try{
   for(int i=0;;i++){
    D d=new D(); d.cb=Marshal.SizeOf(typeof(D));
    if(!SetupDiEnumDeviceInterfaces(s,IntPtr.Zero,ref g,i,ref d))return "";
    int n; SetupDiGetDeviceInterfaceDetailW(s,ref d,IntPtr.Zero,0,out n,IntPtr.Zero);
    if(n<8)continue;
    IntPtr b=Marshal.AllocHGlobal(n);
    try{
     Marshal.WriteInt32(b,IntPtr.Size==8?8:6);
     if(!SetupDiGetDeviceInterfaceDetailW(s,ref d,b,n,out n,IntPtr.Zero))continue;
     string p=Marshal.PtrToStringUni(b+4);
     var m=System.Text.RegularExpressions.Regex.Match(p.ToLowerInvariant(),"vid(?:_|&0002)054c[&_]+pid[&_](05c4|09cc|0ce6)(?![0-9a-f])");
     if(m.Success){
      string result=Sample(p,m.Groups[1].Value);
      if(result!=null)return result;
     }
    }catch(IOException){}finally{Marshal.FreeHGlobal(b);}
   }
  }finally{SetupDiDestroyDeviceInfoList(s);}
 }
}
'@
while ($null -ne [Console]::ReadLine()) {
 try { [Console]::WriteLine([Bat]::Read()) } catch { [Console]::WriteLine('') }
}
