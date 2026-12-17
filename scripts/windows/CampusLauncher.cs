using System;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Windows.Forms;
class CampusLauncher {
 [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern IntPtr FindWindow(string cls,string title);
 [DllImport("user32.dll")] static extern bool ShowWindowAsync(IntPtr h,int cmd);
 [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
 [STAThread] static void Main(){
  var dir=AppDomain.CurrentDomain.BaseDirectory;
  var h=FindWindow(null,"成电校园 · 综合版");
  if(h!=IntPtr.Zero){ShowWindowAsync(h,9); SetForegroundWindow(h);return;}
  try{
   var runtime=Path.Combine(dir,"node.exe");
   if(!File.Exists(runtime))runtime=File.ReadAllText(Path.Combine(dir,"node-path.txt")).Trim();
   var start=new ProcessStartInfo(runtime,"campus.mjs");
   start.WorkingDirectory=dir;
   start.UseShellExecute=false;
   start.CreateNoWindow=true;
   Process.Start(start);
  }catch(Exception e){MessageBox.Show(e.Message,"成电校园");}
 }
}
