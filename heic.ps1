# 표준 입력의 HEIC를 윈도우의 사진 확장으로 읽어 JPG로 내보낸다. 파일은 만들지 않는다. 찍은 방향은 확장이 바로 세워 준다.
$ErrorActionPreference='Stop'
Add-Type -AssemblyName PresentationCore
$in=New-Object IO.MemoryStream;[Console]::OpenStandardInput().CopyTo($in);$in.Position=0
$f=[Windows.Media.Imaging.BitmapDecoder]::Create($in,'PreservePixelFormat','OnLoad').Frames[0]
$b=[Windows.Media.Imaging.BitmapFrame]::Create($f,$null,$null,$null)
# 35mm 환산 초점거리만 옮긴다. 기울기를 고칠 때 쓴다(photo.js의 focal35).
try{$v=$f.Metadata.GetQuery('/ifd/exif/{ushort=41989}');if($v){$m=New-Object Windows.Media.Imaging.BitmapMetadata 'jpg';$m.SetQuery('/app1/ifd/exif/{ushort=41989}',[uint16]$v);$b=[Windows.Media.Imaging.BitmapFrame]::Create($f,$null,$m,$null)}}catch{}
$e=New-Object Windows.Media.Imaging.JpegBitmapEncoder;$e.QualityLevel=95;$e.Frames.Add($b)
$out=New-Object IO.MemoryStream;$e.Save($out);$out.WriteTo([Console]::OpenStandardOutput())
