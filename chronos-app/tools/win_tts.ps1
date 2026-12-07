# Voce romaneasca masculina din Windows (OneCore), fara retea.
# Apelat din tools/say.py ca rezerva pentru edge-tts.
param([Parameter(Mandatory = $true)][string]$Text, [Parameter(Mandatory = $true)][string]$Out)

Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Media.SpeechSynthesis.SpeechSynthesizer, Windows.Media, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.DataReader, Windows.Storage, ContentType = WindowsRuntime]

$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and
    $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
})[0]

function Await($task, $type) {
    $netTask = $asTask.MakeGenericMethod($type).Invoke($null, @($task))
    $netTask.Wait(-1) | Out-Null
    $netTask.Result
}

$synth = [Windows.Media.SpeechSynthesis.SpeechSynthesizer]::new()
$voice = [Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices |
    Where-Object { $_.DisplayName -like '*Andrei*' } | Select-Object -First 1
if (-not $voice) { Write-Error "voce Andrei lipsa"; exit 1 }
$synth.Voice = $voice

$stream = Await ($synth.SynthesizeTextToStreamAsync($Text)) ([Windows.Media.SpeechSynthesis.SpeechSynthesisStream])
$inputStream = [System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($stream)
$output = [System.IO.File]::Create($Out)
$inputStream.CopyTo($output)
$output.Close()
$inputStream.Close()
