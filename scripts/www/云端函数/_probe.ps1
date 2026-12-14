$body = '{"token":"rd-cg8f3anhzse8","op":"latest"}'
try {
  $r = Invoke-WebRequest -Uri "https://willowy-bug-d4g0czh1qda77ee51-1555432720.ap-shanghai.app.tcloudbase.com/eb" -Method POST -Body $body -ContentType "application/json" -TimeoutSec 25
  "HTTP " + $r.StatusCode
  "LEN " + $r.Content.Length
  $r.Content.Substring(0, [Math]::Min(140, $r.Content.Length))
} catch {
  "ERR: " + $_.Exception.Message
  if ($_.Exception.Response) { "STATUS: " + [int]$_.Exception.Response.StatusCode }
}