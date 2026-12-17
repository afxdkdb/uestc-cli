param([switch]$Check)
$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
function Write-CampusLog([string]$line) { Add-Content -LiteralPath (Join-Path $PSScriptRoot 'window.log') -Value ("$(Get-Date -Format s) "+$line) -Encoding UTF8 }
try {
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$lib='C:\Program Files\Microsoft Office\root\Office16\ADDINS\Microsoft Power Query for Excel Integrated\bin'
if(Test-Path "$PSScriptRoot\webview2\WebView2Loader.dll"){$lib=Join-Path $PSScriptRoot 'webview2'}
elseif($env:UESTC_WEBVIEW2_LIB){$lib=$env:UESTC_WEBVIEW2_LIB}
$env:Path=$lib+';'+$env:Path
Add-Type -Path "$lib\Microsoft.Web.WebView2.Core.dll"
Add-Type -Path "$lib\Microsoft.Web.WebView2.WinForms.dll"
Add-Type 'using System.Runtime.InteropServices;public static class CampusIdentity{[DllImport("shell32.dll",CharSet=CharSet.Unicode)] public static extern int SetCurrentProcessExplicitAppUserModelID(string id);}'
[void][CampusIdentity]::SetCurrentProcessExplicitAppUserModelID('UestcCLI.UestcCampus.Desktop')
[Windows.Forms.Application]::EnableVisualStyles()
$form=New-Object Windows.Forms.Form
$form.Text='成电校园 · 综合版'
$form.Icon=[Drawing.Icon]::new((Join-Path $PSScriptRoot 'uestc.ico'),48,48)
$form.ShowIcon=$true
$form.Width=1360;$form.Height=900;$form.StartPosition='CenterScreen'
$form.Font=New-Object Drawing.Font('Microsoft YaHei UI',10)
$tabs=New-Object Windows.Forms.TabControl
$tabs.Dock='Fill';$tabs.Padding=New-Object Drawing.Point(20,9)
$form.Controls.Add($tabs)
$top=New-Object Windows.Forms.FlowLayoutPanel
$top.Dock='Top';$top.Height=42;$top.Padding=New-Object Windows.Forms.Padding(5)
$form.Controls.Add($top)
$address=New-Object Windows.Forms.Label
$address.AutoSize=$true;$address.Padding=New-Object Windows.Forms.Padding(8,7,0,0)
$sites=@('','https://idas.uestc.edu.cn/authserver/login','https://eams.uestc.edu.cn/eams/login.action','https://webvpn.uestc.edu.cn/')
$views=@()
function Set-OriginLabel {
  $n=$tabs.SelectedIndex
  if($n -eq 0){ $address.Text='本科教务走 WebVPN  ·  生活服务直连';return }
  $u=$views[$n].Source
  if($u){$address.Text=$u.GetLeftPart([UriPartial]::Authority)}
}
function Test-SchoolAddress([uri]$u) {
  return ($u.Scheme -eq 'https' -and $u.IsDefaultPort -and ($u.Host -eq 'uestc.edu.cn' -or $u.Host.EndsWith('.uestc.edu.cn') -or $u.Host -in @('open.weixin.qq.com','mp.weixin.qq.com','login.weixin.qq.com','res.wx.qq.com','open.work.weixin.qq.com')))
}
function Show-SchoolPage([uri]$u) {
  if(!(Test-SchoolAddress $u)){ $address.Text='请在学校官方页面继续操作';return }
  $n=if($u.Host -eq 'webvpn.uestc.edu.cn'){3}elseif($u.Host -eq 'idas.uestc.edu.cn'){1}else{2}
  $script:routing=$true
  $tabs.SelectedIndex=$n; $script:routing=$false; $views[$n].Source=$u
}
foreach($label in '校园控制台','统一身份认证','本科教务','WebVPN'){
  $page=New-Object Windows.Forms.TabPage($label)
  $tabs.TabPages.Add($page)
  $view=New-Object Microsoft.Web.WebView2.WinForms.WebView2
  $view.Dock='Fill'
  $props=New-Object Microsoft.Web.WebView2.WinForms.CoreWebView2CreationProperties
  $props.UserDataFolder=Join-Path $env:LOCALAPPDATA 'UESTC-CLI\CampusNativeSplit'
  if($views.Count -gt 0){
    $props.UserDataFolder=Join-Path $env:LOCALAPPDATA 'UESTC-CLI\CampusSchool'
    $props.IsInPrivateModeEnabled=$true
  }
  $view.CreationProperties=$props
  $view.Tag=$views.Count
  $views+=$view
  $page.Controls.Add($view)
  $view.add_CoreWebView2InitializationCompleted({
    param($sender,$ev)
    if(!$ev.IsSuccess){Write-CampusLog ('init error '+$ev.InitializationException.Message);return}
    $sender.CoreWebView2.add_NewWindowRequested({
      param($web,$evt)
      $evt.Handled=$true
      if($evt.Uri -like 'https://*'){Show-SchoolPage ([uri]$evt.Uri)}
    })
  })
  $view.add_NavigationStarting({
    param($sender,$ev)
    $u=[uri]$ev.Uri;if($Check){Write-CampusLog $u.Host}
    if($sender.Tag -eq 0){
      if($u.GetLeftPart([UriPartial]::Authority) -ne $script:origin){$ev.Cancel=$true;if($u.Scheme -eq 'https'){Show-SchoolPage $u}}
    }elseif(!(Test-SchoolAddress $u)){$ev.Cancel=$true;$address.Text='仅允许学校与微信认证页面'}
  })
  $view.add_NavigationCompleted({
    param($sender,$ev)
    Set-OriginLabel
    Write-CampusLog ('tab '+$sender.Tag+' loaded '+$ev.IsSuccess+' '+$ev.WebErrorStatus)
        if($Check){
      if(!$ev.IsSuccess){return}
      elseif($sender.Tag -eq 0){[void]$sender.ExecuteScriptAsync("window.open('https://idas.uestc.edu.cn/authserver/login','_blank')")}
      elseif($sender.Tag -eq 1){$script:success=($tabs.SelectedIndex -eq 1);$form.Close()}
    }
  })
}
$tabs.add_SelectedIndexChanged({
  $i=$tabs.SelectedIndex
  if(!$script:routing -and $i -gt 0 -and !$views[$i].Source){$views[$i].Source=[uri]$sites[$i]}
  Set-OriginLabel
})
foreach($label in '返回','刷新','回到控制台','微信登录'){
  $btn=New-Object Windows.Forms.Button
  $btn.Text=$label;$btn.AutoSize=$true
  $btn.add_Click({
    param($sender,$ev)
    $v=$views[$tabs.SelectedIndex]
    switch($sender.Text){
      '返回' {if($v.CanGoBack){$v.GoBack()}}
      '刷新' {if($v.CoreWebView2){$v.Reload()}}
      '回到控制台' {$tabs.SelectedIndex=0}
      '微信登录' {$tabs.SelectedIndex=0;if($views[0].CoreWebView2){[void]$views[0].ExecuteScriptAsync("document.getElementById('profileLogin')?.click()")}}
    }
  })
  $top.Controls.Add($btn)
}
$top.Controls.Add($address)
$script:success=$false
if($Check){$start='http://127.0.0.1:42786/'}else{$start=[Console]::ReadLine()}
if($start -notmatch '^http://127\.0\.0\.1:\d+/(\?token=[a-f0-9]{48})?$'){throw '启动地址无效'}
$script:origin=([uri]$start).GetLeftPart([UriPartial]::Authority)
Add-Type 'using System;using System.Runtime.InteropServices;public class CampusShow{[DllImport("user32.dll")]public static extern bool ShowWindow(IntPtr h,int n);}'
$form.add_Shown({if(!$Check){[void][CampusShow]::ShowWindow($form.Handle,9);$form.Activate()};$views[0].Source=[uri]$start;Set-OriginLabel})
if($Check){$form.Opacity=0;$form.ShowInTaskbar=$false}
[Windows.Forms.Application]::Run($form)
$form.Dispose()
if($Check -and !$script:success){exit 1}
} catch {Write-CampusLog ($_.Exception.GetType().Name+' line '+$_.InvocationInfo.ScriptLineNumber);if($Check){throw};[Windows.Forms.MessageBox]::Show('启动失败，请查看 window.log');exit 1}
