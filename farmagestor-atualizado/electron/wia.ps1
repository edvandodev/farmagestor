$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = New-Object System.Text.UTF8Encoding($false)
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)

function Write-Result($result) {
    [Console]::WriteLine(($result | ConvertTo-Json -Depth 4 -Compress))
}

function Set-WiaProperty($item, [int]$id, [int]$value) {
    try {
        foreach ($property in $item.Properties) {
            if ($property.PropertyID -eq $id -and -not $property.IsReadOnly) {
                $property.Value = $value
                break
            }
        }
    } catch {
        # Drivers may reject individual settings. Retain the supported device defaults.
    }
}

try {
    $request = [Console]::In.ReadToEnd() | ConvertFrom-Json
    $manager = New-Object -ComObject WIA.DeviceManager
    $devices = @()
    $selected = $null
    for ($i = 1; $i -le $manager.DeviceInfos.Count; $i++) {
        $info = $manager.DeviceInfos.Item($i)
        if ($info.Type -ne 1) { continue }
        if ($request.action -eq 'list') {
            $name = 'Scanner WIA'
            try { $name = [string]$info.Properties.Item('Name').Value } catch {}
            $devices += @{ id = [string]$info.DeviceID; name = $name }
        } elseif ($info.DeviceID -ceq $request.deviceId) {
            $selected = $info
            break
        }
    }

    if ($request.action -eq 'list') {
        if ($devices.Count -eq 0) { Write-Result @{ status = 'no-scanner' } }
        else { Write-Result @{ status = 'ok'; scanners = $devices } }
        exit
    }
    if ($request.action -ne 'capture') { throw 'Unsupported operation' }
    if ($null -eq $selected) {
        Write-Result @{ status = 'disconnected' }
        exit
    }

    $device = $selected.Connect()
    $item = $device.Items.Item(1)
    Set-WiaProperty $item 6146 1   # WIA_IPS_CUR_INTENT: color
    Set-WiaProperty $item 6147 300 # WIA_IPS_XRES
    Set-WiaProperty $item 6148 300 # WIA_IPS_YRES
    $jpeg = '{B96B3CAE-0728-11D3-9D7B-0000F81EF32E}'
    $image = $item.Transfer($jpeg)
    if ($null -eq $image) {
        Write-Result @{ status = 'cancelled' }
        exit
    }
    if ($image.FormatID -ne $jpeg) {
        $processor = New-Object -ComObject WIA.ImageProcess
        $processor.Filters.Add($processor.FilterInfos.Item('Convert').FilterID)
        $processor.Filters.Item(1).Properties.Item('FormatID').Value = $jpeg
        $image = $processor.Apply($image)
    }
    $image.SaveFile([string]$request.output)
    Write-Result @{ status = 'ok' }
} catch {
    $status = 'driver-error'
    $exception = $_.Exception
    while ($null -ne $exception) {
        $code = $exception.HResult.ToString('X8')
        $mapped = switch ($code) {
            '80040154' { 'unavailable' }
            '80210006' { 'busy' }
            '8021000D' { 'busy' }
            '80210005' { 'disconnected' }
            '8021000A' { 'disconnected' }
            '8007048F' { 'disconnected' }
            '80210003' { 'empty' }
            '800704C7' { 'cancelled' }
            '80004004' { 'cancelled' }
        }
        if ($mapped) { $status = $mapped; break }
        $exception = $exception.InnerException
    }
    Write-Result @{ status = $status }
}
