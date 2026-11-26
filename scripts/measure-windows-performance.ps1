# KuroCat-TW local process-tree performance sampling. No input capture or upload.
# Compatible with Windows PowerShell 5.1 and PowerShell 7 on Windows.
[CmdletBinding()]
param(
    [ValidateRange(10,3600)][int]$Seconds=60,
    [ValidateRange(1,30)][int]$IntervalSeconds=2,
    [int]$RootProcessId=0,
    [string]$Scenario='unspecified',
    [string]$OutputPath=''
)
$ErrorActionPreference='Stop'
if($RootProcessId -eq 0){
    $roots=@(Get-Process -Name 'KuroCat-TW' -ErrorAction SilentlyContinue)
    if($roots.Count -ne 1){throw 'Start one KuroCat-TW desktop instance, or specify -RootProcessId.'}
    $RootProcessId=$roots[0].Id
}
$root=Get-Process -Id $RootProcessId
if($root.ProcessName -ne 'KuroCat-TW'){throw 'Root process is not KuroCat-TW.'}
$rootStart=$root.StartTime.ToUniversalTime().Ticks
if([string]::IsNullOrWhiteSpace($OutputPath)){
    $OutputPath=Join-Path (Get-Location) ('kurocat-performance-{0}.csv' -f (Get-Date -Format 'yyyyMMdd-HHmmss-fff'))
}
if(Test-Path -LiteralPath $OutputPath){throw 'Output already exists; choose a new -OutputPath.'}
$cores=[Environment]::ProcessorCount
$clock=[Diagnostics.Stopwatch]::StartNew()
$previous=@{}
$lastSeconds=$null
$gpuAvailable=$true
$sample=0
Write-Host "Sampling KuroCat-TW process tree for $Seconds s. Scenario: $Scenario"
while($true){
    $root=Get-Process -Id $RootProcessId -ErrorAction SilentlyContinue
    if(!$root -or $root.StartTime.ToUniversalTime().Ticks -ne $rootStart){break}
    $snapshot=@(Get-CimInstance Win32_Process -Property ProcessId,ParentProcessId,CreationDate)
    $children=@{}
    foreach($row in $snapshot){
        $parent=[int]$row.ParentProcessId
        if(!$children.ContainsKey($parent)){$children[$parent]=[Collections.Generic.List[object]]::new()}
        $children[$parent].Add($row)
    }
    # Compare creation times as well as parent IDs to avoid following reused PIDs.
    $ids=[Collections.Generic.HashSet[int]]::new()
    $queue=[Collections.Generic.Queue[int]]::new()
    $birth=@{}
    foreach($row in $snapshot){$birth[[int]$row.ProcessId]=$row.CreationDate}
    [void]$ids.Add($RootProcessId);$queue.Enqueue($RootProcessId)
    while($queue.Count -gt 0){
        $parent=$queue.Dequeue()
        foreach($child in $children[$parent]){
            $childId=[int]$child.ProcessId
            if($birth[$parent] -and $child.CreationDate -and $child.CreationDate -ge $birth[$parent] -and $ids.Add($childId)){
                $queue.Enqueue($childId)
            }
        }
    }
    $current=@{};$private=0L;$working=0L;$cpuDelta=0.0;$newCount=0;$readCount=0
    $now=$clock.Elapsed.TotalSeconds
    foreach($procId in $ids){
        $p=Get-Process -Id $procId -ErrorAction SilentlyContinue
        if(!$p){continue}
        try{
            $started=$p.StartTime.ToUniversalTime()
            # Do not count a different process that reused a PID after the CIM snapshot.
            if($birth[$procId] -and [math]::Abs(($started-([datetime]$birth[$procId]).ToUniversalTime()).TotalSeconds) -gt 1){continue}
            $cpu=[double]$p.TotalProcessorTime.TotalSeconds
            $key='{0}:{1}' -f $p.Id,$started.Ticks
            $current[$key]=$cpu
            if($previous.ContainsKey($key)){$cpuDelta+=[math]::Max(0,$cpu-$previous[$key])}
            else{$newCount++}
            $private+=[long]$p.PrivateMemorySize64;$working+=[long]$p.WorkingSet64;$readCount++
        }catch{continue}
    }
    $elapsed=if($null -ne $lastSeconds){$now-$lastSeconds}else{0}
    $cpuPercent=if($elapsed -gt 0 -and $readCount -gt $newCount){[math]::Round(100*$cpuDelta/$elapsed/$cores,3)}else{$null}
    # Optional OS GPU counters; unavailable is blank, not zero. Aggregate by physical
    # engine and report the busiest 3D engine used by this process tree, not total GPU load.
    $gpu3d=$null
    if($gpuAvailable){
        try{
            $engines=@(Get-CimInstance -ClassName Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine -ErrorAction Stop)
            $sum=@{}
            foreach($e in $engines){
                if($e.Name -match '^pid_(\d+)_(.+engtype_3D)$' -and $ids.Contains([int]$Matches[1])){
                    $engine=$Matches[2]
                    if(!$sum.ContainsKey($engine)){$sum[$engine]=0.0}
                    $sum[$engine]+=[double]$e.UtilizationPercentage
                }
            }
            if($sum.Count -gt 0){$gpu3d=[math]::Round(($sum.Values|Measure-Object -Maximum).Maximum,3)}
        }catch{$gpuAvailable=$false}
    }
    if($readCount -eq 0){break}
    [pscustomobject]@{
        TimestampUtc=[DateTime]::UtcNow.ToString('o')
        ElapsedSeconds=[math]::Round($now,3)
        Scenario=$Scenario
        LogicalProcessors=$cores
        ProcessCount=$readCount
        NewProcesses=$newCount
        CpuPercentOfSystem=$cpuPercent
        PrivateMiB=[math]::Round($private/1MB,3)
        WorkingSetSumMiB=[math]::Round($working/1MB,3)
        Busiest3DEnginePercentSum=$gpu3d
    } | Export-Csv -LiteralPath $OutputPath -Append -NoTypeInformation -Encoding UTF8
    $sample++;$previous=$current;$lastSeconds=$now
    if($clock.Elapsed.TotalSeconds -ge $Seconds){break}
    $delay=[math]::Min($IntervalSeconds,[math]::Max(0,$Seconds-$clock.Elapsed.TotalSeconds))
    if($delay -gt 0){Start-Sleep -Milliseconds ([int]($delay*1000))}
}
Write-Host "Collected $sample samples: $OutputPath"
